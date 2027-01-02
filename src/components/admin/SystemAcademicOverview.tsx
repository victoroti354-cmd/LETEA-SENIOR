import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { fetchAllPages, sumExactCountsForBatches } from '@/lib/supabase/pagination';

const gradeLevels = ['Grade 10', 'Grade 11', 'Grade 12'];
type AcademicAdminRole = 'academics_admin' | 'system_super_admin';

export default async function SystemAcademicOverview({ gradeLevel, role = 'system_super_admin' }: { gradeLevel: string; role?: AcademicAdminRole }) {
  const { supabase } = await requireSchoolRole([role]);
  const grade = gradeLevels.includes(gradeLevel) ? gradeLevel : 'Grade 10';
  const [classesResult, yearsResult] = await Promise.all([
    supabase.from('classes').select('id,name,stream,grade_level').eq('grade_level', grade).order('name'),
    supabase.from('academic_years').select('id,name,is_current').order('starts_on', { ascending: false }),
  ]);
  if (classesResult.error) throw new Error(`Could not load grade oversight data: ${classesResult.error.message}`);
  if (yearsResult.error) throw new Error(`Could not load academic years: ${yearsResult.error.message}`);
  const classes = classesResult.data ?? [];
  const classIds = classes.map((classRow) => classRow.id);
  const [studentsResult, assessmentsResult, resourcesResult, assignmentsResult, gradeAssessmentIds] = classIds.length
    ? await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }).in('class_id', classIds),
        supabase.from('assessments').select('id,name,class_id,workflow_status,assessed_on').in('class_id', classIds).order('assessed_on', { ascending: false }).limit(200),
        supabase.from('learning_materials').select('id', { count: 'exact', head: true }).in('class_id', classIds),
        supabase.from('assignment_records').select('id', { count: 'exact', head: true }).in('class_id', classIds),
        fetchAllPages(
          (from, to) => supabase.from('assessments').select('id').in('class_id', classIds)
            .order('assessed_on', { ascending: false }).order('id', { ascending: true }).range(from, to),
          { pageSize: 1000, errorMessage: `Could not load ${grade} assessment IDs` },
        ),
      ])
    : [
        { count: 0, error: null },
        { data: [], error: null },
        { count: 0, error: null },
        { count: 0, error: null },
        [] as Array<{ id: string }>,
      ];
  for (const [label, result] of [['students', studentsResult], ['assessments', assessmentsResult], ['learning resources', resourcesResult], ['assignments', assignmentsResult]] as const) {
    if (result.error) throw new Error(`Could not load ${grade} ${label}: ${result.error.message}`);
  }
  const assessments = assessmentsResult.data ?? [];
  const countMarkStatus = (statuses: string[], label: string) => sumExactCountsForBatches(
    gradeAssessmentIds.map((assessment) => assessment.id),
    (assessmentIds) => supabase.from('examination_marks')
      .select('id', { count: 'exact', head: true })
      .in('assessment_id', assessmentIds)
      .in('workflow_status', statuses),
    { batchSize: 100, concurrency: 4, errorMessage: `Could not count ${grade} ${label}` },
  );
  const [pendingApproval, publishedCount] = await Promise.all([
    countMarkStatus(['submitted', 'under_review'], 'marks pending approval'),
    countMarkStatus(['published'], 'published marks'),
  ]);
  const currentYear = (yearsResult.data ?? []).find((year) => year.is_current);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Shared academic records</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900">Academic management · {grade}</h1><p className="mt-2 text-sm text-slate-600">Super Admin and Academics Admin work from the same student, exam, marks and configuration records.</p></div><div className="flex flex-wrap gap-2"><Link href="/system-admin/students" className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">Student management</Link><Link href="/system-admin/assessments" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800">Exams</Link><Link href="/system-admin/marks" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800">Marks and results</Link></div></header>
      <nav aria-label="Grade oversight" className="flex flex-wrap gap-2">{gradeLevels.map((gradeOption) => <Link key={gradeOption} href={`/system-admin/academics?grade=${encodeURIComponent(gradeOption)}`} aria-current={grade === gradeOption ? 'page' : undefined} className={`rounded-lg px-4 py-2 text-sm font-bold ${grade === gradeOption ? 'bg-navy text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>{gradeOption}</Link>)}</nav>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {[
          ['Classes and streams', classes.length],
          ['Enrolled students', studentsResult.count ?? 0],
          ['Exam subject marksheets', gradeAssessmentIds.length],
          ['Marks pending approval', pendingApproval],
          ['Published marks', publishedCount],
          ['Learning resources', resourcesResult.count ?? 0],
          ['Assignments', assignmentsResult.count ?? 0],
          ['Current academic year', currentYear?.name ?? 'Not configured'],
        ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{String(label)}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{String(value)}</p></article>)}
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Recent exam marksheet monitoring</h2>
        {!assessments.length ? <p className="mt-3 text-sm text-slate-500">No assessments are configured for {grade}.</p> : <ul className="mt-3 divide-y divide-slate-100">{assessments.map((assessment) => <li key={assessment.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-semibold">{assessment.name} · {classes.find((classRow) => classRow.id === assessment.class_id)?.name ?? 'Class'}</span><span className="text-xs capitalize text-slate-500">{assessment.workflow_status}</span></li>)}</ul>}
      </section>
      <p className="text-xs leading-5 text-slate-500">Learner-level results remain protected by the same row-level policies; only published results are accessible to students and linked guardians.</p>
    </div>
  );
}
