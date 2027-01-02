import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { fetchAllPages, fetchRowsForBatches, sumExactCountsForBatches } from '@/lib/supabase/pagination';

const supportedGrades = ['Grade 10', 'Grade 11', 'Grade 12'];

export default async function AcademicDashboard({
  gradeLevel,
  role = 'academics_admin',
}: {
  gradeLevel: string;
  role?: 'academics_admin' | 'system_super_admin';
}) {
  const { supabase } = await requireSchoolRole([role]);
  const grade = supportedGrades.includes(gradeLevel) ? gradeLevel : 'Grade 10';
  const { data: classes, error: classesError } = await supabase
    .from('classes')
    .select('id,name,stream,grade_level')
    .eq('grade_level', grade)
    .order('name');

  if (
    classesError
    && (classesError.code === '42703' || /classes\.grade_level.*does not exist/i.test(classesError.message))
  ) {
    return (
      <section role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-6">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Academic database update required</p>
        <h1 className="mt-2 text-xl font-extrabold text-amber-950">Grade management is not available yet</h1>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          The connected database does not have the class grade field required by this page. Apply the pending Supabase academic migration
          {' '}<code className="font-semibold">20261222000000_academic_assessment_learning_workflows.sql</code>{' '}
          and refresh this page. No student or class records have been changed.
        </p>
      </section>
    );
  }

  if (classesError) throw new Error(`Could not load ${grade} classes: ${classesError.message}`);
  const classRows = classes ?? [];
  const classIds = classRows.map((classRow) => classRow.id);

  const [studentsResult, assessmentsResult, gradeAssessmentIds] = classIds.length
    ? await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }).in('class_id', classIds),
        supabase.from('assessments').select('id,class_id,name,subject_id,max_score,workflow_status,assessed_on').in('class_id', classIds).order('assessed_on', { ascending: false }).limit(200),
        fetchAllPages(
          (from, to) => supabase.from('assessments').select('id').in('class_id', classIds)
            .order('assessed_on', { ascending: false }).order('id', { ascending: true }).range(from, to),
          { pageSize: 1000, errorMessage: `Could not load ${grade} assessment IDs` },
        ),
      ])
    : [
        { count: 0, error: null },
        { data: [], error: null },
        [] as Array<{ id: string }>,
      ];

  for (const [label, result] of [
    ['students', studentsResult],
    ['assessments', assessmentsResult],
  ] as const) {
    if (result.error) throw new Error(`Could not load ${grade} ${label}: ${result.error.message}`);
  }

  const assessmentRows = assessmentsResult.data ?? [];
  const pendingMarks = await sumExactCountsForBatches(
    gradeAssessmentIds.map((assessment) => assessment.id),
    (assessmentIds) => supabase.from('examination_marks')
      .select('id', { count: 'exact', head: true })
      .in('assessment_id', assessmentIds)
      .in('workflow_status', ['submitted', 'under_review']),
    { batchSize: 100, concurrency: 4, errorMessage: `Could not count ${grade} marks pending review` },
  );
  const marks = assessmentRows.length
    ? await fetchRowsForBatches(
      assessmentRows.map((assessment) => assessment.id),
      (assessmentIds) => fetchAllPages(
        (from, to) => supabase.from('examination_marks')
          .select('assessment_id,score,workflow_status,grade_label,grade_points')
          .in('assessment_id', assessmentIds)
          .order('assessment_id', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
        { pageSize: 1000, errorMessage: `Could not load ${grade} assessment progress` },
      ),
      { batchSize: 100, concurrency: 4 },
    )
    : [];
  const publishedMarks = marks.filter((mark) => mark.workflow_status === 'published');
  const publishedAssessmentIds = new Set(publishedMarks.map((mark) => mark.assessment_id));
  const subjectIds = Array.from(new Set(assessmentRows.map((assessment) => assessment.subject_id)));
  const subjectsResult = subjectIds.length
    ? await supabase.from('subjects').select('id,name').in('id', subjectIds)
    : { data: [], error: null };
  if (subjectsResult.error) throw new Error(`Could not load subject performance: ${subjectsResult.error.message}`);
  const subjects = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject.name]));

  const subjectTotals = new Map<string, { count: number }>();
  const cbeDistribution = new Map<string, number>();
  const marksByAssessment = new Map<string, typeof publishedMarks>();
  for (const mark of publishedMarks) {
    const current = marksByAssessment.get(mark.assessment_id) ?? [];
    current.push(mark);
    marksByAssessment.set(mark.assessment_id, current);
    cbeDistribution.set(mark.grade_label ?? 'Ungraded', (cbeDistribution.get(mark.grade_label ?? 'Ungraded') ?? 0) + 1);
  }
  for (const assessment of assessmentRows) {
    const resultRows = marksByAssessment.get(assessment.id) ?? [];
    const aggregate = subjectTotals.get(assessment.subject_id) ?? { count: 0 };
    aggregate.count += resultRows.length;
    subjectTotals.set(assessment.subject_id, aggregate);
  }

  const recentAssessments = assessmentRows.slice(0, 6);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Academic management</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">{grade} overview</h1>
        <p className="mt-2 text-sm text-slate-600">Live class, assessment and published-mark information. Missing marks remain missing; they are not counted as zero.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {[
          ['Classes and streams', classRows.length],
          ['Enrolled students', studentsResult.count ?? 0],
          ['Assessments', gradeAssessmentIds.length],
          ['Marks pending review', pendingMarks],
        ].map(([label, value]) => (
          <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{String(label)}</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{String(value)}</p>
          </article>
        ))}
      </section>

      {!classRows.length && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-950">No {grade} classes are configured yet</h2>
          <p className="mt-2 text-sm text-amber-900">Set the grade level on existing classes to use grade-based academic filters. Existing student and class records have not been changed automatically.</p>
          <Link href="/academics-admin/classes" className="mt-3 inline-block text-sm font-bold text-navy underline">Review classes</Link>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">Class distribution</h2>
            <Link href="/academics-admin/grades" className="text-xs font-bold text-navy underline">Manage grades</Link>
          </div>
          {classRows.length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {classRows.map((classRow) => <li key={classRow.id} className="flex items-center justify-between py-3 text-sm"><span className="font-semibold text-slate-800">{classRow.name}{classRow.stream ? ` · ${classRow.stream}` : ''}</span><span className="text-xs text-slate-500">{grade}</span></li>)}
            </ul>
          ) : <p className="mt-3 text-sm text-slate-500">No configured class records for this grade.</p>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Subject performance</h2>
          {Array.from(subjectTotals.entries()).filter(([, value]) => value.count > 0).length ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {Array.from(subjectTotals.entries()).filter(([, value]) => value.count > 0).map(([subjectId, value]) => (
                <li key={subjectId} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="font-semibold text-slate-800">{subjects.get(subjectId) ?? 'Subject'}</span>
                  <span className="text-slate-600">{value.count} published marks</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-slate-500">No published assessment marks are available for this grade.</p>}
          {cbeDistribution.size > 0 && <ul className="mt-4 divide-y divide-slate-100">{Array.from(cbeDistribution.entries()).map(([label, count]) => <li key={label} className="flex justify-between py-2 text-sm"><span className="font-semibold">{label}</span><span>{count} marks</span></li>)}</ul>}
          <p className="mt-3 text-xs leading-5 text-slate-500">Published marks use configured CBE bands; each subject is reported independently.</p>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900">Recent exam marksheets</h2><Link href="/academics-admin/assessments" className="text-xs font-bold text-navy underline">Exam centre</Link></div>
        {!recentAssessments.length ? <p className="mt-3 text-sm text-slate-500">No exam marksheets are configured for this grade.</p> : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recentAssessments.map((assessment) => {
              const className = classRows.find((classRow) => classRow.id === assessment.class_id)?.name ?? 'Class';
              const subjectName = subjects.get(assessment.subject_id) ?? 'Subject';
              const completion = publishedAssessmentIds.has(assessment.id) ? 'Published marks available' : assessment.workflow_status;
              return <li key={assessment.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span><strong>{assessment.name}</strong><span className="text-slate-500"> · {className} · {subjectName}</span></span><span className="text-xs capitalize text-slate-500">{completion}</span></li>;
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
