import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];
type TeachingRole = 'teacher' | 'principal_admin' | 'deputy_principal';

export default async function TeacherAcademicDashboard({
  gradeLevel,
  role = 'teacher',
}: {
  gradeLevel: string;
  role?: TeachingRole;
}) {
  const { profile, supabase } = await requireSchoolRole([role]);
  const grade = grades.includes(gradeLevel) ? gradeLevel : 'Grade 10';
  const [allocationResult, yearResult, subjectResult, materialsResult, assignmentResult] = await Promise.all([
    supabase.from('grade_teacher_allocations')
      .select('academic_year_id,grade_level,subject_id,class_id,starts_on')
      .eq('teacher_profile_id', profile.id).eq('status', 'active').order('starts_on', { ascending: false }),
    supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
    supabase.from('subjects').select('id,name,code'),
    supabase.from('learning_materials').select('id', { count: 'exact', head: true }).eq('created_by', profile.id),
    supabase.from('assignment_records')
      .select('id,title,academic_year_id,grade_level,subject_id,due_at,published_at')
      .order('due_at', { ascending: true }).limit(300),
  ]);
  if (allocationResult.error) throw new Error(`Could not load teacher responsibilities: ${allocationResult.error.message}`);
  if (yearResult.error) throw new Error(`Could not load academic years: ${yearResult.error.message}`);
  if (subjectResult.error) throw new Error(`Could not load allocated subjects: ${subjectResult.error.message}`);
  if (materialsResult.error) throw new Error(`Could not count uploaded resources: ${materialsResult.error.message}`);
  if (assignmentResult.error) throw new Error(`Could not load assigned work: ${assignmentResult.error.message}`);

  const allocations = allocationResult.data ?? [];
  const selectedAllocations = allocations.filter((allocation) => allocation.grade_level === grade);
  const years = new Map((yearResult.data ?? []).map((year) => [year.id, year]));
  const subjects = new Map((subjectResult.data ?? []).map((subject) => [subject.id, subject]));
  const assignments = (assignmentResult.data ?? []).filter((assignment) =>
    allocations.some((allocation) =>
      allocation.academic_year_id === assignment.academic_year_id
      && allocation.grade_level === assignment.grade_level
      && allocation.subject_id === assignment.subject_id
    ));
  const upcoming = assignments.filter((assignment) =>
    assignment.published_at
    && assignment.due_at
    && assignment.due_at >= new Date().toISOString()
  ).slice(0, 6);
  const assignmentIds = assignments.map((assignment) => assignment.id);
  const submissionsResult = assignmentIds.length
    ? await supabase.from('assignment_submissions').select('assignment_id,status,is_late').in('assignment_id', assignmentIds)
    : { data: [], error: null };
  if (submissionsResult.error) throw new Error(`Could not load assignment marking queue: ${submissionsResult.error.message}`);
  const submissions = submissionsResult.data ?? [];
  const pendingMarking = submissions.filter((submission) => submission.status === 'submitted').length;
  const lateSubmissions = submissions.filter((submission) => submission.is_late).length;
  const subjectIds = Array.from(new Set(allocations.map((allocation) => allocation.subject_id)));
  const assignmentSubjectIds = Array.from(new Set(selectedAllocations.map((allocation) => allocation.subject_id)));
  const selectedSubjectNames = assignmentSubjectIds.map((id) => subjects.get(id)?.name ?? 'Subject');
  const currentYear = (yearResult.data ?? []).find((year) => year.is_current);
  const classIds = Array.from(new Set(selectedAllocations.map((allocation) => allocation.class_id).filter((id): id is string => !!id)));
  const classResult = classIds.length
    ? await supabase.from('classes').select('id,name,stream').in('id', classIds)
    : { data: [], error: null };
  if (classResult.error) throw new Error(`Could not load assigned class streams: ${classResult.error.message}`);
  const classNames = new Map((classResult.data ?? []).map((classRow) => [
    classRow.id,
    `${classRow.name}${classRow.stream ? ` · ${classRow.stream}` : ''}`,
  ]));
  const portalBase = role === 'principal_admin' ? '/admin' : role === 'deputy_principal' ? '/deputy-principal' : '/teacher';

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Teaching workspace</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">My teaching responsibilities</h1>
        <p className="mt-2 text-sm text-slate-600">Your grade and subject access is derived from active teaching allocations. Current academic year: {currentYear?.name ?? 'not configured'}.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-5">
        {[
          ['Assigned grades', new Set(allocations.map((allocation) => allocation.grade_level)).size],
          ['Assigned subjects', subjectIds.length],
          ['My assignments', assignments.length],
          ['Awaiting marking', pendingMarking],
          ['Late submissions', lateSubmissions],
        ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{String(label)}</p><p className="mt-2 text-2xl font-extrabold text-slate-900">{String(value)}</p></article>)}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">My assigned grades and subjects</h2><p className="mt-1 text-sm text-slate-500">Select a grade to review its responsibilities.</p></div><div className="flex gap-2">{grades.map((gradeOption) => <Link key={gradeOption} href={`/teacher?grade=${encodeURIComponent(gradeOption)}`} aria-current={gradeOption === grade ? 'page' : undefined} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${gradeOption === grade ? 'border-navy bg-navy text-white' : 'border-slate-200 text-slate-600'}`}>{gradeOption}</Link>)}</div></div>
        {!selectedAllocations.length ? <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">No active allocations are recorded for {grade}.</p> : (
          <ul className="mt-4 divide-y divide-slate-100">{selectedAllocations.map((allocation) => <li key={`${allocation.academic_year_id}-${allocation.grade_level}-${allocation.class_id ?? 'all'}-${allocation.subject_id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span className="font-semibold">{allocation.grade_level} · {allocation.class_id ? classNames.get(allocation.class_id) ?? 'Class' : 'Grade-wide'} · {subjects.get(allocation.subject_id)?.name ?? 'Subject'}</span><span className="flex flex-wrap items-center gap-3 text-slate-500">{years.get(allocation.academic_year_id)?.name ?? 'Academic year'} · allocated {allocation.starts_on}<Link href={`${portalBase}/assessments?grade=${encodeURIComponent(allocation.grade_level)}&year=${encodeURIComponent(allocation.academic_year_id)}&subject=${encodeURIComponent(allocation.subject_id)}${allocation.class_id ? `&class_id=${encodeURIComponent(allocation.class_id)}` : ''}`} className="font-bold text-navy underline">Open exam marksheets</Link></span></li>)}</ul>
        )}
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="font-bold">Upcoming assignments</h2><Link href="/teacher/assignments" className="text-xs font-bold text-navy underline">Manage assignments</Link></div>
          {!upcoming.length ? <p className="mt-3 text-sm text-slate-500">No published assignments with upcoming deadlines.</p> : <ul className="mt-3 divide-y divide-slate-100">{upcoming.map((assignment) => <li key={assignment.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span><strong>{assignment.title}</strong><span className="text-slate-500"> · {assignment.grade_level} · {subjects.get(assignment.subject_id)?.name ?? 'Subject'}</span><span className="block text-xs text-slate-500">Due {assignment.due_at ? new Date(assignment.due_at).toLocaleString('en-KE') : 'No deadline'}</span></span><Link href="/teacher/assignments" className="text-xs font-bold text-navy underline">View</Link></li>)}</ul>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3"><h2 className="font-bold">Learning resources</h2><Link href="/teacher/materials" className="text-xs font-bold text-navy underline">Manage resources</Link></div>
          <p className="mt-2 text-sm text-slate-600">{materialsResult.count ?? 0} resources uploaded by your account.</p>
          <p className="mt-2 text-sm text-slate-600">Current grade responsibilities: {selectedSubjectNames.length ? selectedSubjectNames.join(', ') : 'None assigned'}.</p>
        </section>
      </div>
    </div>
  );
}
