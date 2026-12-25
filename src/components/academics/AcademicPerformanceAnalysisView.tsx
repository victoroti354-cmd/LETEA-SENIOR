import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import {
  configuredBandForPercent,
  lowerPerformanceBandLabels,
  mean,
  median,
  normalizePercent,
  trendDirection,
} from '@/lib/academic-performance';
import AcademicPerformanceCharts from './AcademicPerformanceCharts';
import PortalBackLink from './PortalBackLink';
import PrintReportButton from './PrintReportButton';
import SchoolReportMasthead from './SchoolReportMasthead';

type PerformanceRole = 'academics_admin' | 'system_super_admin' | 'teacher' | 'student';
type PerformanceFilters = {
  year?: string;
  term?: string;
  grade?: string;
  classId?: string;
  assessmentId?: string;
  subject?: string;
  studentId?: string;
};
type AssessmentRow = {
  id: string;
  name: string;
  class_id: string;
  subject_id: string;
  term_id: string;
  exam_id: string | null;
  examination_kind: string;
  workflow_status: string;
  max_score: number;
  grading_scale_id: string | null;
  assessed_on: string;
};
type MarkRow = {
  id: string;
  assessment_id: string;
  student_id: string;
  score: number;
  workflow_status: string;
  grade_label: string | null;
  grade_points: number | null;
  published_at: string | null;
};
type RosterRow = {
  assessment_id: string;
  student_id: string;
  result_status?: 'pending' | 'assessed' | 'absent' | 'exempt';
};
type AnalysisRecord = {
  mark: MarkRow;
  assessment: AssessmentRow;
  percent: number;
  grade: string;
  className: string;
  stream: string | null;
  gradeLevel: string;
  subjectName: string;
  examName: string;
  examIdentity: string;
  period: string;
  yearId: string;
  examinationKind: string;
  bandSortOrder: number | null;
};
type ScoreStats = { count: number; values: number[]; students: Set<string> };

function isMissingColumn(error: { code?: string } | null) {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

function getExamIdentity(assessment: AssessmentRow) {
  return assessment.exam_id ? `exam:${assessment.exam_id}` : `assessment:${assessment.id}`;
}

function getPortalPath(role: PerformanceRole) {
  if (role === 'teacher') return '/teacher/reports';
  if (role === 'student') return '/student/performance';
  return role === 'system_super_admin' ? '/system-admin/reports' : '/academics-admin/reports';
}

export default async function AcademicPerformanceAnalysisView({
  role,
  filters = {},
}: {
  role: PerformanceRole;
  filters?: PerformanceFilters;
}) {
  const { user, supabase } = await requireSchoolRole([role]);
  const isStudent = role === 'student';
  let ownStudentId = '';
  let ownStudentName = '';

  if (isStudent) {
    const selfResult = await supabase.from('students')
      .select('id,first_name,last_name')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (selfResult.error) throw new Error(`Could not load the signed-in learner record: ${selfResult.error.message}`);
    if (!selfResult.data) {
      return <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">No student record is linked to this account.</section>;
    }
    ownStudentId = selfResult.data.id;
    ownStudentName = `${selfResult.data.first_name} ${selfResult.data.last_name}`;
  }

  const [yearsResult, termsResult, subjectsResult] = await Promise.all([
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('terms').select('id,name,academic_year_id').order('name'),
    supabase.from('subjects').select('id,name,category').order('name'),
  ]);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (termsResult.error) throw new Error(`Could not load academic terms: ${termsResult.error.message}`);
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);

  const seedMarks: MarkRow[] = [];
  if (isStudent) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('examination_marks')
        .select('id,assessment_id,student_id,score,workflow_status,grade_label,grade_points,published_at')
        .eq('student_id', ownStudentId)
        .eq('workflow_status', 'published')
        .order('published_at', { ascending: false })
        .range(offset, offset + 999);
      if (error) throw new Error(`Could not load your published results: ${error.message}`);
      seedMarks.push(...(data ?? []) as MarkRow[]);
      if ((data?.length ?? 0) < 1000) break;
    }
  }

  const publishedMarkRows: MarkRow[] = [];
  if (isStudent) {
    publishedMarkRows.push(...seedMarks);
  } else {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('examination_marks')
        .select('id,assessment_id,student_id,score,workflow_status,grade_label,grade_points,published_at')
        .eq('workflow_status', 'published')
        .order('published_at', { ascending: false })
        .range(offset, offset + 999);
      if (error) throw new Error(`Could not load published assessment marks: ${error.message}`);
      publishedMarkRows.push(...(data ?? []) as MarkRow[]);
      if ((data?.length ?? 0) < 1000) break;
    }
  }

  const assessmentRows: AssessmentRow[] = [];
  if (isStudent) {
    const assessmentIds = unique(seedMarks.map((mark) => mark.assessment_id));
    for (let offset = 0; offset < assessmentIds.length; offset += 100) {
      const batch = assessmentIds.slice(offset, offset + 100);
      const { data, error } = await supabase.from('assessments')
        .select('id,name,class_id,subject_id,term_id,exam_id,examination_kind,workflow_status,max_score,grading_scale_id,assessed_on')
        .in('id', batch);
      if (error) throw new Error(`Could not load your assessment details: ${error.message}`);
      assessmentRows.push(...(data ?? []) as AssessmentRow[]);
    }
  } else {
    const assessmentIds = unique(publishedMarkRows.map((mark) => mark.assessment_id));
    for (let offset = 0; offset < assessmentIds.length; offset += 100) {
      const batch = assessmentIds.slice(offset, offset + 100);
      const { data, error } = await supabase.from('assessments')
        .select('id,name,class_id,subject_id,term_id,exam_id,examination_kind,workflow_status,max_score,grading_scale_id,assessed_on')
        .in('id', batch);
      if (error) throw new Error(`Could not load authorized assessment records: ${error.message}`);
      assessmentRows.push(...(data ?? []) as AssessmentRow[]);
    }
  }

  const examIds = unique(assessmentRows.map((assessment) => assessment.exam_id).filter((id): id is string => !!id));
  const examRows = [];
  for (let offset = 0; offset < examIds.length; offset += 100) {
    const batch = examIds.slice(offset, offset + 100);
    const { data, error } = await supabase.from('academic_exams')
      .select('id,name,academic_year_id,grade_level,term_id,examination_kind,workflow_status,published_at')
      .in('id', batch);
    if (error) throw new Error(`Could not load examination details: ${error.message}`);
    examRows.push(...(data ?? []));
  }
  const examsById = new Map(examRows.map((exam) => [exam.id, exam]));

  const assessmentsWithPublishedMarks = new Set(publishedMarkRows.map((mark) => mark.assessment_id));
  const publishedAssessments = assessmentRows.filter((assessment) =>
    assessment.workflow_status === 'published'
    || examsById.get(assessment.exam_id ?? '')?.workflow_status === 'published'
    || assessmentsWithPublishedMarks.has(assessment.id));
  const publishedAssessmentIds = publishedAssessments.map((assessment) => assessment.id);

  const rosterRows: RosterRow[] = [];
  let absenceTrackingAvailable = true;
  if (!isStudent) {
    for (let batchStart = 0; batchStart < publishedAssessmentIds.length; batchStart += 100) {
      const batch = publishedAssessmentIds.slice(batchStart, batchStart + 100);
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('assessment_student_roster')
          .select('assessment_id,student_id,result_status')
          .in('assessment_id', batch)
          .range(offset, offset + 999);
        if (isMissingColumn(error)) {
          absenceTrackingAvailable = false;
          const fallback = await supabase.from('assessment_student_roster')
            .select('assessment_id,student_id')
            .in('assessment_id', batch)
            .range(offset, offset + 999);
          if (fallback.error) throw new Error(`Could not load authorized examination rosters: ${fallback.error.message}`);
          rosterRows.push(...(fallback.data ?? []));
          if ((fallback.data?.length ?? 0) < 1000) break;
          continue;
        }
        if (error) throw new Error(`Could not load authorized examination rosters: ${error.message}`);
        rosterRows.push(...((data ?? []) as unknown as RosterRow[]));
        if ((data?.length ?? 0) < 1000) break;
      }
    }
  }

  const classIds = unique(publishedAssessments.map((assessment) => assessment.class_id));
  const classes: Array<{ id: string; name: string; stream: string | null; grade_level: string | null; academic_year_id: string }> = [];
  for (let offset = 0; offset < classIds.length; offset += 100) {
    const batch = classIds.slice(offset, offset + 100);
    const { data, error } = await supabase.from('classes')
      .select('id,name,stream,grade_level,academic_year_id')
      .in('id', batch);
    if (error) throw new Error(`Could not load authorized grade and stream details: ${error.message}`);
    classes.push(...(data ?? []));
  }
  const classesById = new Map(classes.map((classRow) => [classRow.id, classRow]));
  const termsById = new Map((termsResult.data ?? []).map((term) => [term.id, term]));
  const yearsById = new Map((yearsResult.data ?? []).map((year) => [year.id, year]));
  const subjectsById = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject]));
  const assessmentsById = new Map(publishedAssessments.map((assessment) => [assessment.id, assessment]));

  const assessmentScaleIds = unique(publishedAssessments
    .map((assessment) => assessment.grading_scale_id)
    .filter((id): id is string => !!id));
  const gradingLevels: Array<{
    grading_scale_id: string;
    label: string;
    min_percent: number;
    max_percent: number;
    sort_order: number;
  }> = [];
  for (let offset = 0; offset < assessmentScaleIds.length; offset += 100) {
    const batch = assessmentScaleIds.slice(offset, offset + 100);
    const { data, error } = await supabase.from('assessment_grading_scale_levels')
      .select('grading_scale_id,label,min_percent,max_percent,sort_order')
      .in('grading_scale_id', batch)
      .order('sort_order');
    if (error) throw new Error(`Could not load configured grading bands: ${error.message}`);
    gradingLevels.push(...(data ?? []));
  }
  const levelsByScale = new Map<string, Array<{ label: string; minPercent: number; maxPercent: number; sortOrder: number }>>();
  for (const level of gradingLevels) {
    const levels = levelsByScale.get(level.grading_scale_id) ?? [];
    levels.push({
      label: level.label,
      minPercent: Number(level.min_percent),
      maxPercent: Number(level.max_percent),
      sortOrder: level.sort_order,
    });
    levelsByScale.set(level.grading_scale_id, levels);
  }

  const relevantStudentIds = unique([
    ownStudentId,
    ...publishedMarkRows.map((mark) => mark.student_id),
    ...rosterRows.map((row) => row.student_id),
  ].filter(Boolean));
  const studentRows = [];
  for (let offset = 0; offset < relevantStudentIds.length; offset += 200) {
    const batch = relevantStudentIds.slice(offset, offset + 200);
    const { data, error } = await supabase.from('students')
      .select('id,admission_number,first_name,middle_name,last_name,class_id,status')
      .in('id', batch);
    if (error) throw new Error(`Could not load authorized learner details: ${error.message}`);
    studentRows.push(...(data ?? []));
  }
  const studentsById = new Map(studentRows.map((student) => [student.id, student]));

  const allRecords: AnalysisRecord[] = [];
  for (const mark of publishedMarkRows) {
    const assessment = assessmentsById.get(mark.assessment_id);
    if (!assessment || assessment.max_score <= 0) continue;
    const percent = normalizePercent(Number(mark.score), Number(assessment.max_score));
    if (percent === null) continue;
    const classRow = classesById.get(assessment.class_id);
    const term = termsById.get(assessment.term_id);
    const exam = examsById.get(assessment.exam_id ?? '');
    const levels = levelsByScale.get(assessment.grading_scale_id ?? '') ?? [];
    const configuredBand = configuredBandForPercent(percent, levels);
    const yearId = exam?.academic_year_id ?? term?.academic_year_id ?? classRow?.academic_year_id ?? '';
    const yearName = yearsById.get(yearId)?.name ?? 'Academic year unavailable';
    const examName = exam?.name ?? assessment.name;
    allRecords.push({
      mark,
      assessment,
      percent,
      grade: mark.grade_label || configuredBand?.label || 'Unbanded',
      className: classRow?.name ?? 'Class unavailable',
      stream: classRow?.stream ?? null,
      gradeLevel: classRow?.grade_level ?? exam?.grade_level ?? 'Grade unavailable',
      subjectName: subjectsById.get(assessment.subject_id)?.name ?? 'Subject unavailable',
      examName,
      examIdentity: getExamIdentity(assessment),
      period: `${yearName} · ${term?.name ?? 'Term unavailable'}`,
      yearId,
      examinationKind: assessment.examination_kind,
      bandSortOrder: configuredBand?.sortOrder ?? null,
    });
  }

  const activePopulation: Array<{ id: string; class_id: string | null }> = [];
  if (!isStudent && classIds.length) {
    for (let batchStart = 0; batchStart < classIds.length; batchStart += 100) {
      const batch = classIds.slice(batchStart, batchStart + 100);
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('students')
          .select('id,class_id')
          .eq('status', 'active')
          .in('class_id', batch)
          .range(offset, offset + 999);
        if (error) throw new Error(`Could not load registered learner counts: ${error.message}`);
        activePopulation.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) break;
      }
    }
  }

  const publishedYearIds = new Set(allRecords.map((record) => record.yearId).filter(Boolean));
  const latestYear = (yearsResult.data ?? [])
    .filter((year) => publishedYearIds.has(year.id))
    .sort((first, second) => second.name.localeCompare(first.name, undefined, { numeric: true }))[0];
  const defaultYearId = (yearsResult.data ?? []).find((year) => year.is_current && publishedYearIds.has(year.id))?.id
    ?? latestYear?.id
    ?? (yearsResult.data ?? []).find((year) => year.is_current)?.id
    ?? '';
  const requestedYear = filters.year;
  const selectedYearId = requestedYear === 'all'
    ? ''
    : requestedYear && yearsById.has(requestedYear)
      ? requestedYear
      : defaultYearId;
  const allowedSubjects = new Set(publishedAssessments.map((assessment) => assessment.subject_id));
  const subjectOptions = (subjectsResult.data ?? []).filter((subject) => allowedSubjects.has(subject.id));
  const gradeOptions = unique(publishedAssessments.map((assessment) =>
    classesById.get(assessment.class_id)?.grade_level
    ?? examsById.get(assessment.exam_id ?? '')?.grade_level
    ?? 'Grade unavailable',
  )).sort();
  const selectedGrade = gradeOptions.includes(filters.grade ?? '') ? filters.grade! : '';
  const yearFilteredAssessments = publishedAssessments.filter((assessment) => {
    const term = termsById.get(assessment.term_id);
    const exam = examsById.get(assessment.exam_id ?? '');
    const assessmentYear = exam?.academic_year_id ?? term?.academic_year_id ?? classesById.get(assessment.class_id)?.academic_year_id;
    return !selectedYearId || assessmentYear === selectedYearId;
  });
  const availableTerms = (termsResult.data ?? []).filter((term) =>
    !selectedYearId || term.academic_year_id === selectedYearId);
  const selectedTermId = availableTerms.some((term) => term.id === filters.term) ? filters.term! : '';
  const selectedClassRows = classes.filter((classRow) =>
    (!selectedYearId || classRow.academic_year_id === selectedYearId)
    && (!selectedGrade || classRow.grade_level === selectedGrade));
  const selectedClassId = selectedClassRows.some((classRow) => classRow.id === filters.classId) ? filters.classId! : '';
  const availableSubjectIds = new Set(yearFilteredAssessments
    .filter((assessment) =>
      (!selectedTermId || assessment.term_id === selectedTermId)
      && (!selectedGrade || (classesById.get(assessment.class_id)?.grade_level ?? examsById.get(assessment.exam_id ?? '')?.grade_level) === selectedGrade)
      && (!selectedClassId || assessment.class_id === selectedClassId))
    .map((assessment) => assessment.subject_id));
  const selectedSubjectId = availableSubjectIds.has(filters.subject ?? '') ? filters.subject! : '';

  const filterableAssessments = yearFilteredAssessments.filter((assessment) => {
    const classRow = classesById.get(assessment.class_id);
    const exam = examsById.get(assessment.exam_id ?? '');
    return (!selectedTermId || assessment.term_id === selectedTermId)
      && (!selectedGrade || (classRow?.grade_level ?? exam?.grade_level) === selectedGrade)
      && (!selectedClassId || assessment.class_id === selectedClassId)
      && (!selectedSubjectId || assessment.subject_id === selectedSubjectId);
  });
  const examChoicesMap = new Map<string, { id: string; name: string; assessedOn: string }>();
  for (const assessment of filterableAssessments) {
    const exam = examsById.get(assessment.exam_id ?? '');
    const id = assessment.exam_id ?? `assessment:${assessment.id}`;
    const choice = examChoicesMap.get(id);
    if (!choice || assessment.assessed_on > choice.assessedOn) {
      examChoicesMap.set(id, { id, name: exam?.name ?? assessment.name, assessedOn: assessment.assessed_on });
    }
  }
  const examChoices = Array.from(examChoicesMap.values()).sort((first, second) =>
    second.assessedOn.localeCompare(first.assessedOn) || first.name.localeCompare(second.name));
  const requestedExam = filters.assessmentId;
  const selectedExamId = requestedExam === 'all'
    ? 'all'
    : requestedExam && examChoicesMap.has(requestedExam)
      ? requestedExam
      : examChoices[0]?.id ?? 'all';
  const filteredAssessments = filterableAssessments.filter((assessment) =>
    selectedExamId === 'all'
    || (selectedExamId.startsWith('assessment:')
      ? assessment.id === selectedExamId.slice('assessment:'.length)
      : assessment.exam_id === selectedExamId));
  const filteredAssessmentIds = new Set(filteredAssessments.map((assessment) => assessment.id));
  const visibleRosterRows = rosterRows.filter((row) => filteredAssessmentIds.has(row.assessment_id));
  const visibleRecords = allRecords.filter((record) =>
    filteredAssessmentIds.has(record.assessment.id)
    && (isStudent ? record.mark.student_id === ownStudentId : true));

  const visibleStudents = unique([
    ...visibleRosterRows.map((row) => row.student_id),
    ...visibleRecords.map((record) => record.mark.student_id),
  ]);
  const availableStudentIds = new Set(visibleStudents);
  const selectedStudentId = !isStudent && availableStudentIds.has(filters.studentId ?? '') ? filters.studentId! : '';
  const scopedRosterRows = selectedStudentId
    ? visibleRosterRows.filter((row) => row.student_id === selectedStudentId)
    : visibleRosterRows;
  const visibleClassIds = new Set(filteredAssessments.map((assessment) => assessment.class_id));
  const studentFilteredRecords = selectedStudentId
    ? visibleRecords.filter((record) => record.mark.student_id === selectedStudentId)
    : visibleRecords;
  const studentOptions = visibleStudents
    .map((id) => studentsById.get(id))
    .filter((student): student is NonNullable<typeof student> => !!student)
    .sort((first, second) => `${first.last_name} ${first.first_name}`.localeCompare(`${second.last_name} ${second.first_name}`));

  const scoreStatsBySubject = new Map<string, ScoreStats>();
  const scoreStatsByGroup = new Map<string, ScoreStats>();
  for (const record of studentFilteredRecords) {
    const subjectStats = scoreStatsBySubject.get(record.assessment.subject_id) ?? { count: 0, values: [], students: new Set<string>() };
    subjectStats.count += 1;
    subjectStats.values.push(record.percent);
    subjectStats.students.add(record.mark.student_id);
    scoreStatsBySubject.set(record.assessment.subject_id, subjectStats);

    const groupKey = selectedGrade ? record.assessment.class_id : record.gradeLevel;
    const groupStats = scoreStatsByGroup.get(groupKey) ?? { count: 0, values: [], students: new Set<string>() };
    groupStats.count += 1;
    groupStats.values.push(record.percent);
    groupStats.students.add(record.mark.student_id);
    scoreStatsByGroup.set(groupKey, groupStats);
  }
  const subjectData = Array.from(scoreStatsBySubject.entries()).map(([subjectId, stats]) => ({
    name: subjectsById.get(subjectId)?.name ?? 'Subject',
    average: mean(stats.values) ?? 0,
    assessed: stats.students.size,
    values: stats.values,
    subjectId,
  })).sort((first, second) => second.average - first.average);
  const registeredByClass = new Map<string, Set<string>>();
  for (const student of activePopulation) {
    if (!student.class_id) continue;
    const population = registeredByClass.get(student.class_id) ?? new Set<string>();
    population.add(student.id);
    registeredByClass.set(student.class_id, population);
  }
  const groupData = Array.from(scoreStatsByGroup.entries()).map(([groupKey, stats]) => {
    const classRow = classesById.get(groupKey);
    const classesInGroup = selectedGrade
      ? classRow ? [classRow] : []
      : classes.filter((candidate) => candidate.grade_level === groupKey && visibleClassIds.has(candidate.id));
    const registered = unique(classesInGroup.flatMap((candidate) => [...(registeredByClass.get(candidate.id) ?? [])])).length;
    const name = selectedGrade
      ? [classRow?.name, classRow?.stream].filter(Boolean).join(' · ') || groupKey
      : groupKey;
    return { name, average: mean(stats.values) ?? 0, median: median(stats.values), assessed: stats.students.size, registered };
  }).sort((first, second) => first.name.localeCompare(second.name));

  const bandResultGroups = new Map<string, { records: AnalysisRecord[] }>();
  for (const record of studentFilteredRecords) {
    const key = `${record.examIdentity}:${record.mark.student_id}:${record.assessment.subject_id}`;
    const result = bandResultGroups.get(key) ?? { records: [] };
    result.records.push(record);
    bandResultGroups.set(key, result);
  }
  const bandCounts = new Map<string, number>();
  for (const result of bandResultGroups.values()) {
    const records = result.records;
    const scales = unique(records.map((record) => record.assessment.grading_scale_id).filter((id): id is string => !!id));
    const labels = unique(records.map((record) => record.grade));
    let label = labels.length === 1 ? labels[0] : 'Mixed bands';
    if (scales.length === 1 && records.length > 1) {
      const average = mean(records.map((record) => record.percent));
      const configured = average === null
        ? null
        : configuredBandForPercent(average, levelsByScale.get(scales[0]) ?? []);
      if (configured) label = configured.label;
    } else if (scales.length > 1) {
      label = 'Mixed grading scales';
    }
    bandCounts.set(label, (bandCounts.get(label) ?? 0) + 1);
  }
  const orderedConfiguredBands = gradingLevels
    .filter((level) => assessmentScaleIds.includes(level.grading_scale_id))
    .sort((first, second) => first.sort_order - second.sort_order)
    .map((level) => level.label);
  const bandLabels = unique([...orderedConfiguredBands, ...Array.from(bandCounts.keys())]);
  const bandTotal = Array.from(bandCounts.values()).reduce((total, count) => total + count, 0);
  const bandData = bandLabels
    .filter((label) => bandCounts.has(label))
    .map((label) => ({
      label,
      count: bandCounts.get(label) ?? 0,
      percent: bandTotal ? ((bandCounts.get(label) ?? 0) / bandTotal) * 100 : 0,
    }));

  const publishedStudents = new Set(studentFilteredRecords.map((record) => record.mark.student_id));
  const activeScope = activePopulation.filter((student) =>
    !!student.class_id
    && visibleClassIds.has(student.class_id)
    && (!selectedClassId || student.class_id === selectedClassId));
  const population = isStudent
    ? new Set([ownStudentId])
    : selectedSubjectId
      ? new Set(scopedRosterRows.map((row) => row.student_id))
      : new Set([
        ...activeScope.map((student) => student.id),
        ...scopedRosterRows.map((row) => row.student_id),
      ]);
  if (selectedStudentId) {
    population.clear();
    population.add(selectedStudentId);
  }
  const publishedKeys = new Set(studentFilteredRecords.map((record) => `${record.assessment.id}:${record.mark.student_id}`));
  const rosterByStudent = new Map<string, RosterRow[]>();
  for (const row of scopedRosterRows) {
    const entries = rosterByStudent.get(row.student_id) ?? [];
    entries.push(row);
    rosterByStudent.set(row.student_id, entries);
  }
  const completeStudents = Array.from(rosterByStudent.entries()).filter(([, entries]) =>
    entries.length > 0 && entries.every((entry) => publishedKeys.has(`${entry.assessment_id}:${entry.student_id}`))).length;
  const incompleteStudents = Array.from(rosterByStudent.entries()).filter(([, entries]) =>
    entries.some((entry) => !publishedKeys.has(`${entry.assessment_id}:${entry.student_id}`)
      && entry.result_status !== 'absent'
      && entry.result_status !== 'exempt')).length;
  const absentStudents = new Set(scopedRosterRows.filter((row) => row.result_status === 'absent').map((row) => row.student_id)).size;
  const exemptStudents = new Set(scopedRosterRows.filter((row) => row.result_status === 'exempt').map((row) => row.student_id)).size;
  const notAssessedStudents = [...population].filter((studentId) =>
    !publishedStudents.has(studentId)
    && !scopedRosterRows.some((row) =>
      row.student_id === studentId && (row.result_status === 'absent' || row.result_status === 'exempt'))).length;
  const subjectStatsTable = subjectData.map((subject) => {
    const subjectRecords = studentFilteredRecords.filter((record) => record.assessment.subject_id === subject.subjectId);
    return {
      ...subject,
      median: median(subject.values),
      highest: subject.values.length ? Math.max(...subject.values) : null,
      lowest: subject.values.length ? Math.min(...subject.values) : null,
      entries: subjectRecords.length,
      bandCounts: subjectRecords.reduce((counts, record) => {
        counts.set(record.grade, (counts.get(record.grade) ?? 0) + 1);
        return counts;
      }, new Map<string, number>()),
    };
  });

  const selectedStudentRecords = selectedStudentId
    ? allRecords.filter((record) => record.mark.student_id === selectedStudentId)
    : isStudent
      ? allRecords.filter((record) => record.mark.student_id === ownStudentId)
      : [];
  const selectedStudentScopeRecords = selectedStudentId || isStudent
    ? studentFilteredRecords.filter((record) => record.mark.student_id === (isStudent ? ownStudentId : selectedStudentId))
    : [];
  const studentBySubject = new Map<string, AnalysisRecord[]>();
  for (const record of selectedStudentRecords) {
    const group = studentBySubject.get(record.assessment.subject_id) ?? [];
    group.push(record);
    studentBySubject.set(record.assessment.subject_id, group);
  }
  const studentSubjectRows = Array.from(studentBySubject.entries()).map(([subjectId, records]) => {
    const inScope = selectedStudentScopeRecords.filter((record) => record.assessment.subject_id === subjectId);
    const latest = [...inScope].sort((first, second) => second.assessment.assessed_on.localeCompare(first.assessment.assessed_on))[0];
    const history = records
      .filter((record) =>
        record.gradeLevel === (latest?.gradeLevel ?? record.gradeLevel)
        && record.examinationKind === (latest?.examinationKind ?? record.examinationKind))
      .sort((first, second) => first.assessment.assessed_on.localeCompare(second.assessment.assessed_on));
    const examGroups = new Map<string, { period: string; values: number[]; date: string; name: string }>();
    for (const record of history) {
      const group = examGroups.get(record.examIdentity) ?? {
        period: `${record.period} · ${record.examName}`,
        values: [],
        date: record.assessment.assessed_on,
        name: record.examName,
      };
      group.values.push(record.percent);
      if (record.assessment.assessed_on > group.date) group.date = record.assessment.assessed_on;
      examGroups.set(record.examIdentity, group);
    }
    const orderedHistory = Array.from(examGroups.values())
      .map((point) => ({ ...point, average: mean(point.values) ?? 0 }))
      .sort((first, second) => first.date.localeCompare(second.date));
    const lastTwo = orderedHistory.slice(-2);
    const latestInScope = [...inScope].sort((first, second) =>
      second.assessment.assessed_on.localeCompare(first.assessment.assessed_on))[0];
    const lowBandRecords = history.filter((record) => {
      const band = record.assessment.grading_scale_id
        ? levelsByScale.get(record.assessment.grading_scale_id)?.find((level) => level.label === record.grade)
        : null;
      return band ? lowerPerformanceBandLabels(levelsByScale.get(record.assessment.grading_scale_id ?? '') ?? []).has(band.label) : false;
    });
    return {
      subjectId,
      name: subjectsById.get(subjectId)?.name ?? 'Subject',
      average: mean(inScope.map((record) => record.percent)),
      latestPercent: latest?.percent ?? null,
      latestBand: latestInScope?.grade ?? '—',
      trend: trendDirection(lastTwo.map((point) => point.average)),
      previousPercent: lastTwo.length > 1 ? lastTwo[0].average : null,
      lowBandCount: lowBandRecords.length,
      latestAssessmentId: latest?.assessment.id ?? '',
      historyCount: orderedHistory.length,
    };
  }).sort((first, second) => (second.average ?? -1) - (first.average ?? -1));

  const studentTrendRecords = studentSubjectRows.filter((row) => row.trend !== 'insufficient');
  const trendSubjectId = selectedSubjectId || (studentSubjectRows.length === 1 ? studentSubjectRows[0].subjectId : '');
  const trendAssessmentKind = filteredAssessments[0]?.examination_kind;
  const trendGrade = selectedGrade || filteredAssessments.map((assessment) =>
    classesById.get(assessment.class_id)?.grade_level ?? examsById.get(assessment.exam_id ?? '')?.grade_level)
    .find((value): value is string => !!value);
  const trendBase = allRecords.filter((record) =>
    !!trendSubjectId
    && record.assessment.subject_id === trendSubjectId
    && (!trendGrade || record.gradeLevel === trendGrade)
    && (!selectedClassId || record.assessment.class_id === selectedClassId)
    && (!trendAssessmentKind || record.examinationKind === trendAssessmentKind)
    && (!selectedStudentId || record.mark.student_id === selectedStudentId)
    && (!isStudent || record.mark.student_id === ownStudentId));
  const trendGroups = new Map<string, { label: string; date: string; values: number[]; students: Set<string> }>();
  for (const record of trendBase) {
    const point = trendGroups.get(record.examIdentity) ?? {
      label: `${record.period} · ${record.examName}`,
      date: record.assessment.assessed_on,
      values: [],
      students: new Set<string>(),
    };
    point.values.push(record.percent);
    point.students.add(record.mark.student_id);
    if (record.assessment.assessed_on > point.date) point.date = record.assessment.assessed_on;
    trendGroups.set(record.examIdentity, point);
  }
  const trendData = Array.from(trendGroups.values())
    .map((point) => ({
      period: point.label,
      average: mean(point.values) ?? 0,
      assessed: point.students.size,
      date: point.date,
    }))
    .sort((first, second) => first.date.localeCompare(second.date));
  const trendLabel = selectedStudentId || isStudent
    ? `Student progress · ${subjectsById.get(trendSubjectId)?.name ?? 'selected subject'}`
    : `Subject trend · ${subjectsById.get(trendSubjectId)?.name ?? 'select a subject'}`;

  const overallMean = mean(studentFilteredRecords.map((record) => record.percent));
  const strongestSubject = subjectStatsTable[0];
  const weakestSubject = subjectStatsTable.length > 1 ? subjectStatsTable[subjectStatsTable.length - 1] : undefined;
  const lowerBandShareBySubject = new Map<string, { total: number; lower: number }>();
  for (const record of studentFilteredRecords) {
    const scaleId = record.assessment.grading_scale_id ?? '';
    const lowerLabels = lowerPerformanceBandLabels(levelsByScale.get(scaleId) ?? []);
    const counts = lowerBandShareBySubject.get(record.assessment.subject_id) ?? { total: 0, lower: 0 };
    counts.total += 1;
    if (lowerLabels.has(record.grade)) counts.lower += 1;
    lowerBandShareBySubject.set(record.assessment.subject_id, counts);
  }
  const supportSubjects = Array.from(lowerBandShareBySubject.entries())
    .filter(([, counts]) => counts.lower > 0 && counts.total > 0)
    .map(([subjectId, counts]) => ({
      subjectId,
      name: subjectsById.get(subjectId)?.name ?? 'Subject',
      lower: counts.lower,
      total: counts.total,
      percent: (counts.lower / counts.total) * 100,
    }))
    .sort((first, second) => second.percent - first.percent);
  const selectedYearName = selectedYearId ? yearsById.get(selectedYearId)?.name ?? 'Selected year' : 'All academic years';
  const selectedTermName = selectedTermId ? termsById.get(selectedTermId)?.name ?? 'Selected term' : 'All terms';
  const selectedExamName = selectedExamId === 'all'
    ? 'All published examinations'
    : examChoicesMap.get(selectedExamId)?.name ?? 'Published examinations';
  const reportTitle = isStudent ? 'My academic performance analysis' : 'Academic Performance Analysis';
  const selectedStudent = selectedStudentId ? studentsById.get(selectedStudentId) : null;
  const registeredCount = population.size;
  const meanLabel = overallMean === null ? '—' : `${overallMean.toFixed(1)}%`;
  const noPublishedData = !studentFilteredRecords.length;
  const lowerBandSubjectRows = studentSubjectRows.filter((row) => row.lowBandCount > 0);
  const portalPath = getPortalPath(role);

  return (
    <div className="academic-performance-report space-y-6">
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } .academic-performance-report section { break-inside: avoid; } .academic-performance-report table { font-size: 8pt; } }'}</style>
      <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{isStudent ? 'Published learner results' : role === 'teacher' ? 'Assigned-class teaching insights' : 'Academic reports'}</p>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{reportTitle}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">Analysis uses published marks only. Every score is normalized to its own maximum; missing marks are excluded rather than treated as zero. Group averages are descriptive and are not teacher evaluations.</p>
        </div>
        <div className="flex items-center gap-3">
          {(role === 'teacher' || isStudent) && <PortalBackLink href={isStudent ? '/student' : '/teacher'} />}
          {!isStudent && <Link href={role === 'teacher' ? '/teacher/progress' : role === 'system_super_admin' ? '/system-admin/assessment-report' : '/academics-admin/assessment-report'} className="text-sm font-bold text-navy underline">Existing assessment reports</Link>}
          {isStudent && <Link href="/student/results" className="text-sm font-bold text-navy underline">Published result slips</Link>}
          <PrintReportButton />
        </div>
      </header>
      <div className="hidden print:block"><SchoolReportMasthead title={reportTitle} /></div>

      <form method="get" action={portalPath} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 print:hidden">
        <label className="grid gap-1 text-xs font-semibold">Academic year
          <select name="year" defaultValue={selectedYearId || 'all'} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="all">All years</option>{(yearsResult.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Current' : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Term
          <select name="term" defaultValue={selectedTermId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All terms</option>{availableTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
        {!isStudent && <label className="grid gap-1 text-xs font-semibold">Grade
          <select name="grade" defaultValue={selectedGrade} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All grades</option>{gradeOptions.map((grade) => <option key={grade}>{grade}</option>)}
          </select>
        </label>}
        {!isStudent && <label className="grid gap-1 text-xs font-semibold">Class / stream
          <select name="class_id" defaultValue={selectedClassId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All classes / streams</option>{selectedClassRows.map((classRow) => <option key={classRow.id} value={classRow.id}>{classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''}</option>)}
          </select>
        </label>}
        <label className="grid gap-1 text-xs font-semibold">Subject
          <select name="subject" defaultValue={selectedSubjectId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All subjects</option>{subjectOptions.filter((subject) => availableSubjectIds.has(subject.id)).map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Examination
          <select name="assessment_id" defaultValue={selectedExamId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="all">All published examinations</option>{examChoices.map((exam) => <option key={exam.id} value={exam.id}>{exam.name}</option>)}
          </select>
        </label>
        {!isStudent && <label className="grid gap-1 text-xs font-semibold">Individual learner
          <select name="student_id" defaultValue={selectedStudentId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Whole selected group</option>{studentOptions.map((student) => <option key={student.id} value={student.id}>{student.first_name} {student.last_name} · {student.admission_number}</option>)}
          </select>
        </label>}
        <button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2 lg:col-span-3 2xl:col-span-6">Run analysis</button>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
        <strong>Selected scope:</strong> {selectedYearName} · {selectedTermName} · {selectedGrade || 'All grades'} · {selectedExamName}
        {selectedClassId && <span> · {classesById.get(selectedClassId)?.name}{classesById.get(selectedClassId)?.stream ? ` / ${classesById.get(selectedClassId)?.stream}` : ''}</span>}
        {selectedSubjectId && <span> · {subjectsById.get(selectedSubjectId)?.name}</span>}
        {isStudent && <span> · {ownStudentName}</span>}
        {selectedStudent && <span> · {selectedStudent.first_name} {selectedStudent.last_name} ({selectedStudent.admission_number})</span>}
      </section>

      {!absenceTrackingAvailable && !isStudent && <section role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        Absence and exemption are not stored in the connected schema, so those categories cannot be separated from pending marks yet. The analysis treats unmarked roster entries as incomplete; the additive migration is prepared for review and has not been applied.
      </section>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(isStudent
          ? [
            ['Published results', studentFilteredRecords.length],
            ['Subjects reported', subjectStatsTable.length],
            ['Mean normalized score', meanLabel],
            ['Historical subjects with a trend', studentTrendRecords.length],
          ]
          : [
            ['Registered learners', registeredCount],
            ['Learners assessed', publishedStudents.size],
            ['Complete results', completeStudents],
            ['Incomplete results', incompleteStudents],
            ['Not assessed', notAssessedStudents],
            ['Absent learners', absenceTrackingAvailable ? absentStudents : 'Not recorded'],
            ['Exempt learners', absenceTrackingAvailable ? exemptStudents : 'Not recorded'],
            ['Mean published score', meanLabel],
          ]).map(([label, value]) => <article key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{String(label)}</p><p className="mt-2 text-xl font-extrabold text-navy">{String(value)}</p>
        </article>)}
      </section>

      {noPublishedData ? <section role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        No published marks match this selection. Draft, submitted, approved-but-unpublished, absent, exempt, and missing records are not treated as scores.
      </section> : <>
        <AcademicPerformanceCharts
          subjectData={subjectData.map(({ name, average, assessed }) => ({ name, average, assessed }))}
          groupData={groupData}
          bandData={bandData}
          trendData={trendData.map(({ period, average, assessed }) => ({ period, average, assessed }))}
          trendLabel={trendLabel}
        />

        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 p-4 font-bold text-slate-900">Subject performance and configured bands</h2>
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr>
              <th className="p-3">Subject</th><th className="p-3">Assessed</th><th className="p-3">Published records</th><th className="p-3">Mean</th><th className="p-3">Median</th><th className="p-3">Highest</th><th className="p-3">Lowest</th><th className="p-3">Band distribution</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{subjectStatsTable.map((subject) => <tr key={subject.subjectId}>
              <td className="p-3 font-semibold">{subject.name}</td><td className="p-3">{subject.assessed}</td><td className="p-3">{subject.entries}</td>
              <td className="p-3 font-bold">{subject.average.toFixed(1)}%</td><td className="p-3">{subject.median?.toFixed(1) ?? '—'}%</td>
              <td className="p-3">{subject.highest?.toFixed(1) ?? '—'}%</td><td className="p-3">{subject.lowest?.toFixed(1) ?? '—'}%</td>
              <td className="p-3">{Array.from(subject.bandCounts.entries()).map(([band, count]) => `${band}: ${count}`).join(' · ') || 'Unbanded'}</td>
            </tr>)}</tbody>
          </table>
          {!gradingLevels.length && <p className="border-t border-slate-100 p-4 text-xs text-slate-500">No configured grading bands are linked to these assessments; band-based findings are unavailable.</p>}
        </section>

        {!isStudent && <section className="grid gap-5 xl:grid-cols-2">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <h2 className="border-b border-slate-200 p-4 font-bold text-slate-900">Grade and stream comparison</h2>
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Group</th><th className="p-3">Registered</th><th className="p-3">Assessed</th><th className="p-3">Mean</th><th className="p-3">Median</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{groupData.map((group) => <tr key={group.name}>
                <td className="p-3 font-semibold">{group.name}</td><td className="p-3">{group.registered}</td><td className="p-3">{group.assessed}</td><td className="p-3 font-bold">{group.average.toFixed(1)}%</td><td className="p-3">{group.median?.toFixed(1) ?? '—'}%</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-bold text-slate-900">Academic intervention indicators</h2>
            <p className="mt-1 text-xs text-slate-500">Indicators describe published results and configured lower bands; they are not evaluations of teachers.</p>
            {!supportSubjects.length ? <p className="mt-4 text-sm text-slate-600">No published results fall within the lower half of the configured bands for this selection.</p> : <ul className="mt-3 divide-y divide-slate-100">
              {supportSubjects.map((subject) => <li key={subject.subjectId} className="py-3 text-sm">
                <strong>{subject.name}</strong>: {subject.lower} of {subject.total} learner-subject results ({subject.percent.toFixed(1)}%) fall in the configured lower half of bands. Consider targeted revision and review subsequent published progress.
              </li>)}
            </ul>}
          </div>
        </section>}

        {(isStudent || selectedStudentId) && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div><h2 className="font-bold text-slate-900">{isStudent ? 'My strengths, areas to review, and progress' : 'Individual learner interpretation'}</h2><p className="mt-1 text-xs text-slate-500">Interpretations below are generated from published marks and the grading band assigned to each assessment.</p></div>
          {!studentSubjectRows.length ? <p className="text-sm text-slate-600">No individual published results are available.</p> : <>
            <p className="text-sm text-slate-700">{isStudent ? 'For the selected period' : `${selectedStudent?.first_name ?? 'The learner'}’s selected-period mean is ${mean(studentFilteredRecords.filter((record) => record.mark.student_id === selectedStudentId).map((record) => record.percent))?.toFixed(1) ?? '—'}%.`}
              {strongestSubject?.average !== null && strongestSubject && <> Strongest subject by mean is {strongestSubject.name} ({strongestSubject.average.toFixed(1)}%).</>}
              {weakestSubject?.average !== null && weakestSubject && <> The lowest subject mean is {weakestSubject.name} ({weakestSubject.average.toFixed(1)}%).</>}
            </p>
            <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Subject</th><th className="p-3">Selected mean</th><th className="p-3">Latest result</th><th className="p-3">Configured band</th><th className="p-3">Trend</th><th className="p-3">Lower-band records</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{studentSubjectRows.map((subject) => <tr key={subject.subjectId}>
                <td className="p-3 font-semibold">{subject.name}</td><td className="p-3">{subject.average?.toFixed(1) ?? '—'}%</td><td className="p-3">{subject.latestPercent?.toFixed(1) ?? '—'}%</td><td className="p-3">{subject.latestBand}</td>
                <td className="p-3 capitalize">{subject.trend === 'insufficient' ? 'More comparable exams required' : `${subject.trend}${subject.previousPercent !== null && subject.latestPercent !== null ? ` (${(subject.latestPercent - subject.previousPercent).toFixed(1)} points)` : ''}`}</td>
                <td className="p-3">{subject.lowBandCount}</td>
              </tr>)}</tbody>
            </table></div>
            <div className="space-y-2 text-sm text-slate-700">
              {studentSubjectRows.some((subject) => subject.trend === 'improving') && <p>Improvement is recorded in {studentSubjectRows.filter((subject) => subject.trend === 'improving').map((subject) => subject.name).join(', ')} compared with the previous comparable published examination.</p>}
              {studentSubjectRows.some((subject) => subject.trend === 'declining') && <p>Performance has declined in {studentSubjectRows.filter((subject) => subject.trend === 'declining').map((subject) => subject.name).join(', ')} compared with the previous comparable published examination.</p>}
              {lowerBandSubjectRows.length > 0 && <p>Consider targeted support in {lowerBandSubjectRows.map((subject) => `${subject.name} (${subject.lowBandCount} lower-band result${subject.lowBandCount === 1 ? '' : 's'})`).join(', ')}; check subsequent results to monitor progress.</p>}
              {studentSubjectRows.every((subject) => subject.trend === 'insufficient') && <p>There is not enough comparable historical data to identify a progress trend.</p>}
            </div>
          </>}
        </section>}
      </>}

      <p className="text-xs leading-5 text-slate-500">Means and medians are calculated from each published mark normalized to that assessment’s maximum. No subject weights or external benchmarks are assumed. Band labels are read from the saved result or that assessment’s linked school grading scale. Historical comparisons use the same subject, grade, class scope, and examination kind.</p>
    </div>
  );
}
