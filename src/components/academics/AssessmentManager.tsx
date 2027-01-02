import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { loadActiveAcademicClasses } from '@/lib/supabase/academic-classes';
import { assignAssessmentGradingScale, requestMarkAmendment, requestMarkVoid, setAssessmentMaximumScore, transitionAssessmentMarks } from '@/app/academics-admin/actions';
import MarksEntryTools from './MarksEntryTools';
import SaveMarksForm from './SaveMarksForm';
import RemoveUnpublishedMarkForm from './RemoveUnpublishedMarkForm';
import AcademicExamSummary from './AcademicExamSummary';
import CreateAcademicExamForm from './CreateAcademicExamForm';
import DeleteAcademicExamForm from './DeleteAcademicExamForm';
import ExamTransitionForm from './ExamTransitionForm';

type PortalRole = 'academics_admin' | 'system_super_admin' | 'teacher' | 'principal_admin' | 'deputy_principal';
type AssessmentFilters = { year?: string; term?: string; subject?: string; classId?: string; grade?: string };

export default async function AssessmentManager({
  role,
  gradeLevel,
  assessmentId,
  examId,
  showCreationForm = false,
  filters = {},
}: {
  role: PortalRole;
  gradeLevel: string;
  assessmentId?: string;
  examId?: string;
  showCreationForm?: boolean;
  filters?: AssessmentFilters;
}) {
  const { user, supabase } = await requireSchoolRole([role]);
  const portalBase = role === 'teacher' ? '/teacher'
    : role === 'principal_admin' ? '/admin'
      : role === 'deputy_principal' ? '/deputy-principal'
        : role === 'system_super_admin' ? '/system-admin' : '/academics-admin';
  const isTeachingRole = ['teacher', 'principal_admin', 'deputy_principal'].includes(role);
  const canManageAssessments = !isTeachingRole;
  const canSetAssessmentMaximum = canManageAssessments || role === 'teacher';
  const { classes: allClassRows, schemaPending } = await loadActiveAcademicClasses(supabase);
  const classRows = allClassRows.filter((classRow) => classRow.grade_level === gradeLevel);
  const classIds = classRows.map((classRow) => classRow.id);
  const [subjectResult, termResult, yearResult, assessmentResult, gradingScaleResult] = await Promise.all([
    supabase.from('subjects').select('id,name,code').eq('is_active', true).order('name'),
    supabase.from('terms').select('id,name,academic_year_id,starts_on').order('starts_on', { ascending: false }),
    supabase.from('academic_years').select('id,name,is_current'),
    classIds.length ? supabase.from('assessments').select('id,name,class_id,subject_id,term_id,max_score,max_score_configured,assessed_on,starts_on,ends_on,examination_kind,grading_scale_id,deadline_at,workflow_status,assigned_teacher_profile_id,exam_id').in('class_id', classIds).order('assessed_on', { ascending: false }).limit(500) : Promise.resolve({ data: [], error: null }),
    supabase.from('assessment_grading_scales').select('id,name,version,academic_year_id,grade_level,status').order('version', { ascending: false }),
  ]);
  if (subjectResult.error) throw new Error(`Could not load subjects: ${subjectResult.error.message}`);
  if (termResult.error) throw new Error(`Could not load terms: ${termResult.error.message}`);
  if (yearResult.error) throw new Error(`Could not load academic years: ${yearResult.error.message}`);
  if (assessmentResult.error) throw new Error(`Could not load ${gradeLevel} assessments: ${assessmentResult.error.message}`);
  if (gradingScaleResult.error) throw new Error(`Could not load active grading scales: ${gradingScaleResult.error.message}`);

  const yearRows = yearResult.data ?? [];
  const defaultYearId = yearRows.find((year) => year.is_current)?.id ?? yearRows.find((year) => year.name === '2027')?.id ?? '';
  const selectedYearId = filters.year === ''
    ? ''
    : filters.year && yearRows.some((year) => year.id === filters.year)
      ? filters.year
      : defaultYearId;
  const offeringYearIds = selectedYearId ? [selectedYearId] : yearRows.map((year) => year.id);
  const offeredResult = offeringYearIds.length
    ? await supabase.from('grade_subject_offerings').select('subject_id,academic_year_id').eq('grade_level', gradeLevel).eq('is_active', true).in('academic_year_id', offeringYearIds)
    : { data: [], error: null };
  if (offeredResult.error) throw new Error(`Could not load ${gradeLevel} subject offerings: ${offeredResult.error.message}`);
  const configuredSubjectIds = new Set([
    ...(offeredResult.data ?? []).map((offering) => offering.subject_id),
  ]);
  const subjectRows = (subjectResult.data ?? []).filter((subject) => configuredSubjectIds.has(subject.id));
  const termRows = termResult.data ?? [];
  const yearNames = new Map(yearRows.map((year) => [year.id, year.name]));
  const selectedClassId = classRows.some((classRow) => classRow.id === filters.classId) ? filters.classId : '';
  const selectedTermId = termRows.some((term) => term.id === filters.term && (!selectedYearId || term.academic_year_id === selectedYearId)) ? filters.term : '';
  const selectedSubjectId = subjectRows.some((subject) => subject.id === filters.subject) ? filters.subject : '';
  const allGradingScales = gradingScaleResult.data ?? [];
  const gradingScales = allGradingScales.filter((scale) => scale.status === 'active');
  const gradingScaleNames = new Map(allGradingScales.map((scale) => [scale.id, `${yearNames.get(scale.academic_year_id) ?? 'Year'} · ${scale.name} v${scale.version} (${scale.status})`]));
  const assessments = assessmentResult.data ?? [];
  const classById = new Map(classRows.map((classRow) => [classRow.id, classRow]));
  const subjectById = new Map((subjectResult.data ?? []).map((subject) => [subject.id, subject.name]));
  const termById = new Map(termRows.map((term) => [term.id, term.name]));
  const termDetailsById = new Map(termRows.map((term) => [term.id, term]));
  const visibleAssessments = assessments.filter((assessment) => {
    if (examId) return assessment.exam_id === examId;
    const term = termRows.find((termRow) => termRow.id === assessment.term_id);
    return (!selectedYearId || term?.academic_year_id === selectedYearId)
      && (!selectedTermId || assessment.term_id === selectedTermId)
      && (!selectedClassId || assessment.class_id === selectedClassId)
      && (!selectedSubjectId || assessment.subject_id === selectedSubjectId);
  });
  const groupedAssessments = new Map<string, typeof visibleAssessments>();
  for (const assessment of visibleAssessments) {
    const groupId = assessment.exam_id ? `exam:${assessment.exam_id}` : `assessment:${assessment.id}`;
    groupedAssessments.set(groupId, [...(groupedAssessments.get(groupId) ?? []), assessment]);
  }
  const examGroups = Array.from(groupedAssessments.entries()).map(([id, subjectAssessments]) => ({ id, subjectAssessments }));
  const examGroupsByTerm = new Map<string, typeof examGroups>();
  for (const examGroup of examGroups) {
    const termId = examGroup.subjectAssessments[0].term_id;
    const termExamGroups = examGroupsByTerm.get(termId) ?? [];
    termExamGroups.push(examGroup);
    examGroupsByTerm.set(termId, termExamGroups);
  }
  const termGroups = Array.from(examGroupsByTerm.entries()).sort(([firstTermId], [secondTermId]) => {
    const firstTerm = termDetailsById.get(firstTermId);
    const secondTerm = termDetailsById.get(secondTermId);
    return (secondTerm?.starts_on ?? '').localeCompare(firstTerm?.starts_on ?? '')
      || (secondTerm?.name ?? '').localeCompare(firstTerm?.name ?? '');
  });
  const visibleAssessmentIds = visibleAssessments.map((assessment) => assessment.id);
  const visibleExamIds = Array.from(new Set(visibleAssessments
    .map((assessment) => assessment.exam_id)
    .filter((id): id is string => !!id)
    .concat(examId ? [examId] : [])));
  const [rosterProgressResult, markProgressResult, examStatusResult] = await Promise.all([
    visibleAssessmentIds.length
      ? supabase.from('assessment_student_roster').select('assessment_id,student_id').in('assessment_id', visibleAssessmentIds)
      : Promise.resolve({ data: [], error: null }),
    visibleAssessmentIds.length
      ? supabase.from('examination_marks').select('assessment_id,workflow_status').in('assessment_id', visibleAssessmentIds)
      : Promise.resolve({ data: [], error: null }),
    visibleExamIds.length
      ? supabase.from('academic_exams').select('id,name,workflow_status,created_at').in('id', visibleExamIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (rosterProgressResult.error) throw new Error(`Could not load marksheet enrollment progress: ${rosterProgressResult.error.message}`);
  if (markProgressResult.error) throw new Error(`Could not load marksheet entry progress: ${markProgressResult.error.message}`);
  if (examStatusResult.error) throw new Error(`Could not load examination publication status: ${examStatusResult.error.message}`);
  const rosterProgressCounts = new Map<string, number>();
  (rosterProgressResult.data ?? []).forEach((row) => {
    rosterProgressCounts.set(row.assessment_id, (rosterProgressCounts.get(row.assessment_id) ?? 0) + 1);
  });
  const markProgressByAssessment = new Map<string, { entered: number; approved: number }>();
  for (const mark of markProgressResult.data ?? []) {
    const progress = markProgressByAssessment.get(mark.assessment_id) ?? { entered: 0, approved: 0 };
    if (mark.workflow_status !== 'voided') progress.entered += 1;
    if (mark.workflow_status === 'approved' || mark.workflow_status === 'published') progress.approved += 1;
    markProgressByAssessment.set(mark.assessment_id, progress);
  }
  const examStatusById = new Map((examStatusResult.data ?? []).map((exam) => [exam.id, exam]));
  const selectedAssessment = assessmentId ? assessments.find((assessment) => assessment.id === assessmentId) : undefined;

  if (examId) {
    const exam = examStatusById.get(examId);
    if (!exam || !visibleAssessments.length) {
      return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">That examination is unavailable for {gradeLevel}. Select an exam from the list.</p>;
    }

    const examTerm = termDetailsById.get(visibleAssessments[0].term_id);
    const sortedExamAssessments = [...visibleAssessments].sort((first, second) =>
      (subjectById.get(first.subject_id) ?? '').localeCompare(subjectById.get(second.subject_id) ?? '')
      || (classById.get(first.class_id)?.name ?? '').localeCompare(classById.get(second.class_id)?.name ?? ''));

    return <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{gradeLevel} · {yearNames.get(examTerm?.academic_year_id ?? '') ?? 'Academic year'} · {examTerm?.name ?? 'Term'}</p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{exam.name}</h1>
          <p className="mt-1 text-sm capitalize text-slate-600">{visibleAssessments[0].examination_kind.replaceAll('_', ' ')} · {visibleAssessments.length} subject sheets · {exam.workflow_status}</p>
        </div>
        <Link
          href={`${portalBase}/assessments?grade=${encodeURIComponent(gradeLevel)}&year=${encodeURIComponent(examTerm?.academic_year_id ?? '')}`}
          className="text-sm font-bold text-navy underline"
        >
          Back to exams
        </Link>
      </header>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">Subjects in this exam</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {sortedExamAssessments.map((assessment) => {
            const rosterCount = rosterProgressCounts.get(assessment.id) ?? 0;
            const progress = markProgressByAssessment.get(assessment.id) ?? { entered: 0, approved: 0 };
            const actionLabel = assessment.workflow_status === 'published'
              ? 'View published marks'
              : assessment.max_score_configured
                ? 'Enter marks'
                : canSetAssessmentMaximum ? 'Set maximum' : 'View marksheet';
            return <li key={assessment.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <h3 className="font-bold text-slate-900">{subjectById.get(assessment.subject_id) ?? 'Subject'}</h3>
                <p className="mt-1 text-xs text-slate-600">{classById.get(assessment.class_id)?.name ?? 'Class'} · {rosterCount} learners</p>
                <p className="mt-1 text-xs text-slate-500">Marks entered: {progress.entered}/{rosterCount} · Approved or published: {progress.approved}/{rosterCount}</p>
              </div>
              <Link href={`${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${assessment.id}`} className="self-start rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">
                {actionLabel}
              </Link>
            </li>;
          })}
        </ul>
      </section>
    </div>;
  }

  if (assessmentId && !selectedAssessment) {
    return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">That assessment is unavailable for {gradeLevel}. Select an assessment from the list.</p>;
  }

  const selectedRosterResult = selectedAssessment
    ? await supabase.from('assessment_student_roster').select('student_id').eq('assessment_id', selectedAssessment.id)
    : { data: [], error: null };
  if (selectedRosterResult.error) throw new Error(`Could not load subject enrollment: ${selectedRosterResult.error.message}`);
  const rosterStudentIds = Array.from(new Set((selectedRosterResult.data ?? []).map((row) => row.student_id)));
  const selectedStudentsResult = selectedAssessment && rosterStudentIds.length
    ? await supabase.from('students').select('id,admission_number,knec_assessment_number,first_name,last_name')
        .eq('class_id', selectedAssessment.class_id).in('id', rosterStudentIds).order('last_name').limit(1000)
    : { data: [], error: null };
  if (selectedStudentsResult?.error) throw new Error(`Could not load assessment learners: ${selectedStudentsResult.error.message}`);
  const selectedMarksResult = selectedAssessment
    ? await supabase.from('examination_marks')
        .select('id,student_id,score,workflow_status,teacher_remarks,competency_level,recorded_by,grade_label,grade_points,grade_remark')
        .eq('assessment_id', selectedAssessment.id)
    : null;
  if (selectedMarksResult?.error) throw new Error(`Could not load assessment marks: ${selectedMarksResult.error.message}`);
  const examResult = selectedAssessment?.exam_id
    ? await supabase.from('academic_exams').select('id,name,workflow_status,published_at').eq('id', selectedAssessment.exam_id).maybeSingle()
    : null;
  if (examResult?.error) throw new Error(`Could not load the exam record: ${examResult.error.message}`);
  const examAssessmentsResult = selectedAssessment?.exam_id
    ? await supabase.from('assessments').select('id,subject_id,workflow_status,max_score_configured,grading_scale_id').eq('exam_id', selectedAssessment.exam_id).order('subject_id')
    : null;
  if (examAssessmentsResult?.error) throw new Error(`Could not load the exam subject list: ${examAssessmentsResult.error.message}`);
  const examAssessmentRows = examAssessmentsResult?.data ?? [];
  const examAssessmentIds = examAssessmentRows.map((assessment) => assessment.id);
  const examRosterResult = examAssessmentIds.length
    ? await supabase.from('assessment_student_roster').select('assessment_id,student_id').in('assessment_id', examAssessmentIds)
    : { data: [], error: null };
  if (examRosterResult.error) throw new Error(`Could not load subject learner rosters: ${examRosterResult.error.message}`);
  const examMarksResult = examAssessmentIds.length
    ? await supabase.from('examination_marks').select('assessment_id,workflow_status').in('assessment_id', examAssessmentIds)
    : null;
  if (examMarksResult?.error) throw new Error(`Could not load exam mark progress: ${examMarksResult.error.message}`);
  const publicationHistoryResult = selectedAssessment && canManageAssessments
    ? await supabase.from('assessment_result_publication_history')
        .select('id,action,actor_profile_id,reason,total_students,published_marks,incomplete_students,created_at')
        .eq('assessment_id', selectedAssessment.id).order('created_at', { ascending: false }).limit(20)
    : { data: [], error: null };
  if (publicationHistoryResult.error) throw new Error(`Could not load publication history: ${publicationHistoryResult.error.message}`);
  const selectedMarks = selectedMarksResult?.data ?? [];
  const markByStudent = new Map(selectedMarks.map((mark) => [mark.student_id, mark]));
  const studentRows = selectedStudentsResult?.data ?? [];
  const exam = examResult?.data ?? null;
  const examMarks = examMarksResult?.data ?? [];
  const examRosterCounts = new Map<string, number>();
  (examRosterResult.data ?? []).forEach((row) => {
    examRosterCounts.set(row.assessment_id, (examRosterCounts.get(row.assessment_id) ?? 0) + 1);
  });
  const examMarksByAssessment = new Map<string, typeof examMarks>();
  examMarks.forEach((mark) => {
    examMarksByAssessment.set(mark.assessment_id, [
      ...(examMarksByAssessment.get(mark.assessment_id) ?? []),
      mark,
    ]);
  });
  const examEntryReadySubjectCount = examAssessmentRows.filter((assessment) => {
    const rosterCount = examRosterCounts.get(assessment.id) ?? 0;
    const marks = examMarksByAssessment.get(assessment.id) ?? [];
    return (rosterCount === 0 && marks.length === 0) || assessment.max_score_configured;
  }).length;
  const requiredExamAssessments = examAssessmentRows.filter((assessment) =>
    (examRosterCounts.get(assessment.id) ?? 0) > 0 || (examMarksByAssessment.get(assessment.id) ?? []).length > 0);
  const publicationBlockers = requiredExamAssessments.flatMap((assessment) => {
    const marks = examMarksByAssessment.get(assessment.id) ?? [];
    const issues = [
      !assessment.max_score_configured ? 'Set the maximum score' : null,
      !assessment.grading_scale_id ? 'Assign a grading scale' : null,
      !marks.some((mark) => mark.workflow_status === 'approved' || mark.workflow_status === 'published')
        ? 'Approve at least one student mark' : null,
    ].filter((issue): issue is string => issue !== null);
    if (!issues.length) return [];
    return [{
      assessmentId: assessment.id,
      subjectName: subjectById.get(assessment.subject_id) ?? 'Subject',
      issues,
      marksheetHref: `${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${assessment.id}`,
    }];
  });
  const incompleteResultCount = requiredExamAssessments.reduce((total, assessment) => {
    const rosterCount = examRosterCounts.get(assessment.id) ?? 0;
    const approvedCount = (examMarksByAssessment.get(assessment.id) ?? [])
      .filter((mark) => mark.workflow_status === 'approved' || mark.workflow_status === 'published').length;
    return total + Math.max(rosterCount - approvedCount, 0);
  }, 0);
  const examReadySubjectCount = examAssessmentRows.filter((assessment) => {
    const subjectMarks = examMarksByAssessment.get(assessment.id) ?? [];
    const rosterCount = examRosterCounts.get(assessment.id) ?? 0;
    if (rosterCount === 0 && subjectMarks.length === 0) return true;
    return rosterCount > 0 && subjectMarks.length >= rosterCount
      && assessment.max_score_configured
      && !!assessment.grading_scale_id
      && subjectMarks.every((mark) => mark.workflow_status === 'approved' || mark.workflow_status === 'published');
  }).length;
  const missingCount = studentRows.filter((student) => {
    const mark = markByStudent.get(student.id);
    return !mark || mark.workflow_status === 'voided';
  }).length;
  const editableStatuses = new Set(canManageAssessments ? ['draft', 'returned', 'voided'] : ['draft', 'returned']);
  const actionStatuses = new Set(selectedMarks.map((mark) => mark.workflow_status));
  const ownDraftStatuses = new Set(selectedMarks
    .filter((mark) => mark.recorded_by === user.id && (mark.workflow_status === 'draft' || mark.workflow_status === 'returned'))
    .map((mark) => mark.workflow_status));

  if (selectedAssessment) {
    const assessmentYearId = termRows.find((term) => term.id === selectedAssessment.term_id)?.academic_year_id;
    const applicableGradingScales = gradingScales.filter((scale) =>
      scale.academic_year_id === assessmentYearId && scale.grade_level === gradeLevel);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">{gradeLevel} · {classById.get(selectedAssessment.class_id)?.name ?? 'Class'}</p><h1 className="mt-1 text-2xl font-extrabold text-slate-900">{selectedAssessment.name}</h1><p className="mt-1 text-sm text-slate-600">{subjectById.get(selectedAssessment.subject_id) ?? 'Subject'} · {selectedAssessment.examination_kind.replaceAll('_', ' ')} · {termById.get(selectedAssessment.term_id) ?? 'Term'} · {selectedAssessment.max_score_configured ? `Maximum ${selectedAssessment.max_score}` : 'Maximum score not set'} · {selectedAssessment.workflow_status}</p><p className="mt-1 text-xs text-slate-500">Exam period: {selectedAssessment.starts_on ?? 'Not set'} – {selectedAssessment.ends_on ?? 'Not set'} · Grading: {gradingScaleNames.get(selectedAssessment.grading_scale_id ?? '') ?? 'Scale version unavailable'}</p></div>
          <Link href={`${portalBase}/assessments?grade=${encodeURIComponent(gradeLevel)}`} className="text-sm font-bold text-navy underline">Back to exams</Link>
        </div>
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">Learners: <strong>{studentRows.length}</strong> · Marks entered: <strong>{selectedMarks.length}</strong> · Missing marks: <strong>{missingCount}</strong></section>
        {exam && <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-bold text-blue-950">Exam · {exam.name}</h2><p className="mt-1 text-xs text-blue-900">{examEntryReadySubjectCount}/{examAssessmentRows.length} subject sheets ready for marks · {examReadySubjectCount}/{examAssessmentRows.length} fully marked and approved · Status: {exam.workflow_status}</p></div>
            <div className="flex flex-wrap items-center gap-3">
              {canManageAssessments && exam.workflow_status === 'published' && <Link
                href={`#academic-merit-list-${exam.id}`}
                className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white hover:bg-navy/90"
              >
                View Merit List
              </Link>}
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold capitalize text-blue-900">{exam.workflow_status}</span>
            </div>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {examAssessmentRows.map((assessment) => {
              const markRows = examMarks.filter((mark) => mark.assessment_id === assessment.id);
              const approvedCount = markRows.filter((mark) => mark.workflow_status === 'approved' || mark.workflow_status === 'published').length;
              const rosterCount = examRosterCounts.get(assessment.id) ?? 0;
              return <li key={assessment.id} className="flex items-center justify-between gap-2 rounded-lg bg-white p-3 text-xs">
                <span><strong>{subjectById.get(assessment.subject_id) ?? 'Subject'}</strong><span className="block text-slate-500">{rosterCount === 0 && !markRows.length ? 'No enrolled learners; no marks required' : `${approvedCount}/${rosterCount} enrolled learners approved or published`}</span></span>
                <Link href={`${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${assessment.id}`} className="font-bold text-navy underline">
                  {rosterCount === 0 && !markRows.length ? 'Review marksheet' : assessment.max_score_configured ? 'Enter marks' : canSetAssessmentMaximum ? 'Set maximum' : 'View · maximum pending'}
                </Link>
              </li>;
            })}
          </ul>
          {canManageAssessments && <ExamTransitionForm
            examId={exam.id}
            isPublished={exam.workflow_status === 'published'}
            publicationBlockers={publicationBlockers}
            incompleteResultCount={incompleteResultCount}
          />}
          {exam.workflow_status === 'published' && <AcademicExamSummary examId={exam.id} />}
        </section>}
        {selectedMarks.some((mark) => mark.workflow_status === 'voided') && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Voided marks are excluded from published results and counted as missing. Re-entry is available to academic administrators only after this assessment is reopened.</p>}
        {!studentRows.length && !selectedMarks.length && <section role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 className="font-bold">{exam?.workflow_status === 'published' ? 'Marks entry is locked for this subject' : 'No learners are enrolled in this subject'}</h2>
          <p className="mt-1">{exam?.workflow_status === 'published'
            ? 'This exam is published and this subject sheet has no enrolled learners. An academic administrator must add the correct learners to this subject and use “Unpublish results” above to reopen marks entry.'
            : 'An academic administrator must record the learners’ current subject selections before marks can be entered. A subject maximum may also need to be configured. Do not add learners to subjects they do not take.'}</p>
          {canManageAssessments && <Link href={`${portalBase}/students?grade=${encodeURIComponent(gradeLevel)}`} className="mt-2 inline-block font-bold underline">Review student subject enrolments</Link>}
        </section>}
        {canManageAssessments && (studentRows.length > 0 || selectedMarks.length > 0) && !selectedAssessment.grading_scale_id && <form action={assignAssessmentGradingScale} className="flex flex-wrap items-end gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <input type="hidden" name="assessment_id" value={selectedAssessment.id} />
          <p className="basis-full text-xs leading-5 text-amber-900">The active grading scale applies only to this grade and academic year.</p>
          <label className="grid gap-1 text-xs font-semibold text-amber-950">Assign an active grading scale<select name="grading_scale_id" required className="rounded-md border border-amber-300 bg-white px-3 py-2 text-sm"><option value="">Select scale</option>{applicableGradingScales.map((scale) => <option key={scale.id} value={scale.id}>{scale.name} v{scale.version}</option>)}</select></label>
          <button disabled={!applicableGradingScales.length} className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Assign scale</button>
          {!applicableGradingScales.length && <Link href={`${portalBase}/grading`} className="text-sm font-bold text-amber-950 underline">Configure the grade and academic-year scale</Link>}
        </form>}
        {canSetAssessmentMaximum && (studentRows.length > 0 || selectedMarks.length > 0) && !selectedAssessment.max_score_configured && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="font-bold text-amber-950">Set this subject’s maximum score</h2>
          <p className="mt-1 text-sm text-amber-900">{role === 'teacher'
            ? 'The maximum is stored separately for this subject. You can set it because you are assigned to teach this class and subject; marks entry unlocks after it is saved.'
            : 'The maximum is stored separately for each subject. Marks entry remains locked until an authorized academic administrator sets it.'}</p>
          <form action={setAssessmentMaximumScore} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="assessment_id" value={selectedAssessment.id} />
            <label className="grid gap-1 text-sm font-semibold text-amber-950">Maximum score<input name="max_score" type="number" min="0.01" max="10000" step="0.01" required className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal" /></label>
            <button type="submit" className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-bold text-white">Save subject maximum</button>
          </form>
        </section>}
        {isTeachingRole && role !== 'teacher' && (studentRows.length > 0 || selectedMarks.length > 0) && !selectedAssessment.max_score_configured && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Marks entry is locked until an academic administrator configures the maximum score for this subject.</p>}
        {(canManageAssessments || (isTeachingRole && selectedAssessment.max_score_configured)) && selectedAssessment.max_score_configured && (
          <SaveMarksForm assessmentId={selectedAssessment.id} canSave={selectedAssessment.workflow_status === 'open'}>
            <input type="hidden" name="assessment_id" value={selectedAssessment.id} />
            <MarksEntryTools
              assessmentId={selectedAssessment.id}
              maximum={selectedAssessment.max_score}
              subjectName={subjectById.get(selectedAssessment.subject_id) ?? 'Subject'}
              examinationName={selectedAssessment.name}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <thead><tr className="bg-slate-50 text-xs uppercase text-slate-600"><th className="p-3">Admission no.</th><th className="p-3">KNEC no.</th><th className="p-3">Learner</th><th className="p-3">Score / {selectedAssessment.max_score}</th><th className="p-3">CBE grade</th><th className="p-3">Descriptor</th><th className="p-3">Teacher remarks</th><th className="p-3">Status</th></tr></thead>
                <tbody>
                  {studentRows.map((student) => {
                    const mark = markByStudent.get(student.id);
                    const canEdit = selectedAssessment.workflow_status === 'open'
                      && (!mark || (editableStatuses.has(mark.workflow_status)
                        && (canManageAssessments || mark.recorded_by === user.id)));
                    return <tr key={student.id} className="border-t border-slate-100 align-top">
                      <td className="p-3 font-medium">{student.admission_number}</td>
                      <td className="p-3 text-slate-500">{student.knec_assessment_number || '—'}</td>
                      <td className="p-3">{student.first_name} {student.last_name}</td>
                      <td className="p-3"><input aria-label={`Score for ${student.first_name} ${student.last_name}`} data-student-id={student.id} data-student-field="score" data-admission-number={student.admission_number} data-student-name={`${student.first_name} ${student.last_name}`} className="w-24 rounded-md border border-slate-300 px-2 py-1.5 disabled:bg-slate-100" type="number" step="0.01" min="0" max={selectedAssessment.max_score} name={`score_${student.id}`} defaultValue={mark?.score ?? ''} disabled={!canEdit} /></td>
                      <td className="p-3">{mark?.grade_label ? <span className="font-bold text-navy">{mark.grade_label}</span> : mark?.score === undefined ? '—' : 'Calculated at publication'}{mark?.grade_points !== null && mark?.grade_points !== undefined && <span className="block text-xs text-slate-500">{mark.grade_points} points</span>}</td>
                      <td className="p-3 text-slate-600">{mark?.grade_remark ?? '—'}</td>
                      <td className="p-3"><input aria-label={`Remarks for ${student.first_name} ${student.last_name}`} data-student-id={student.id} data-student-field="remarks" className="w-48 rounded-md border border-slate-300 px-2 py-1.5 disabled:bg-slate-100" name={`remarks_${student.id}`} defaultValue={mark?.teacher_remarks ?? ''} disabled={!canEdit} /></td>
                      <td className="p-3 text-xs capitalize text-slate-600">{mark?.workflow_status ?? 'Missing'}</td>
                    </tr>;
                  })}
                  {!studentRows.length && <tr><td colSpan={8} className="p-6 text-center text-slate-500">No learners are currently enrolled in this subject for the selected class and academic year.</td></tr>}
                </tbody>
              </table>
            </div>
          </SaveMarksForm>
        )}
        {selectedMarks.some((mark) => mark.workflow_status === 'published') && <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="font-bold text-slate-900">Published result corrections</h2>
          <p className="mt-1 text-xs text-slate-500">Published marks are locked. Corrections and void requests require a reason and academic approval.</p>
          <ul className="mt-3 divide-y divide-slate-100">{selectedMarks.filter((mark) => mark.workflow_status === 'published').map((mark) => {
            const student = studentRows.find((studentRow) => studentRow.id === mark.student_id);
            return <li key={mark.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="text-sm font-semibold">{student ? `${student.first_name} ${student.last_name}` : 'Learner'} · current score {mark.score}</span>
              <div className="flex flex-wrap gap-2">
                <form action={requestMarkAmendment} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="mark_id" value={mark.id} />
                  <input name="proposed_score" type="number" min="0" max={selectedAssessment.max_score} step="0.01" required aria-label="Proposed corrected score" placeholder="New score" className="w-28 rounded border border-slate-300 px-2 py-1.5 text-xs" />
                  <input name="reason" required minLength={5} maxLength={2000} aria-label="Correction reason" placeholder="Correction reason" className="w-44 rounded border border-slate-300 px-2 py-1.5 text-xs" />
                  <button className="rounded bg-navy px-3 py-1.5 text-xs font-bold text-white">Request amendment</button>
                </form>
                <form action={requestMarkVoid} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="mark_id" value={mark.id} />
                  <input name="reason" required minLength={5} maxLength={2000} aria-label="Reason for voiding this published mark" placeholder="Void reason" className="w-40 rounded border border-rose-300 px-2 py-1.5 text-xs" />
                  <button className="rounded border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-800">Request void</button>
                </form>
              </div>
            </li>;
          })}</ul>
        </section>}
        {canManageAssessments && selectedAssessment.workflow_status !== 'published' && selectedMarks.some((mark) => mark.workflow_status === 'draft' || mark.workflow_status === 'returned') && <section className="rounded-2xl border border-rose-200 bg-white p-4">
          <h2 className="font-bold text-slate-900">Remove incorrect unpublished marks</h2>
          <p className="mt-1 text-xs text-slate-600">Removal requires confirmation and a reason. The mark and student remain in all other academic records. Published marks must use the amendment workflow above.</p>
          <ul className="mt-3 divide-y divide-slate-100">{selectedMarks.filter((mark) => mark.workflow_status === 'draft' || mark.workflow_status === 'returned').map((mark) => {
            const student = studentRows.find((studentRow) => studentRow.id === mark.student_id);
            const studentName = student ? `${student.first_name} ${student.last_name}` : 'Learner';
            return <li key={mark.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="text-sm font-semibold">{studentName} · {student?.admission_number ?? 'Admission number unavailable'} · score {mark.score} · {mark.workflow_status}</span>
              <RemoveUnpublishedMarkForm markId={mark.id} studentName={studentName} score={mark.score} />
            </li>;
          })}</ul>
        </section>}
        {isTeachingRole && <form action={transitionAssessmentMarks} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <input type="hidden" name="assessment_id" value={selectedAssessment.id} />
          <input type="hidden" name="target_status" value="submitted" />
          <p className="mr-auto text-sm text-slate-600">Submit your saved drafts for academic moderation. Missing marks: {missingCount}.</p>
          <button type="submit" disabled={!selectedMarks.some((mark) => mark.recorded_by === user.id && editableStatuses.has(mark.workflow_status))} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Submit marks for moderation</button>
        </form>}
        {canManageAssessments && <>
          <ReviewActions assessmentId={selectedAssessment.id} examId={selectedAssessment.exam_id} statuses={actionStatuses} ownDraftStatuses={ownDraftStatuses} missingCount={missingCount} />
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-bold text-slate-900">Publication history</h2>
            {!publicationHistoryResult.data.length
              ? <p className="mt-2 text-sm text-slate-500">No publish/unpublish events recorded.</p>
              : <ol className="mt-3 divide-y divide-slate-100">{publicationHistoryResult.data.map((event) => <li key={event.id} className="py-3 text-sm">
                <p className="font-semibold capitalize text-slate-800">{event.action} · {new Date(event.created_at).toLocaleString('en-KE')}</p>
                <p className="mt-1 text-slate-600">{event.published_marks} published marks · {event.incomplete_students} incomplete of {event.total_students} learners</p>
                {event.reason && <p className="mt-1 text-slate-600">Reason: {event.reason}</p>}
              </li>)}</ol>}
          </section>
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Exams and marks</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">{gradeLevel} exam centre</h1><p className="mt-2 text-sm text-slate-600">Create one examination for the whole grade. Active subjects and each learner&apos;s current subject enrolments are included across configured streams.</p><nav aria-label="Grade examination sections" className="mt-3 flex flex-wrap gap-2">{['Grade 10', 'Grade 11', 'Grade 12'].map((grade) => <Link key={grade} href={`${portalBase}/assessments?grade=${encodeURIComponent(grade)}`} aria-current={grade === gradeLevel ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${grade === gradeLevel ? 'bg-navy text-white' : 'border border-slate-300 text-navy'}`}>{grade} examinations</Link>)}</nav></div>{showCreationForm && <Link href={`${role === 'system_super_admin' ? '/system-admin' : '/academics-admin'}/grading`} className="text-sm font-bold text-navy underline">Configure grading scales</Link>}</header>
      {schemaPending && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">The app cannot yet read class activation status. The production database has this field; refresh the page after the Supabase API schema cache is refreshed. Existing {gradeLevel} classes are shown as active until the request succeeds.</p>}
      {!subjectRows.length && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">No active subjects are configured for {gradeLevel} in the selected year. Configure active grade subject offerings before creating an examination.</p>}
      {!visibleAssessments.length && <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">{assessments.length ? 'No exam subject marksheets match these filters. Adjust the year, term, class or subject filters.' : 'No exams exist for this grade yet. Create a grade examination below to generate class and subject marksheets for configured streams.'}</p>}
      {showCreationForm && <CreateAcademicExamForm
        years={yearRows}
        terms={termRows}
        initialGrade={gradeLevel}
      />}
      {!termGroups.length ? <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">No exams match the selected academic filters.</p> : (
        <div className="space-y-5">
          {termGroups.map(([termId, termExamGroups]) => {
            const term = termDetailsById.get(termId);
            const sortedTermExamGroups = [...termExamGroups].sort((firstGroup, secondGroup) => {
              const firstExam = firstGroup.subjectAssessments[0];
              const secondExam = secondGroup.subjectAssessments[0];
              const firstDate = firstExam.exam_id
                ? examStatusById.get(firstExam.exam_id)?.created_at ?? firstExam.assessed_on
                : firstExam.assessed_on;
              const secondDate = secondExam.exam_id
                ? examStatusById.get(secondExam.exam_id)?.created_at ?? secondExam.assessed_on
                : secondExam.assessed_on;
              return secondDate.localeCompare(firstDate);
            });
            return <section key={termId} className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
              <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 bg-slate-100 p-4">
                <h2 className="text-lg font-extrabold text-slate-900">{term?.name ?? 'Term'} examinations</h2>
                <p className="text-sm font-semibold text-slate-600">{yearNames.get(term?.academic_year_id ?? '') ?? 'Academic year'}</p>
              </header>
              <div className="divide-y divide-slate-300">
                {sortedTermExamGroups.map(({ id, subjectAssessments }) => {
                  const exam = subjectAssessments[0];
                  const expectedMarks = subjectAssessments.reduce((count, assessment) =>
                    count + (rosterProgressCounts.get(assessment.id) ?? 0), 0);
                  const enteredMarks = subjectAssessments.reduce((count, assessment) =>
                    count + (markProgressByAssessment.get(assessment.id)?.entered ?? 0), 0);
                  const entryReadyCount = subjectAssessments.filter((assessment) =>
                    assessment.max_score_configured || (rosterProgressCounts.get(assessment.id) ?? 0) === 0).length;
                  const publicationStatus = exam.exam_id
                    ? examStatusById.get(exam.exam_id)?.workflow_status ?? 'unavailable'
                    : subjectAssessments.every((assessment) => assessment.workflow_status === 'published') ? 'published' : 'open';
                  const meritListAssessment = subjectAssessments[0];
                  const examHref = exam.exam_id
                    ? `${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&year=${encodeURIComponent(term?.academic_year_id ?? '')}&exam_id=${exam.exam_id}`
                    : `${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${meritListAssessment.id}`;
                  return <div key={id} className="p-4">
                    <header className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-slate-900">
                          <Link href={examHref} className="hover:underline">{exam.name}</Link>
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">{new Set(subjectAssessments.map((assessment) => assessment.class_id)).size} streams · {new Set(subjectAssessments.map((assessment) => assessment.subject_id)).size} subjects · {exam.examination_kind.replaceAll('_', ' ')}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-600">Entry-ready subjects: {entryReadyCount}/{subjectAssessments.length} · Marks entered: {enteredMarks}/{expectedMarks} · Publication: <span className="capitalize">{publicationStatus.replaceAll('_', ' ')}</span></p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
                        <Link
                          href={examHref}
                          className="whitespace-nowrap rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          Open exams
                        </Link>
                        {canManageAssessments && exam.exam_id && publicationStatus === 'published' && <Link
                          href={`${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${meritListAssessment.id}#academic-merit-list-${exam.exam_id}`}
                          className="whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                        >
                          View Merit List
                        </Link>}
                        {canManageAssessments && exam.exam_id && <DeleteAcademicExamForm examId={exam.exam_id} examName={exam.name} />}
                      </div>
                    </header>
                  </div>;
                })}
              </div>
            </section>;
          })}
        </div>
      )}
    </div>
  );
}

function ReviewActions({ assessmentId, examId, statuses, ownDraftStatuses, missingCount }: { assessmentId: string; examId: string | null; statuses: Set<string>; ownDraftStatuses: Set<string>; missingCount: number }) {
  const nextStatus: Record<string, string> = {};
  if (examId && (ownDraftStatuses.has('draft') || ownDraftStatuses.has('returned'))) nextStatus.submitted = 'Submit my drafts for moderation';
  if (statuses.has('submitted')) nextStatus.under_review = 'Move under review';
  if (statuses.has('under_review')) {
    nextStatus.approved = 'Approve marks';
    nextStatus.returned = 'Return for correction';
  }
  if (!examId && statuses.has('approved')) nextStatus.published = 'Publish results';
  if (!examId && statuses.has('published')) nextStatus.unpublished = 'Unpublish results';
  if (!Object.keys(nextStatus).length) return <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{examId ? 'This exam publishes all selected subject results together from the exam controls above.' : 'No mark records are ready for a review action.'}</p>;
  return <section className="flex flex-wrap items-start gap-3 rounded-xl border border-slate-200 bg-white p-4"><span className="mr-auto pt-2 text-sm font-semibold text-slate-700">Result workflow · {missingCount} learners without mark records</span>{Object.entries(nextStatus).map(([targetStatus, label]) => <form key={targetStatus} action={transitionAssessmentMarks} className="grid min-w-56 gap-2">
    <input type="hidden" name="assessment_id" value={assessmentId} />
    <input type="hidden" name="target_status" value={targetStatus} />
    {(targetStatus === 'published' || targetStatus === 'unpublished') && <label className="grid gap-1 text-xs font-semibold text-slate-700">
      {targetStatus === 'published' ? 'Publication note (required for incomplete override)' : 'Reason for unpublishing (required)'}
      <textarea name="transition_reason" rows={2} minLength={targetStatus === 'unpublished' ? 10 : undefined} required={targetStatus === 'unpublished'} maxLength={2000} className="rounded-md border border-slate-300 px-2 py-1.5 font-normal" />
    </label>}
    {targetStatus === 'published' && <label className="flex items-start gap-2 text-xs text-amber-900"><input type="checkbox" name="allow_incomplete" className="mt-0.5" />Allow publishing incomplete or unapproved marks with the note above</label>}
    <button type="submit" className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">{label}</button>
  </form>)}</section>;
}
