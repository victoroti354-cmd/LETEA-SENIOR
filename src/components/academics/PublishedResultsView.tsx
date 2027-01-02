import { requireSchoolRole } from '@/lib/supabase/auth';
import { fetchRowsForBatches } from '@/lib/supabase/pagination';
import { headers } from 'next/headers';
import Image from 'next/image';
import QRCode from 'qrcode';
import { createAssessmentReportToken, getAssessmentReportVerificationCode } from '@/lib/assessment-report-verification';
import {
  comparableConfiguredBands,
  configuredBandForPercent,
  groupRowsBy,
  mean,
  normalizePercent,
  reportSubjectCategory,
  type ConfiguredPerformanceBand,
} from '@/lib/academic-performance';
import PrintReportButton from './PrintReportButton';
import PortalBackLink from './PortalBackLink';
import ReviewMarkAmendmentForm from './ReviewMarkAmendmentForm';
import SchoolReportMasthead from './SchoolReportMasthead';

type ResultsAudience = 'academics_admin' | 'system_super_admin' | 'teacher' | 'student' | 'parent';
type ReportSelection = {
  mode?: 'analysis' | 'reports';
  year?: string;
  term?: string;
  grade?: string;
  examType?: string;
  subject?: string;
  student?: string;
  run?: string;
  action?: string;
};
type ProgressSelection = {
  year?: string;
  term?: string;
  examType?: string;
  student?: string;
};

const examinationKinds = [
  ['opener', 'Opener'],
  ['mid_term', 'Mid-term'],
  ['end_term', 'End-term'],
  ['continuous', 'Continuous assessment'],
  ['mock', 'Mock examination'],
  ['other', 'Other'],
] as const;

export default async function PublishedResultsView({
  audience,
  gradeLevel,
  reportSelection,
  progressSelection,
}: {
  audience: ResultsAudience;
  gradeLevel?: string;
  reportSelection?: ReportSelection;
  progressSelection?: ProgressSelection;
}) {
  const { user, supabase } = await requireSchoolRole([audience]);
  let assessmentClassIds: string[] | null = null;
  let reportFilterData: ReportFilterData | null = null;
  let progressFilterData: ProgressFilterData | null = null;
  if (reportSelection) {
    if (audience !== 'academics_admin' && audience !== 'system_super_admin') {
      throw new Error('Assessment report filters are available only to academic administrators.');
    }
    const [yearsResult, termsResult, classesResult] = await Promise.all([
      supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
      supabase.from('terms').select('id,name,academic_year_id').order('name'),
      supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').order('name'),
    ]);
    if (yearsResult.error) throw new Error(`Could not load assessment report academic years: ${yearsResult.error.message}`);
    if (termsResult.error) throw new Error(`Could not load assessment report terms: ${termsResult.error.message}`);
    if (classesResult.error) throw new Error(`Could not load assessment report grades: ${classesResult.error.message}`);

    const years = yearsResult.data ?? [];
    const terms = termsResult.data ?? [];
    const classes = classesResult.data ?? [];
    const publishedAssessmentIds = new Set<string>();
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('examination_marks')
        .select('assessment_id')
        .eq('workflow_status', 'published')
        .range(offset, offset + 999);
      if (error) throw new Error(`Could not load available assessment reports: ${error.message}`);
      for (const mark of data ?? []) publishedAssessmentIds.add(mark.assessment_id);
      if ((data?.length ?? 0) < 1000) break;
    }
    const publishedIds = Array.from(publishedAssessmentIds);
    const assessmentsWithPublishedMarks = await fetchRowsForBatches(
      publishedIds,
      async (batch) => {
        const { data, error } = await supabase.from('assessments')
          .select('id,class_id,term_id,subject_id,examination_kind')
          .in('id', batch);
        if (error) throw new Error(`Could not load report assessment details: ${error.message}`);
        return data ?? [];
      },
      { batchSize: 100, concurrency: 4 },
    );
    const classesById = new Map(classes.map((classRow) => [classRow.id, classRow]));
    const termsById = new Map(terms.map((term) => [term.id, term]));
    const availableCombinations = Array.from(new Map(assessmentsWithPublishedMarks.flatMap((assessment) => {
      const classRow = classesById.get(assessment.class_id);
      const term = termsById.get(assessment.term_id);
      if (!classRow?.grade_level || !term || term.academic_year_id !== classRow.academic_year_id) return [];
      const key = `${classRow.academic_year_id}:${term.id}:${classRow.grade_level}:${assessment.examination_kind}`;
      return [[key, {
        yearId: classRow.academic_year_id,
        termId: term.id,
        grade: classRow.grade_level,
        examType: assessment.examination_kind,
      }] as const];
    })).values());
    const reportMode = reportSelection.mode ?? 'analysis';
    const availableYears = reportMode === 'reports'
      ? years
      : years.filter((year) => availableCombinations.some((item) => item.yearId === year.id));
    const selectedYear = availableYears.find((year) => year.id === reportSelection.year)
      ?? availableYears.find((year) => year.is_current)
      ?? availableYears[0];
    const selectedYearId = selectedYear?.id ?? '';
    const termsForYear = reportMode === 'reports'
      ? terms.filter((term) => term.academic_year_id === selectedYearId)
      : terms.filter((term) => availableCombinations.some((item) =>
        item.yearId === selectedYearId && item.termId === term.id));
    const selectedTermId = termsForYear.some((term) => term.id === reportSelection.term)
      ? reportSelection.term!
      : termsForYear[0]?.id ?? '';
    const examTypesForTerm = reportMode === 'reports'
      ? examinationKinds
      : examinationKinds.filter(([value]) => availableCombinations.some((item) =>
        item.yearId === selectedYearId && item.termId === selectedTermId && item.examType === value));
    const selectedExamType = examTypesForTerm.some(([value]) => value === reportSelection.examType)
      ? reportSelection.examType!
      : (reportMode === 'reports' ? examTypesForTerm.find(([value]) => value === 'mid_term')?.[0] : undefined)
        ?? examTypesForTerm[0]?.[0]
        ?? '';
    const configuredGrades = classes
      .filter((classRow) => classRow.academic_year_id === selectedYearId)
      .map((classRow) => classRow.grade_level)
      .filter((grade): grade is string => !!grade && ['Grade 10', 'Grade 11', 'Grade 12'].includes(grade));
    const gradesForSelection = Array.from(new Set([
      ...configuredGrades,
      ...['Grade 10', 'Grade 11', 'Grade 12'].filter(() => configuredGrades.length === 0),
    ])).sort((first, second) => first.localeCompare(second, undefined, { numeric: true }));
    const selectedGrade = gradesForSelection.includes(reportSelection.grade ?? '')
      ? reportSelection.grade!
      : gradesForSelection[0] ?? '';
    const selectedClassIds = new Set(classes
      .filter((classRow) => classRow.academic_year_id === selectedYearId && classRow.grade_level === selectedGrade)
      .map((classRow) => classRow.id));
    const [gradeOfferingsResult, publishedSubjectIds] = reportMode === 'analysis'
      ? await Promise.all([
        supabase.from('grade_subject_offerings')
          .select('subject_id')
          .eq('academic_year_id', selectedYearId)
          .eq('grade_level', selectedGrade)
          .eq('is_active', true)
          .eq('approval_status', 'approved'),
        Promise.resolve(assessmentsWithPublishedMarks
          .filter((assessment) => selectedClassIds.has(assessment.class_id)
            && assessment.term_id === selectedTermId
            && assessment.examination_kind === selectedExamType)
          .map((assessment) => assessment.subject_id)),
      ])
      : [{ data: [], error: null }, [] as string[]];
    if (gradeOfferingsResult.error) throw new Error(`Could not load offered grade subjects: ${gradeOfferingsResult.error.message}`);
    const selectedSubjectIds = Array.from(new Set([
      ...(gradeOfferingsResult.data ?? []).map((offering) => offering.subject_id),
      ...publishedSubjectIds,
    ]));
    const reportSubjectsResult = selectedSubjectIds.length
      ? await supabase.from('subjects').select('id,name').in('id', selectedSubjectIds).order('name')
      : { data: [], error: null };
    if (reportSubjectsResult.error) throw new Error(`Could not load assessment report subjects: ${reportSubjectsResult.error.message}`);
    const reportSubjects = reportSubjectsResult.data ?? [];
    const selectedSubjectId = reportSubjects.some((subject) => subject.id === reportSelection.subject)
      ? reportSelection.subject!
      : reportSubjects[0]?.id ?? '';
    reportFilterData = {
      mode: reportMode,
      years: availableYears,
      terms: termsForYear,
      grades: gradesForSelection,
      examTypes: examTypesForTerm,
      subjects: reportSubjects,
      selectedYearId,
      selectedTermId,
      selectedGrade,
      selectedExamType,
      selectedSubjectId,
      studentSearch: (reportSelection.student ?? '').trim().slice(0, 100),
      action: reportSelection.action ?? (audience === 'system_super_admin' ? '/system-admin/assessment-report' : '/academics-admin/assessment-report'),
      hasRun: reportSelection.run === '1',
    };
    if (!reportFilterData.hasRun) {
      return <AssessmentReportSelection data={reportFilterData} />;
    }
    if (!selectedYearId || !selectedTermId || !selectedGrade || !selectedExamType) {
      return <AssessmentReportSelection data={reportFilterData} message="No published assessment reports are available yet. Publish an exam’s marks to make it selectable here." />;
    }
    const selectedClasses = classes.filter((classRow) =>
      classRow.academic_year_id === selectedYearId && classRow.grade_level === selectedGrade);
    assessmentClassIds = selectedClasses.map((classRow) => classRow.id);
    if (!assessmentClassIds.length) {
      return <AssessmentReportSelection data={reportFilterData} message={`No classes are configured for ${selectedGrade} in the selected academic year.`} />;
    }
  }
  let studentsQuery = supabase.from('students')
    .select('id,profile_id,admission_number,knec_assessment_number,first_name,middle_name,last_name,class_id')
    .order('last_name');

  if (reportFilterData) {
    studentsQuery = studentsQuery.in('class_id', assessmentClassIds ?? []);
    if (reportFilterData.studentSearch) {
      const searchTerm = reportFilterData.studentSearch.replace(/[%_\\]/g, '').trim();
      if (!searchTerm) {
        return <AssessmentReportSelection data={reportFilterData} message="Enter a student name or admission number to search." />;
      }
      const searchColumns = ['first_name', 'middle_name', 'last_name', 'admission_number'] as const;
      const tokenResults = await Promise.all(searchTerm.split(/\s+/).slice(0, 5).map((token) => Promise.all(
        searchColumns.map((column) => supabase.from('students')
          .select('id')
          .in('class_id', assessmentClassIds ?? [])
          .ilike(column, `%${token}%`)
          .limit(1000)),
      )));
      const tokenMatches = tokenResults.map((results) => {
        const ids = new Set<string>();
        results.forEach((result, columnIndex) => {
          if (result.error) {
            throw new Error(`Could not search report learners by ${searchColumns[columnIndex].replaceAll('_', ' ')}: ${result.error.message}`);
          }
          for (const student of result.data ?? []) ids.add(student.id);
        });
        return ids;
      });
      const matchingStudentIds = Array.from(tokenMatches[0] ?? []).filter((id) =>
        tokenMatches.every((matches) => matches.has(id)));
      if (!matchingStudentIds.length) {
        return <AssessmentReportSelection data={reportFilterData} message="No students in the selected grade match that name or admission number." />;
      }
      studentsQuery = studentsQuery.in('id', matchingStudentIds);
    }
  } else if (audience === 'student') {
    studentsQuery = studentsQuery.eq('profile_id', user.id);
  } else if (audience === 'parent') {
    const { data: links, error: linksError } = await supabase.from('student_guardians')
      .select('student_id').eq('guardian_profile_id', user.id);
    if (linksError) throw new Error(`Could not load linked learners: ${linksError.message}`);
    const studentIds = (links ?? []).map((link) => link.student_id);
    if (!studentIds.length) return <EmptyResults />;
    studentsQuery = studentsQuery.in('id', studentIds);
  } else if (gradeLevel) {
    const { data: gradeClasses, error: classesError } = await supabase.from('classes')
      .select('id').eq('grade_level', gradeLevel);
    if (classesError) throw new Error(`Could not load ${gradeLevel} classes: ${classesError.message}`);
    const classIds = (gradeClasses ?? []).map((classRow) => classRow.id);
    if (!classIds.length) return <EmptyResults />;
    assessmentClassIds = classIds;
    studentsQuery = studentsQuery.in('class_id', classIds);
  }

  const { data: students, error: studentsError } = await studentsQuery;
  if (studentsError) throw new Error(`Could not load learners: ${studentsError.message}`);
  const studentSearch = audience === 'teacher' ? (progressSelection?.student ?? '').trim().slice(0, 100) : '';
  const allStudentRows = students ?? [];
  const studentRows = studentSearch
    ? allStudentRows.filter((student) => matchesStudentSearch(student, studentSearch))
    : allStudentRows;
  const studentIds = studentRows.map((student) => student.id);
  if (!studentIds.length) {
    if (audience === 'teacher' && studentSearch) return (
      <ProgressStudentSearchEmpty
        gradeLevel={gradeLevel}
        search={studentSearch}
        selection={progressSelection}
      />
    );
    return reportFilterData
      ? <AssessmentReportSelection data={reportFilterData} message="No students or published reports match the selected filters." />
      : <EmptyResults />;
  }

  const supportsProgressFilters = !reportFilterData && (audience === 'teacher' || audience === 'student');
  let eligibleAssessmentIds: string[] | null = null;
  if (assessmentClassIds) {
    const gradeAssessments: Array<{ id: string }> = [];
    for (let offset = 0; ; offset += 1000) {
      let gradeAssessmentsQuery = supabase.from('assessments')
        .select('id')
        .in('class_id', assessmentClassIds)
        .order('id', { ascending: true });
      if (reportFilterData) {
        gradeAssessmentsQuery = gradeAssessmentsQuery
          .eq('term_id', reportFilterData.selectedTermId)
          .eq('examination_kind', reportFilterData.selectedExamType);
      }
      const { data, error } = await gradeAssessmentsQuery.range(offset, offset + 999);
      if (error) throw new Error(`Could not load ${gradeLevel} assessment records: ${error.message}`);
      gradeAssessments.push(...(data ?? []));
      if (!supportsProgressFilters || (data?.length ?? 0) < 1000) break;
    }
    eligibleAssessmentIds = gradeAssessments.map((assessment) => assessment.id);
    if (!eligibleAssessmentIds.length) {
      return reportFilterData
        ? <AssessmentReportSelection data={reportFilterData} message="No exams match the selected year, term, exam type, and grade." />
        : <EmptyResults />;
    }
  }

  if (supportsProgressFilters) {
    const publishedAssessmentIds = new Set<string>();
    for (let offset = 0; ; offset += 1000) {
      let publishedMarksQuery = supabase.from('examination_marks')
        .select('assessment_id')
        .eq('workflow_status', 'published')
        .in('student_id', studentIds)
        .order('published_at', { ascending: false })
        .order('id', { ascending: true });
      if (eligibleAssessmentIds) {
        if (!eligibleAssessmentIds.length) break;
        publishedMarksQuery = publishedMarksQuery.in('assessment_id', eligibleAssessmentIds);
      }
      const { data, error } = await publishedMarksQuery.range(offset, offset + 999);
      if (error) throw new Error(`Could not load available progress assessments: ${error.message}`);
      for (const mark of data ?? []) publishedAssessmentIds.add(mark.assessment_id);
      if ((data?.length ?? 0) < 1000) break;
    }

    const orderedProgressAssessmentIds = Array.from(publishedAssessmentIds);
    const progressAssessments = await fetchRowsForBatches(
      orderedProgressAssessmentIds,
      async (batch) => {
        const { data, error } = await supabase.from('assessments')
          .select('id,term_id,examination_kind')
          .in('id', batch);
        if (error) throw new Error(`Could not load progress exam details: ${error.message}`);
        return data ?? [];
      },
      { batchSize: 100, concurrency: 4 },
    );

    const progressTermIds = Array.from(new Set(progressAssessments.map((assessment) => assessment.term_id)));
    const progressTermsResult = progressTermIds.length
      ? await supabase.from('terms')
          .select('id,name,academic_year_id,starts_on')
          .in('id', progressTermIds)
      : { data: [], error: null };
    if (progressTermsResult.error) throw new Error(`Could not load progress terms: ${progressTermsResult.error.message}`);
    const progressTerms = progressTermsResult.data ?? [];
    const progressYearIds = Array.from(new Set(progressTerms.map((term) => term.academic_year_id)));
    const progressYearsResult = progressYearIds.length
      ? await supabase.from('academic_years')
          .select('id,name,is_current')
          .in('id', progressYearIds)
          .order('name', { ascending: false })
      : { data: [], error: null };
    if (progressYearsResult.error) throw new Error(`Could not load progress academic years: ${progressYearsResult.error.message}`);
    const progressYears = progressYearsResult.data ?? [];
    const progressTermsById = new Map(progressTerms.map((term) => [term.id, term]));
    const progressYearNames = new Map(progressYears.map((year) => [year.id, year.name]));
    const progressYearIdsWithResults = new Set(progressTerms.map((term) => term.academic_year_id));
    const availableProgressYears = progressYears.filter((year) => progressYearIdsWithResults.has(year.id));
    const requestedYear = progressSelection?.year;
    const selectedYearId = requestedYear === 'all'
      ? 'all'
      : availableProgressYears.some((year) => year.id === requestedYear)
        ? requestedYear!
        : availableProgressYears.find((year) => year.is_current)?.id
          ?? availableProgressYears[0]?.id
          ?? '';
    const termsForSelectedYear = progressTerms
      .filter((term) => selectedYearId === 'all' || term.academic_year_id === selectedYearId)
      .sort((first, second) => (second.starts_on ?? '').localeCompare(first.starts_on ?? '') || first.name.localeCompare(second.name))
      .map((term) => ({ ...term, yearName: progressYearNames.get(term.academic_year_id) ?? 'Academic year' }));
    const requestedTerm = progressSelection?.term;
    const selectedTermId = requestedTerm !== undefined
      ? requestedTerm === '' || termsForSelectedYear.some((term) => term.id === requestedTerm)
        ? requestedTerm
        : termsForSelectedYear[0]?.id ?? ''
      : termsForSelectedYear[0]?.id ?? '';
    const relevantProgressAssessments = progressAssessments.filter((assessment) => {
      const term = progressTermsById.get(assessment.term_id);
      return term
        && (selectedYearId === 'all' || term.academic_year_id === selectedYearId)
        && (!selectedTermId || term.id === selectedTermId);
    });
    const availableExamTypes = examinationKinds.filter(([kind]) =>
      relevantProgressAssessments.some((assessment) => assessment.examination_kind === kind));
    const progressAssessmentById = new Map(progressAssessments.map((assessment) => [assessment.id, assessment]));
    const latestAvailableExamType = orderedProgressAssessmentIds
      .map((id) => progressAssessmentById.get(id))
      .find((assessment) => relevantProgressAssessments.some((candidate) =>
        candidate.id === assessment?.id))?.examination_kind ?? '';
    const selectedExamType = progressSelection?.examType !== undefined
      ? availableExamTypes.some(([kind]) => kind === progressSelection.examType)
        ? progressSelection.examType
        : progressSelection.examType === '' ? '' : latestAvailableExamType
      : latestAvailableExamType;
    const selectedProgressAssessmentIds = progressAssessments
      .filter((assessment) => {
        const term = progressTermsById.get(assessment.term_id);
        return term
          && (selectedYearId === 'all' || term.academic_year_id === selectedYearId)
          && (!selectedTermId || term.id === selectedTermId)
          && (!selectedExamType || assessment.examination_kind === selectedExamType);
      })
      .map((assessment) => assessment.id);

    progressFilterData = {
      years: availableProgressYears,
      terms: termsForSelectedYear,
      examTypes: availableExamTypes,
      selectedYearId,
      selectedTermId,
      selectedExamType,
      action: audience === 'teacher' ? '/teacher/progress' : '/student/progress',
      gradeLevel: audience === 'teacher' ? gradeLevel : undefined,
      studentSearch,
    };
    eligibleAssessmentIds = selectedProgressAssessmentIds;
  }

  type PublishedMark = {
    id: string;
    assessment_id: string;
    student_id: string;
    score: number;
    published_at: string | null;
    grade_label: string | null;
    grade_points: number | null;
  };
  const markRows: PublishedMark[] = [];
  if (!eligibleAssessmentIds || eligibleAssessmentIds.length) {
    for (let offset = 0; ; offset += 1000) {
      let marksQuery = supabase.from('examination_marks')
        .select('id,assessment_id,student_id,score,published_at,grade_label,grade_points')
        .eq('workflow_status', 'published')
        .in('student_id', studentIds)
        .order('published_at', { ascending: false })
        .order('id', { ascending: true });
      if (eligibleAssessmentIds) marksQuery = marksQuery.in('assessment_id', eligibleAssessmentIds);
      const pagedMarksQuery = supportsProgressFilters ? marksQuery.range(offset, offset + 999) : marksQuery;
      const { data, error } = await pagedMarksQuery;
      if (error) throw new Error(`Could not load published results: ${error.message}`);
      markRows.push(...(data ?? []));
      if (!supportsProgressFilters || (data?.length ?? 0) < 1000) break;
    }
  }
  const assessmentIds = Array.from(new Set(markRows.map((mark) => mark.assessment_id)));
  if (!assessmentIds.length) {
    if (reportFilterData) return <AssessmentReportSelection data={reportFilterData} message="No published marks are available for this selection yet." />;
    if (progressFilterData) return (
      <div className="space-y-6">
        <ProgressReportFilters data={progressFilterData} />
        <EmptyProgressResults />
      </div>
    );
    return <EmptyResults />;
  }

  const assessmentRows = await fetchRowsForBatches(
    assessmentIds,
    async (batch) => {
      const { data, error } = await supabase.from('assessments')
        .select('id,name,class_id,subject_id,term_id,exam_id,examination_kind,max_score,assessed_on,grading_scale_id')
        .in('id', batch);
      if (error) throw new Error(`Could not load published assessment details: ${error.message}`);
      return data ?? [];
    },
    { batchSize: 100, concurrency: 4 },
  );
  const analysisSubjectIds = reportFilterData?.mode === 'analysis'
    ? reportFilterData.subjects.map((subject) => subject.id)
    : [];
  const subjectIds = Array.from(new Set([
    ...assessmentRows.map((assessment) => assessment.subject_id),
    ...analysisSubjectIds,
  ]));
  const classIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.class_id)));
  const termIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.term_id)));

  const [subjectsResult, classesResult, termsResult] = await Promise.all([
    subjectIds.length ? supabase.from('subjects').select('id,name,code,category').in('id', subjectIds) : Promise.resolve({ data: [], error: null }),
    classIds.length ? supabase.from('classes').select('id,name,stream,grade_level,academic_year_id').in('id', classIds) : Promise.resolve({ data: [], error: null }),
    reportFilterData
      ? Promise.resolve({ data: reportFilterData.terms, error: null })
      : termIds.length
        ? supabase.from('terms').select('id,name,academic_year_id,starts_on').in('id', termIds)
        : Promise.resolve({ data: [], error: null }),
  ]);
  if (subjectsResult.error) throw new Error(`Could not load subjects: ${subjectsResult.error.message}`);
  if (classesResult.error) throw new Error(`Could not load classes: ${classesResult.error.message}`);
  if (termsResult.error) throw new Error(`Could not load terms: ${termsResult.error.message}`);

  const gradingScaleIds = Array.from(new Set(assessmentRows
    .map((assessment) => assessment.grading_scale_id)
    .filter((id): id is string => !!id)));
  const gradingLevelsResult = gradingScaleIds.length
    ? await supabase.from('assessment_grading_scale_levels')
        .select('grading_scale_id,label,min_percent,max_percent,sort_order')
        .in('grading_scale_id', gradingScaleIds)
        .order('sort_order')
    : { data: [], error: null };
  if (gradingLevelsResult.error) throw new Error(`Could not load configured performance levels: ${gradingLevelsResult.error.message}`);
  const gradingBandsByScale = new Map<string, ConfiguredPerformanceBand[]>();
  for (const level of gradingLevelsResult.data ?? []) {
    const bands = gradingBandsByScale.get(level.grading_scale_id) ?? [];
    bands.push({
      label: level.label,
      minPercent: Number(level.min_percent),
      maxPercent: Number(level.max_percent),
      sortOrder: level.sort_order,
    });
    gradingBandsByScale.set(level.grading_scale_id, bands);
  }

  const [yearsResult, enrollmentResult] = await Promise.all([
    reportFilterData
      ? Promise.resolve({ data: reportFilterData.years, error: null })
      : supabase.from('academic_years').select('id,name,is_current'),
    supabase.from('student_enrollment_history')
      .select('student_id,academic_year_id,pathway_id,status,created_at')
      .in('student_id', studentIds)
      .eq('status', 'current')
      .order('created_at', { ascending: false }),
  ]);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  if (enrollmentResult.error) throw new Error(`Could not load learner pathways for reports: ${enrollmentResult.error.message}`);
  const pathwayIds = Array.from(new Set((enrollmentResult.data ?? [])
    .map((enrollment) => enrollment.pathway_id)
    .filter((id): id is string => !!id)));
  const pathwaysResult = pathwayIds.length
    ? await supabase.from('academic_pathways').select('id,name').in('id', pathwayIds)
    : { data: [], error: null };
  if (pathwaysResult.error) throw new Error(`Could not load report pathways: ${pathwaysResult.error.message}`);
  const subjectDetails = new Map((subjectsResult.data ?? []).map((row) => [row.id, row]));
  const classes = new Map((classesResult.data ?? []).map((row) => [row.id, row]));
  const terms = new Map((termsResult.data ?? []).map((row) => [row.id, row]));
  const years = new Map((yearsResult.data ?? []).map((row) => [row.id, row.name]));
  const pathwayNames = new Map((pathwaysResult.data ?? []).map((row) => [row.id, row.name]));
  const pathwayByStudent = new Map<string, string>();
  for (const enrollment of enrollmentResult.data ?? []) {
    if (!pathwayByStudent.has(enrollment.student_id)) {
      pathwayByStudent.set(enrollment.student_id, pathwayNames.get(enrollment.pathway_id ?? '') ?? 'Not recorded');
    }
  }
  const studentById = new Map(studentRows.map((student) => [student.id, student]));
  const assessmentsById = new Map(assessmentRows.map((assessment) => [assessment.id, assessment]));
  const groupedMarks = new Map<string, typeof markRows>();
  for (const mark of markRows) {
    const group = groupedMarks.get(mark.student_id) ?? [];
    group.push(mark);
    groupedMarks.set(mark.student_id, group);
  }

  const reportedStudents = studentRows.filter((student) => groupedMarks.has(student.id));
  if (!reportedStudents.length) {
    return reportFilterData
      ? <AssessmentReportSelection data={reportFilterData} message="No published assessment reports are available for this selection yet." />
      : <EmptyResults />;
  }
  const resultSlipsById = new Map<string, {
    id: string;
    examKey: string;
    student: typeof studentRows[number];
    marks: typeof markRows;
    examName: string;
    examinationKind: string;
    termId: string;
    academicYearId: string;
  }>();
  for (const student of reportedStudents) {
    for (const mark of groupedMarks.get(student.id) ?? []) {
      const assessment = assessmentsById.get(mark.assessment_id);
      if (!assessment) continue;
      const term = terms.get(assessment.term_id);
      const studentClass = classes.get(student.class_id ?? '');
      const academicYearId = term?.academic_year_id ?? studentClass?.academic_year_id ?? '';
      const examinationKind = assessment.examination_kind || 'other';
      const examIdentity = assessment.exam_id
        ? `exam:${assessment.exam_id}`
        : `legacy:${academicYearId}:${assessment.term_id}:${examinationKind}`;
      const id = `${student.id}:${examIdentity}`;
      const resultSlip = resultSlipsById.get(id) ?? {
        id,
        examKey: examIdentity,
        student,
        marks: [],
        examName: assessment.name,
        examinationKind,
        termId: assessment.term_id,
        academicYearId,
      };
      resultSlip.marks.push(mark);
      resultSlipsById.set(id, resultSlip);
    }
  }
  const resultSlips = Array.from(resultSlipsById.values());
  const resultSlipsByExam = groupRowsBy(resultSlips, (resultSlip) => resultSlip.examKey);
  const progressExamGroups = progressFilterData
    ? Array.from(new Map(resultSlips.map((resultSlip) => [resultSlip.examKey, {
        key: resultSlip.examKey,
        name: resultSlip.examName,
        examinationKind: resultSlip.examinationKind,
        termId: resultSlip.termId,
        academicYearId: resultSlip.academicYearId,
      }])).values()).map((group) => {
        const groupSlips = resultSlipsByExam.get(group.key) ?? [];
        const latestPublication = groupSlips.flatMap((resultSlip) =>
          resultSlip.marks.map((mark) => mark.published_at).filter((value): value is string => !!value))
          .sort().at(-1);
        return {
          ...group,
          resultSlips: groupSlips,
          studentCount: new Set(groupSlips.map((resultSlip) => resultSlip.student.id)).size,
          markCount: groupSlips.reduce((count, resultSlip) => count + resultSlip.marks.length, 0),
          latestPublication,
        };
      }).sort((first, second) =>
        (second.latestPublication ?? '').localeCompare(first.latestPublication ?? ''))
    : [];
  if (reportFilterData?.mode === 'analysis') {
    type StudentSubjectStats = {
      percentTotal: number;
      markCount: number;
      bands: Map<string, { count: number; points: number | null }>;
    };
    type SubjectStats = {
      markCount: number;
      percentTotal: number;
      highestPercent: number;
      students: Map<string, StudentSubjectStats>;
    };
    const subjectStats = new Map<string, SubjectStats>();
    for (const mark of markRows) {
      const assessment = assessmentsById.get(mark.assessment_id);
      if (!assessment || assessment.max_score <= 0) continue;
      const percent = (mark.score / assessment.max_score) * 100;
      const subject = subjectStats.get(assessment.subject_id) ?? {
        markCount: 0,
        percentTotal: 0,
        highestPercent: percent,
        students: new Map<string, StudentSubjectStats>(),
      };
      subject.markCount += 1;
      subject.percentTotal += percent;
      subject.highestPercent = Math.max(subject.highestPercent, percent);
      const studentStats = subject.students.get(mark.student_id) ?? {
        percentTotal: 0,
        markCount: 0,
        bands: new Map<string, { count: number; points: number | null }>(),
      };
      studentStats.percentTotal += percent;
      studentStats.markCount += 1;
      const bandLabel = mark.grade_label || 'Ungraded';
      const band = studentStats.bands.get(bandLabel) ?? { count: 0, points: null };
      band.count += 1;
      if (mark.grade_points !== null) band.points = Math.max(band.points ?? mark.grade_points, mark.grade_points);
      studentStats.bands.set(bandLabel, band);
      subject.students.set(mark.student_id, studentStats);
      subjectStats.set(assessment.subject_id, subject);
    }

    const rankedSubjects = Array.from(subjectStats.entries()).sort(([firstId, first], [secondId, second]) => {
      const averageDifference = second.percentTotal / second.markCount - first.percentTotal / first.markCount;
      return averageDifference || (subjectDetails.get(firstId)?.name ?? '').localeCompare(subjectDetails.get(secondId)?.name ?? '');
    });
    const chosenSubject = subjectStats.get(reportFilterData.selectedSubjectId);
    const gradeBreakdown = new Map<string, { students: number; points: number | null }>();
    const leadingStudents = chosenSubject
      ? Array.from(chosenSubject.students.entries()).map(([studentId, studentStats]) => {
        const [bandLabel, bestBand] = Array.from(studentStats.bands.entries()).sort((first, second) =>
          second[1].count - first[1].count || (second[1].points ?? -1) - (first[1].points ?? -1))[0] ?? ['Ungraded', { count: 0, points: null }];
        const band = gradeBreakdown.get(bandLabel) ?? { students: 0, points: bestBand.points };
        band.students += 1;
        if (bestBand.points !== null) band.points = Math.max(band.points ?? bestBand.points, bestBand.points);
        gradeBreakdown.set(bandLabel, band);
        return {
          student: studentById.get(studentId),
          averagePercent: studentStats.percentTotal / studentStats.markCount,
          bandLabel,
        };
      }).sort((first, second) => second.averagePercent - first.averagePercent)
      : [];
    const orderedGradeBands = Array.from(gradeBreakdown.entries()).sort((first, second) =>
      (second[1].points ?? -1) - (first[1].points ?? -1) || first[0].localeCompare(second[0]));
    const selectedTermName = terms.get(reportFilterData.selectedTermId)?.name ?? 'Selected term';
    const selectedYearName = years.get(reportFilterData.selectedYearId) ?? 'Selected year';

    return (
      <div className="assessment-analysis-content space-y-6">
        <style>{'@media print { @page { size: A4 portrait; margin: 10mm; } .assessment-analysis-content { width: 190mm; margin: 0 auto; } .assessment-analysis-content table { font-size: 9pt; } .assessment-analysis-content section { break-inside: avoid; } }'}</style>
        <AssessmentReportSelection data={reportFilterData} />
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Published results analysis</p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Grade breakdown and subject performance</h1>
            <p className="mt-2 text-sm text-slate-600">{selectedYearName} · {selectedTermName} · {reportFilterData.selectedExamType.replaceAll('_', ' ')} · {reportFilterData.selectedGrade}</p>
            <p className="mt-1 text-xs text-slate-500">Subjects are ranked by average published score percentage. Missing marks are excluded, not counted as zero.</p>
          </div>
          <PrintReportButton />
        </header>
        <div className="hidden print:block"><SchoolReportMasthead title="Grade Breakdown and Subject Performance" /></div>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Students analysed', reportedStudents.length],
            ['Published marks', markRows.length],
            ['Subjects reported', rankedSubjects.length],
            ['Highest subject average', rankedSubjects[0] ? `${(rankedSubjects[0][1].percentTotal / rankedSubjects[0][1].markCount).toFixed(1)}%` : '—'],
          ].map(([label, value]) => <article key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{String(label)}</p><p className="mt-2 text-xl font-extrabold text-navy">{String(value)}</p></article>)}
        </section>

        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 p-4 font-bold text-slate-900">Subject performance · best to least performing</h2>
          {!rankedSubjects.length ? <p className="p-5 text-sm text-slate-500">No published subject marks match these filters.</p> : <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Rank</th><th className="p-3">Subject</th><th className="p-3">Students</th><th className="p-3">Published marks</th><th className="p-3">Average</th><th className="p-3">Highest</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rankedSubjects.map(([subjectId, stats], index) => <tr key={subjectId} className={subjectId === reportFilterData.selectedSubjectId ? 'bg-amber-50' : ''}>
              <td className="p-3 font-semibold">{index + 1}</td>
              <td className="p-3 font-semibold">
                <a
                  href={getSubjectAnalysisHref(reportFilterData, subjectId)}
                  aria-current={subjectId === reportFilterData.selectedSubjectId ? 'page' : undefined}
                  title={`View grade breakdown for ${subjectDetails.get(subjectId)?.name ?? 'subject'}`}
                  className="text-navy hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600"
                >
                  {subjectDetails.get(subjectId)?.name ?? 'Subject'}
                </a>
                <span className="ml-2 text-xs font-normal text-slate-500">View breakdown</span>
              </td>
              <td className="p-3">{stats.students.size}</td>
              <td className="p-3">{stats.markCount}</td>
              <td className="p-3 font-bold">{(stats.percentTotal / stats.markCount).toFixed(1)}%</td>
              <td className="p-3">{stats.highestPercent.toFixed(1)}%</td>
            </tr>)}</tbody>
          </table>}
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <h2 className="border-b border-slate-200 p-4 font-bold text-slate-900">Grade breakdown · {subjectDetails.get(reportFilterData.selectedSubjectId)?.name ?? 'Selected subject'}</h2>
            {!chosenSubject || !orderedGradeBands.length ? <p className="p-5 text-sm text-slate-500">No grade breakdown is available for this subject.</p> : <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Achievement level</th><th className="p-3">Students</th><th className="p-3">Share</th><th className="p-3">Points</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{orderedGradeBands.map(([label, band]) => <tr key={label}>
                <td className="p-3 font-semibold">{label}</td>
                <td className="p-3">{band.students}</td>
                <td className="p-3">{(band.students / chosenSubject.students.size * 100).toFixed(1)}%</td>
                <td className="p-3">{band.points ?? '—'}</td>
              </tr>)}</tbody>
            </table>}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <h2 className="border-b border-slate-200 p-4 font-bold text-slate-900">Highest-performing students · {subjectDetails.get(reportFilterData.selectedSubjectId)?.name ?? 'Selected subject'}</h2>
            {!leadingStudents.length ? <p className="p-5 text-sm text-slate-500">No student results are available for this subject.</p> : <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="p-3">Rank</th><th className="p-3">Student</th><th className="p-3">Admission no.</th><th className="p-3">Average</th><th className="p-3">Level</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{leadingStudents.slice(0, 10).map((entry, index) => entry.student && <tr key={entry.student.id}>
                <td className="p-3 font-semibold">{index + 1}</td>
                <td className="p-3 font-semibold">{entry.student.first_name} {entry.student.last_name}</td>
                <td className="p-3">{entry.student.admission_number}</td>
                <td className="p-3 font-bold">{entry.averagePercent.toFixed(1)}%</td>
                <td className="p-3">{entry.bandLabel}</td>
              </tr>)}</tbody>
            </table>}
          </div>
        </section>
      </div>
    );
  }
  const requestHeaders = await headers();
  const reportOrigin = getReportOrigin(requestHeaders);
  const reportQrEntries: Array<readonly [string, { image: string; code: string }]> = [];
  for (let offset = 0; offset < resultSlips.length; offset += 8) {
    const batch = await Promise.all(resultSlips.slice(offset, offset + 8).map(async (resultSlip) => {
      const reportMarks = resultSlip.marks;
      const reportToken = createAssessmentReportToken({
        studentId: resultSlip.student.id,
        marks: reportMarks.map((mark) => {
          const assessment = assessmentsById.get(mark.assessment_id);
          return {
            markId: mark.id,
            assessmentId: mark.assessment_id,
            subjectId: assessment?.subject_id ?? '',
            maxScore: assessment?.max_score ?? null,
            score: mark.score,
            grade: mark.grade_label,
            points: mark.grade_points,
            publishedAt: mark.published_at,
          };
        }).sort((first, second) => first.markId.localeCompare(second.markId)),
      }, reportFilterData?.selectedGrade ?? gradeLevel);
      const verificationUrl = new URL('/verify-report', reportOrigin);
      verificationUrl.searchParams.set('token', reportToken);
      const qrImage = await QRCode.toDataURL(verificationUrl.toString(), {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 176,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      return [resultSlip.id, { image: qrImage, code: getAssessmentReportVerificationCode(reportToken) }] as const;
    }));
    reportQrEntries.push(...batch);
  }
  const reportQrBySlip = new Map(reportQrEntries);
  const amendmentsResult = audience === 'academics_admin' || audience === 'system_super_admin'
    ? await supabase.from('assessment_mark_amendments')
        .select('id,examination_mark_id,original_score,proposed_score,proposed_action,reason,requested_by')
        .eq('status', 'pending')
        .in('examination_mark_id', markRows.map((mark) => mark.id))
    : { data: [], error: null };
  if (amendmentsResult.error) throw new Error(`Could not load mark amendment requests: ${amendmentsResult.error.message}`);
  const markById = new Map(markRows.map((mark) => [mark.id, mark]));
  const renderResultSlip = (resultSlip: (typeof resultSlips)[number]) => {
    const { student, id: resultSlipId } = resultSlip;
    const studentMarks = resultSlip.marks;
    const studentClass = classes.get(student.class_id ?? '');
    const selectedTerm = terms.get(resultSlip.termId);
    const termName = selectedTerm?.name;
    const academicYearName = years.get(resultSlip.academicYearId);
    const examinationKindLabel = examinationKinds.find(([value]) => value === resultSlip.examinationKind)?.[1]
      ?? resultSlip.examinationKind.replaceAll('_', ' ');
    const reportPeriod = [termName, academicYearName].filter(Boolean).join(', ');
    const reportedSubjectCount = new Set(studentMarks.map((mark) => assessmentsById.get(mark.assessment_id)?.subject_id).filter(Boolean)).size;
    const totalRecordedPoints = studentMarks.reduce((total, mark) => total + (mark.grade_points ?? 0), 0);
    const latestPublication = studentMarks.map((mark) => mark.published_at).filter(Boolean).sort().at(-1);
    const reportQr = reportQrBySlip.get(resultSlipId);
    const examReferenceSuffix = resultSlipId.split(':').slice(1).join('-').replace(/[^a-zA-Z0-9-]/g, '').slice(-10).toUpperCase();
    const reportReference = `LET-${student.admission_number}-${latestPublication?.slice(0, 10).replaceAll('-', '') ?? 'PUBLISHED'}-${resultSlip.examinationKind.toUpperCase()}-${examReferenceSuffix}`;
    const percentages = studentMarks.flatMap((mark) => {
      const assessment = assessmentsById.get(mark.assessment_id);
      const percent = assessment
        ? normalizePercent(Number(mark.score), Number(assessment.max_score))
        : null;
      return percent === null ? [] : [percent];
    });
    const overallMeanPercent = mean(percentages);
    const applicableBands = comparableConfiguredBands(studentMarks.map((mark) => {
      const gradingScaleId = assessmentsById.get(mark.assessment_id)?.grading_scale_id;
      return gradingScaleId ? gradingBandsByScale.get(gradingScaleId) ?? [] : [];
    }));
    const overallPerformanceLevel = overallMeanPercent !== null && applicableBands
      ? configuredBandForPercent(overallMeanPercent, applicableBands)?.label ?? null
      : null;
    return (
      <article key={resultSlipId} className="assessment-report-page break-after-page rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:break-after-page print:rounded-none print:border-0 print:shadow-none">
        <div className="border-b border-slate-200 pb-4">
          <SchoolReportMasthead title={`${examinationKindLabel} Assessment Report`} />
          <p className="mt-2 text-center text-xs text-slate-500">{resultSlip.examName} · Report {reportReference} · Published {latestPublication ? new Date(latestPublication).toLocaleDateString('en-KE') : 'date unavailable'} · Reprinted {new Date().toLocaleDateString('en-KE')}</p>
        </div>
        <dl className="my-4 grid grid-cols-1 gap-0 overflow-hidden border border-slate-800 text-sm sm:grid-cols-2">
          <div className="p-3"><dt className="text-slate-500">Learner name</dt><dd className="font-semibold">{student.first_name} {student.last_name}</dd></div>
          <div className="p-3"><dt className="text-slate-500">Assessment number</dt><dd className="font-semibold">{student.knec_assessment_number || 'Not recorded'}</dd></div>
          <div className="p-3"><dt className="text-slate-500">Admission number</dt><dd className="font-semibold">{student.admission_number}</dd></div>
          <div className="p-3"><dt className="text-slate-500">Grade / class</dt><dd className="font-semibold">{studentClass?.grade_level || 'Not recorded'} / {studentClass?.name || 'Not recorded'}{studentClass?.stream ? ` · ${studentClass.stream}` : ''}</dd></div>
          <div className="p-3"><dt className="text-slate-500">Pathway</dt><dd className="font-semibold">{pathwayByStudent.get(student.id) ?? 'Not recorded'}</dd></div>
          <div className="p-3"><dt className="text-slate-500">Assessment period</dt><dd className="font-semibold">{reportPeriod || examinationKindLabel || 'Not recorded'}</dd></div>
        </dl>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse border border-slate-800 text-left text-sm print:min-w-0 print:text-xs">
            <thead><tr className="border-b border-slate-800 bg-slate-50 text-xs uppercase text-slate-700">
              <th className="border-r border-slate-800 p-2">S/No.</th>
              <th className="border-r border-slate-800 p-2">Learning area / subject</th>
              <th className="border-r border-slate-800 p-2">Category</th>
              <th className="border-r border-slate-800 p-2">Achievement level</th>
              <th className="border-r border-slate-800 p-2">Points</th>
              <th className="p-2">Score</th>
            </tr></thead>
            <tbody>
              {studentMarks.map((mark, index) => {
                const assessment = assessmentsById.get(mark.assessment_id);
                if (!assessment) return null;
                const subject = subjectDetails.get(assessment.subject_id);
                return <tr key={mark.id} className="border-b border-slate-800 align-top">
                  <td className="border-r border-slate-800 p-2">{index + 1}.</td>
                  <td className="border-r border-slate-800 p-2 font-semibold">{subject?.name ?? 'Subject'}</td>
                  <td className="border-r border-slate-800 p-2">{reportSubjectCategory(subject?.name ?? '', subject?.code ?? '')}</td>
                  <td className="border-r border-slate-800 p-2 font-semibold">{mark.grade_label || 'Not configured'}</td>
                  <td className="border-r border-slate-800 p-2">{mark.grade_points ?? '—'}</td>
                  <td className="p-2">{normalizePercent(Number(mark.score), Number(assessment.max_score))?.toFixed(1) ?? '—'}%</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <section className="mt-5 rounded-none border border-slate-800 p-3 text-sm">
          <h2 className="font-bold">Assessment Summary</h2>
          <p className="mt-1">Subjects reported: {reportedSubjectCount} · Published assessment records: {studentMarks.length}</p>
          {studentMarks.some((mark) => mark.grade_points !== null) && <p>Total recorded achievement points across these entries: {totalRecordedPoints}</p>}
          <p>Overall mean score: {overallMeanPercent === null ? '—' : `${overallMeanPercent.toFixed(1)}%`} · Performance level: {overallPerformanceLevel ?? 'Unavailable — linked grading scales differ or are not configured'}</p>
        </section>
        <section className="mt-4 rounded-none border border-slate-800 p-3 text-xs">
          <h2 className="font-bold uppercase">Key to achievement levels &amp; points:</h2>
          <div className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            <p><strong>EE1:</strong> Exceeding Expectations (8 pts)</p>
            <p><strong>EE2:</strong> Exceeding Expectations (7 pts)</p>
            <p><strong>ME1:</strong> Meeting Expectations (6 pts)</p>
            <p><strong>ME2:</strong> Meeting Expectations (5 pts)</p>
            <p><strong>AE1:</strong> Approaching Expectations (4 pts)</p>
            <p><strong>AE2:</strong> Approaching Expectations (3 pts)</p>
            <p><strong>BE1:</strong> Below Expectations (2 pts)</p>
            <p><strong>BE2:</strong> Below Expectations (1 pt)</p>
          </div>
        </section>
        <footer className="mt-10 grid items-end gap-6 text-xs sm:grid-cols-[1fr_auto_1fr]">
          <p className="border-t border-slate-700 pt-2">CLASS TEACHER / MENTOR<br />Date: ........................................</p>
          <div className="text-center">
            {reportQr && <Image src={reportQr.image} alt="Scan to verify this assessment report" width={104} height={104} unoptimized />}
            <p className="mt-1">Scan to verify</p>
            <p className="font-mono font-bold">{reportQr?.code}</p>
          </div>
          <p className="border-t border-slate-700 pt-2">SCHOOL PRINCIPAL<br />Date &amp; Official Stamp</p>
        </footer>
      </article>
    );
  };

  return (
    <div className={`space-y-6${reportFilterData ? ' assessment-report-print-root' : ''}${progressFilterData ? ' progress-report-print-root' : ''}`}>
      {reportFilterData && <style>{'@media print { @page { size: A4 portrait; margin: 10mm; } html, body { width: 100% !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: #fff !important; } body * { visibility: hidden !important; } .assessment-report-print-root, .assessment-report-print-root * { visibility: visible !important; } .assessment-report-print-root { position: absolute !important; top: 0 !important; left: 0 !important; display: block !important; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; } .assessment-report-page { box-sizing: border-box !important; display: block !important; width: 190mm !important; height: 277mm !important; min-height: 0 !important; max-height: 277mm !important; margin: 0 auto !important; padding: 5mm !important; overflow: hidden !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; } .assessment-report-page:last-of-type { break-after: auto; page-break-after: auto; } .assessment-report-page > div:first-child { padding-bottom: 2mm !important; } .assessment-report-page > div:first-child img { width: 18mm !important; height: 18mm !important; } .assessment-report-page > div:first-child h1 { margin-top: 1mm !important; font-size: 12pt !important; } .assessment-report-page > div:first-child h2 { margin-top: 1mm !important; font-size: 10pt !important; } .assessment-report-page > div:first-child p { font-size: 8pt !important; line-height: 1.2 !important; } .assessment-report-page dl { margin: 3mm 0 !important; font-size: 8pt !important; } .assessment-report-page dl > div { padding: 2mm !important; } .assessment-report-page table { width: 100% !important; min-width: 0 !important; table-layout: fixed !important; font-size: 8pt !important; } .assessment-report-page th, .assessment-report-page td { padding: 1.5mm !important; overflow-wrap: anywhere !important; } .assessment-report-page section { margin-top: 3mm !important; padding: 2.5mm !important; font-size: 8pt !important; break-inside: avoid !important; } .assessment-report-page section h2 { font-size: 8pt !important; } .assessment-report-page section > div { margin-top: 1.5mm !important; gap: 1mm 3mm !important; } .assessment-report-page footer { grid-template-columns: 1fr auto 1fr !important; gap: 4mm !important; margin-top: 5mm !important; font-size: 7pt !important; } .assessment-report-page footer img { width: 18mm !important; height: 18mm !important; } .assessment-report-page footer > div p { font-size: 7pt !important; } }'}</style>}
      {reportFilterData && <AssessmentReportSelection data={reportFilterData} />}
      {progressFilterData && <>
        <style>{'@media print { .progress-report-print-root details:not([open]) > :not(summary) { display: block !important; } .progress-report-print-root details > summary { display: none !important; } .progress-report-print-root .progress-exam-slips { display: block !important; } }'}</style>
        <ProgressReportFilters data={progressFilterData} />
      </>}
      <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Published academic records</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{reportFilterData ? 'Assessment reports' : 'Result slips and academic progress'}</h1><p className="mt-2 text-sm text-slate-600">Only approved and published marks are displayed.</p></div>
        <div className="flex items-center gap-3">
          {(audience === 'teacher' || audience === 'student') && <PortalBackLink href={audience === 'student' ? '/student' : '/teacher'} />}
          <PrintReportButton />
        </div>
      </header>
      {progressFilterData && progressExamGroups.map((group, index) => {
        const termName = terms.get(group.termId)?.name ?? 'Term';
        const yearName = years.get(group.academicYearId) ?? 'Academic year';
        const examTypeName = examinationKinds.find(([value]) => value === group.examinationKind)?.[1]
          ?? group.examinationKind.replaceAll('_', ' ');
        return (
          <details key={group.key} open={index === 0} className="progress-exam-group overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-slate-50 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">
              <span>
                <span className="block font-bold text-slate-900">{group.name}</span>
                <span className="mt-1 block text-sm text-slate-600">{examTypeName} · {termName}, {yearName}</span>
              </span>
              <span className="text-sm font-semibold text-navy">{group.studentCount} {group.studentCount === 1 ? 'student' : 'students'} · {group.markCount} published marks</span>
            </summary>
            <div className="progress-exam-slips space-y-6 p-4 sm:p-5">
              {group.resultSlips.map(renderResultSlip)}
            </div>
          </details>
        );
      })}
      {!progressFilterData && resultSlips.map((resultSlip) => {
        const { student, id: resultSlipId } = resultSlip;
        const studentMarks = resultSlip.marks;
        const studentClass = classes.get(student.class_id ?? '');
        const selectedTerm = terms.get(resultSlip.termId);
        const termName = selectedTerm?.name;
        const academicYearName = years.get(resultSlip.academicYearId);
        const examinationKindLabel = examinationKinds.find(([value]) => value === resultSlip.examinationKind)?.[1]
          ?? resultSlip.examinationKind.replaceAll('_', ' ');
        const reportPeriod = [termName, academicYearName].filter(Boolean).join(', ');
        const reportedSubjectCount = new Set(studentMarks.map((mark) => assessmentsById.get(mark.assessment_id)?.subject_id).filter(Boolean)).size;
        const totalRecordedPoints = studentMarks.reduce((total, mark) => total + (mark.grade_points ?? 0), 0);
        const latestPublication = studentMarks.map((mark) => mark.published_at).filter(Boolean).sort().at(-1);
        const reportQr = reportQrBySlip.get(resultSlipId);
        const examReferenceSuffix = resultSlipId.split(':').slice(1).join('-').replace(/[^a-zA-Z0-9-]/g, '').slice(-10).toUpperCase();
        const reportReference = `LET-${student.admission_number}-${latestPublication?.slice(0, 10).replaceAll('-', '') ?? 'PUBLISHED'}-${resultSlip.examinationKind.toUpperCase()}-${examReferenceSuffix}`;
        const percentages = studentMarks.flatMap((mark) => {
          const assessment = assessmentsById.get(mark.assessment_id);
          const percent = assessment
            ? normalizePercent(Number(mark.score), Number(assessment.max_score))
            : null;
          return percent === null ? [] : [percent];
        });
        const overallMeanPercent = mean(percentages);
        const applicableBands = comparableConfiguredBands(studentMarks.map((mark) => {
          const gradingScaleId = assessmentsById.get(mark.assessment_id)?.grading_scale_id;
          return gradingScaleId ? gradingBandsByScale.get(gradingScaleId) ?? [] : [];
        }));
        const overallPerformanceLevel = overallMeanPercent !== null && applicableBands
          ? configuredBandForPercent(overallMeanPercent, applicableBands)?.label ?? null
          : null;
        return (
          <article key={resultSlipId} className="assessment-report-page break-after-page rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:break-after-page print:rounded-none print:border-0 print:shadow-none">
            <div className="border-b border-slate-200 pb-4">
              <SchoolReportMasthead title={`${examinationKindLabel} Assessment Report`} />
              <p className="mt-2 text-center text-xs text-slate-500">{resultSlip.examName} · Report {reportReference} · Published {latestPublication ? new Date(latestPublication).toLocaleDateString('en-KE') : 'date unavailable'} · Reprinted {new Date().toLocaleDateString('en-KE')}</p>
            </div>
            <dl className="my-4 grid grid-cols-1 gap-0 overflow-hidden border border-slate-800 text-sm sm:grid-cols-2">
              <div className="p-3"><dt className="text-slate-500">Learner name</dt><dd className="font-semibold">{student.first_name} {student.last_name}</dd></div>
              <div className="p-3"><dt className="text-slate-500">Assessment number</dt><dd className="font-semibold">{student.knec_assessment_number || 'Not recorded'}</dd></div>
              <div className="p-3"><dt className="text-slate-500">Admission number</dt><dd className="font-semibold">{student.admission_number}</dd></div>
              <div className="p-3"><dt className="text-slate-500">Grade / class</dt><dd className="font-semibold">{studentClass?.grade_level || 'Not recorded'} / {studentClass?.name || 'Not recorded'}{studentClass?.stream ? ` · ${studentClass.stream}` : ''}</dd></div>
              <div className="p-3"><dt className="text-slate-500">Pathway</dt><dd className="font-semibold">{pathwayByStudent.get(student.id) ?? 'Not recorded'}</dd></div>
              <div className="p-3"><dt className="text-slate-500">Assessment period</dt><dd className="font-semibold">{reportPeriod || examinationKindLabel || 'Not recorded'}</dd></div>
            </dl>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse border border-slate-800 text-left text-sm print:min-w-0 print:text-xs">
                <thead><tr className="border-b border-slate-800 bg-slate-50 text-xs uppercase text-slate-700">
                  <th className="border-r border-slate-800 p-2">S/No.</th>
                  <th className="border-r border-slate-800 p-2">Learning area / subject</th>
                  <th className="border-r border-slate-800 p-2">Category</th>
                  <th className="border-r border-slate-800 p-2">Achievement level</th>
                  <th className="border-r border-slate-800 p-2">Points</th>
                  <th className="p-2">Score</th>
                </tr></thead>
                <tbody>
                  {studentMarks.map((mark, index) => {
                    const assessment = assessmentsById.get(mark.assessment_id);
                    if (!assessment) return null;
                    const subject = subjectDetails.get(assessment.subject_id);
                    return <tr key={mark.id} className="border-b border-slate-800 align-top">
                      <td className="border-r border-slate-800 p-2">{index + 1}.</td>
                      <td className="border-r border-slate-800 p-2 font-semibold">{subject?.name ?? 'Subject'}</td>
                      <td className="border-r border-slate-800 p-2">{reportSubjectCategory(subject?.name ?? '', subject?.code ?? '')}</td>
                      <td className="border-r border-slate-800 p-2 font-semibold">{mark.grade_label || 'Not configured'}</td>
                      <td className="border-r border-slate-800 p-2">{mark.grade_points ?? '—'}</td>
                      <td className="p-2">{normalizePercent(Number(mark.score), Number(assessment.max_score))?.toFixed(1) ?? '—'}%</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            <section className="mt-5 rounded-none border border-slate-800 p-3 text-sm">
              <h2 className="font-bold">Assessment Summary</h2>
              <p className="mt-1">Subjects reported: {reportedSubjectCount} · Published assessment records: {studentMarks.length}</p>
              {studentMarks.some((mark) => mark.grade_points !== null) && <p>Total recorded achievement points across these entries: {totalRecordedPoints}</p>}
              <p>Overall mean score: {overallMeanPercent === null ? '—' : `${overallMeanPercent.toFixed(1)}%`} · Performance level: {overallPerformanceLevel ?? 'Unavailable — linked grading scales differ or are not configured'}</p>
            </section>
            <section className="mt-4 rounded-none border border-slate-800 p-3 text-xs">
              <h2 className="font-bold uppercase">Key to achievement levels &amp; points:</h2>
              <div className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                <p><strong>EE1:</strong> Exceeding Expectations (8 pts)</p>
                <p><strong>EE2:</strong> Exceeding Expectations (7 pts)</p>
                <p><strong>ME1:</strong> Meeting Expectations (6 pts)</p>
                <p><strong>ME2:</strong> Meeting Expectations (5 pts)</p>
                <p><strong>AE1:</strong> Approaching Expectations (4 pts)</p>
                <p><strong>AE2:</strong> Approaching Expectations (3 pts)</p>
                <p><strong>BE1:</strong> Below Expectations (2 pts)</p>
                <p><strong>BE2:</strong> Below Expectations (1 pt)</p>
              </div>
            </section>
            <footer className="mt-10 grid items-end gap-6 text-xs sm:grid-cols-[1fr_auto_1fr]">
              <p className="border-t border-slate-700 pt-2">CLASS TEACHER / MENTOR<br />Date: ........................................</p>
              <div className="text-center">
                {reportQr && <Image src={reportQr.image} alt="Scan to verify this assessment report" width={104} height={104} unoptimized />}
                <p className="mt-1">Scan to verify</p>
                <p className="font-mono font-bold">{reportQr?.code}</p>
              </div>
              <p className="border-t border-slate-700 pt-2">SCHOOL PRINCIPAL<br />Date &amp; Official Stamp</p>
            </footer>
          </article>
        );
      })}
      {(audience === 'academics_admin' || audience === 'system_super_admin') && (amendmentsResult.data ?? []).length > 0 && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 print:hidden">
        <h2 className="font-bold text-amber-950">Pending published-result review</h2>
        <ul className="mt-3 divide-y divide-amber-200">{(amendmentsResult.data ?? []).map((amendment) => {
          const mark = markById.get(amendment.examination_mark_id);
          const learner = mark ? studentById.get(mark.student_id) : null;
          const isVoid = amendment.proposed_action === 'void';
          return <li key={amendment.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{learner ? `${learner.first_name} ${learner.last_name} · ${learner.admission_number}` : 'Learner'} · {isVoid ? `void published mark (${amendment.original_score})` : `${amendment.original_score} → ${amendment.proposed_score}`}</p><p className="mt-1 text-slate-700">{amendment.reason}</p></div><div className="flex gap-2"><ReviewMarkAmendmentForm id={amendment.id} decision="approved" label={isVoid ? 'Approve void' : 'Approve'} voidRequest={isVoid} /><ReviewMarkAmendmentForm id={amendment.id} decision="rejected" label="Reject" voidRequest={isVoid} /></div></li>;
        })}</ul>
      </section>}
    </div>
  );
}

function getReportOrigin(requestHeaders: Headers) {
  const host = (requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '').split(',')[0].trim();
  const protocol = (requestHeaders.get('x-forwarded-proto') ?? 'https').split(',')[0].trim().toLowerCase();
  if (!host || (protocol !== 'https' && protocol !== 'http')) {
    throw new Error('Could not determine the secure report verification URL.');
  }
  const origin = new URL(`${protocol}://${host}`);
  if (origin.username || origin.password || origin.host !== host) {
    throw new Error('The report verification host is invalid.');
  }
  return origin.origin;
}

type ReportFilterData = {
  mode: 'analysis' | 'reports';
  years: Array<{ id: string; name: string; is_current: boolean }>;
  terms: Array<{ id: string; name: string; academic_year_id: string }>;
  grades: string[];
  examTypes: ReadonlyArray<readonly [string, string]>;
  subjects: Array<{ id: string; name: string }>;
  selectedYearId: string;
  selectedTermId: string;
  selectedGrade: string;
  selectedExamType: string;
  selectedSubjectId: string;
  studentSearch: string;
  action: string;
  hasRun: boolean;
};

type ProgressFilterData = {
  years: Array<{ id: string; name: string; is_current: boolean }>;
  terms: Array<{ id: string; name: string; academic_year_id: string; yearName: string }>;
  examTypes: ReadonlyArray<readonly [string, string]>;
  selectedYearId: string;
  selectedTermId: string;
  selectedExamType: string;
  studentSearch: string;
  action: string;
  gradeLevel?: string;
};

function matchesStudentSearch(
  student: { first_name: string; middle_name: string | null; last_name: string; admission_number: string },
  search: string,
) {
  const normalizedSearch = search.toLocaleLowerCase();
  const tokens = normalizedSearch.split(/\s+/).filter(Boolean);
  const fullName = [student.first_name, student.middle_name, student.last_name]
    .filter(Boolean).join(' ').toLocaleLowerCase();
  const admissionNumber = student.admission_number.toLocaleLowerCase();
  return admissionNumber.includes(normalizedSearch)
    || tokens.every((token) => fullName.includes(token))
    || tokens.every((token) => admissionNumber.includes(token));
}

function ProgressReportFilters({ data }: { data: ProgressFilterData }) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 print:hidden">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Progress history</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Filter assessment reports</h1>
        <p className="mt-2 text-sm text-slate-600">Choose an academic year, term, and exam type to keep progress reports organized. Older published results remain available in the filters.</p>
      </div>
      <form method="get" action={data.action} className={`grid gap-3 sm:grid-cols-2 ${data.gradeLevel ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
      {data.gradeLevel && <>
        <input type="hidden" name="grade" value={data.gradeLevel} />
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Find student
          <input name="q" type="search" maxLength={100} defaultValue={data.studentSearch} placeholder="Name or admission number" className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
      </>}
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Academic year
          <select name="year" defaultValue={data.selectedYearId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="all">All academic years</option>
            {data.years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Current' : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Term
          <select name="term" defaultValue={data.selectedTermId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All terms</option>
            {data.terms.map((term) => <option key={term.id} value={term.id}>{term.name}{data.selectedYearId === 'all' ? ` · ${term.yearName}` : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Exam type
          <select name="exam_type" defaultValue={data.selectedExamType} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">All exam types</option>
            {data.examTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Show reports</button>
      </form>
    </section>
  );
}

function ProgressStudentSearchEmpty({
  gradeLevel,
  search,
  selection,
}: {
  gradeLevel?: string;
  search: string;
  selection?: ProgressSelection;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Student not found</h1>
        <p role="status" className="mt-2 text-sm text-slate-600">
          No student in {gradeLevel ?? 'this grade'} matches “{search}”. Check the spelling or admission number and search again.
        </p>
      </div>
      <form method="get" action="/teacher/progress" className="flex max-w-xl flex-wrap items-end gap-3">
        <input type="hidden" name="grade" value={gradeLevel ?? 'Grade 10'} />
        {selection?.year !== undefined && <input type="hidden" name="year" value={selection.year} />}
        {selection?.term !== undefined && <input type="hidden" name="term" value={selection.term} />}
        {selection?.examType !== undefined && <input type="hidden" name="exam_type" value={selection.examType} />}
        <label className="grid min-w-56 flex-1 gap-1 text-xs font-semibold text-slate-700">
          Student name or admission number
          <input name="q" type="search" maxLength={100} defaultValue={search} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
        <button className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Search again</button>
      </form>
    </section>
  );
}

function getSubjectAnalysisHref(data: ReportFilterData, subjectId: string) {
  const search = new URLSearchParams({
    year: data.selectedYearId,
    term: data.selectedTermId,
    exam_type: data.selectedExamType,
    grade: data.selectedGrade,
    subject: subjectId,
    run: '1',
  });
  if (data.studentSearch) search.set('q', data.studentSearch);
  return `${data.action}?${search.toString()}`;
}

function AssessmentReportSelection({
  data,
  message,
}: {
  data: ReportFilterData;
  message?: string;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 print:hidden">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Exam management</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{data.mode === 'analysis' ? 'Published results analysis' : 'Assessment report'}</h1>
        <p className="mt-2 text-sm text-slate-600">{data.mode === 'analysis'
          ? 'Choose the academic year, term, exam type, and grade to analyse published results. Select a subject to view its grade breakdown and highest-performing students. You can also click a subject in the ranking below.'
          : 'Choose the academic year, term, exam type, and grade to generate printable reports from published results. Search by student name or admission number to generate an individual report.'}</p>
      </div>
      <form method="get" action={data.action} className={`grid gap-3 sm:grid-cols-2 ${data.mode === 'analysis' ? 'xl:grid-cols-7' : 'xl:grid-cols-6'}`}>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Academic year
          <select name="year" required defaultValue={data.selectedYearId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Select academic year</option>
            {data.years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Current' : ''}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Term
          <select name="term" required defaultValue={data.selectedTermId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Select term</option>
            {data.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Exam type
          <select name="exam_type" required defaultValue={data.selectedExamType} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Select exam type</option>
            {data.examTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Grade
          <select name="grade" required defaultValue={data.selectedGrade} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Select grade</option>
            {data.grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
          </select>
        </label>
        {data.mode === 'analysis' && <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Subject
          <select name="subject" required defaultValue={data.selectedSubjectId} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
            <option value="">Select subject</option>
            {data.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>}
        <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 xl:col-span-2">
          {data.mode === 'analysis' ? 'Student (optional filter)' : 'Individual student (optional)'}
          <input name="q" type="search" maxLength={100} defaultValue={data.studentSearch} placeholder="Name or admission number" className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
        <button name="run" value="1" className={`rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white sm:col-span-2 ${data.mode === 'analysis' ? 'xl:col-span-7' : 'xl:col-span-6'}`}>
          {data.mode === 'analysis'
            ? data.studentSearch ? 'Find student and analyse' : 'Analyse'
            : data.studentSearch ? 'Generate individual report' : 'Generate reports'}
        </button>
      </form>
      <p className="text-xs text-slate-500">{data.mode === 'analysis'
        ? 'Enter part or all of a student’s name or admission number, then select Analyse to limit the subject analysis to matching students.'
        : 'Enter part or all of a student’s name or admission number to generate a report for matching student records.'}</p>
      {message && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{message}</p>}
    </section>
  );
}

function EmptyResults() {
  return <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold text-slate-900">No published results available</h1><p className="mt-2 text-sm text-slate-600">Published result slips will appear here when authorized academic staff release them.</p></section>;
}

function EmptyProgressResults({ message }: { message?: string }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h2 className="text-xl font-bold text-slate-900">No published results for these filters</h2><p className="mt-2 text-sm text-slate-600">{message ?? 'Try another academic year, term, or exam type. Published results will appear here when available.'}</p></section>;
}
