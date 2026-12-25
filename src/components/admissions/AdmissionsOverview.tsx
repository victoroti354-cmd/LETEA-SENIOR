import Link from 'next/link';
import type { SchoolRole } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';

const grades = ['Grade 10', 'Grade 11', 'Grade 12'];

export default async function AdmissionsOverview({ role = 'admissions_admin' }: { role?: Extract<SchoolRole, 'admissions_admin' | 'principal_admin' | 'system_super_admin' | 'admin'> }) {
  const { supabase } = await requireSchoolRole([role]);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [total, active, recentCount, boarders, dayScholars, classResult, yearsResult, recentResult, historyResult] = await Promise.all([
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('students').select('id', { count: 'exact', head: true }).gte('created_at', monthStart.toISOString()),
    supabase.from('students').select('id', { count: 'exact', head: true }).eq('boarding_status', 'boarder').eq('status', 'active'),
    supabase.from('students').select('id', { count: 'exact', head: true }).eq('boarding_status', 'day_scholar').eq('status', 'active'),
    supabase.from('classes').select('id,name,grade_level,stream,academic_year_id'),
    supabase.from('academic_years').select('id,name').order('name', { ascending: false }),
    supabase.from('students').select('id,admission_number,first_name,middle_name,last_name,class_id,created_at,status').order('created_at', { ascending: false }).limit(8),
    supabase.from('student_enrollment_history').select('academic_year_id,student_id,status').eq('status', 'current').limit(2000),
  ]);
  const error = total.error ?? active.error ?? recentCount.error ?? boarders.error ?? dayScholars.error ?? classResult.error ?? yearsResult.error ?? recentResult.error ?? historyResult.error;
  const classes = classResult.data ?? [];
  const gradeStats = await Promise.all(grades.map(async (grade) => {
    const ids = classes.filter((row) => row.grade_level === grade).map((row) => row.id);
    if (!ids.length) return { grade, count: 0 };
    const result = await supabase.from('students').select('id', { count: 'exact', head: true }).in('class_id', ids).eq('status', 'active');
    return { grade, count: result.count ?? null, error: result.error?.message };
  }));
  const yearCounts = new Map<string, number>();
  for (const row of historyResult.data ?? []) {
    if (row.status === 'current') yearCounts.set(row.academic_year_id, (yearCounts.get(row.academic_year_id) ?? 0) + 1);
  }
  const classNames = new Map(classes.map((row) => [row.id, `${row.grade_level ?? ''} ${row.name}${row.stream ? ` · ${row.stream}` : ''}`.trim()]));
  const maxGradeCount = Math.max(1, ...gradeStats.map((row) => row.count ?? 0));

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Admissions and enrolment</p><h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">Student registration dashboard</h1><p className="mt-2 text-sm text-slate-600">Live enrolment counts from student and placement records.</p></div>
      <Link href="/system-admin/students?new=1" className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">Register Student</Link>
    </header>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Admissions data could not be loaded: {error.message}</p>}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ['Total registered students', total.count],
        ['New this month', recentCount.count],
        ['Active students', active.count],
        ['Boarders', boarders.count],
        ['Day scholars', dayScholars.count],
        ...gradeStats.map((row) => [row.grade, row.count]),
      ].map(([label, count]) => <article key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{String(label)}</p><p className="mt-2 text-2xl font-extrabold text-navy">{count ?? '—'}</p></article>)}
      {gradeStats.some((row) => row.error) && <p role="alert" className="text-sm text-rose-700">Some grade totals could not be retrieved.</p>}
    </section>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Enrolment by grade</h2><div className="mt-4 space-y-4">{gradeStats.map((row) => <div key={row.grade}><div className="mb-1 flex justify-between text-sm"><span>{row.grade}</span><strong>{row.count ?? '—'}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-700" style={{ width: `${Math.round(((row.count ?? 0) / maxGradeCount) * 100)}%` }} /></div></div>)}</div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-900">Enrolment by academic year</h2><ul className="mt-4 divide-y divide-slate-100">{(yearsResult.data ?? []).map((year) => <li key={year.id} className="flex justify-between py-3 text-sm"><span>{year.name}</span><strong>{yearCounts.get(year.id) ?? 0}</strong></li>)}{!yearsResult.data?.length && <li className="py-3 text-sm text-slate-500">No academic years configured.</li>}</ul></section>
    </div>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex justify-between border-b border-slate-100 p-4"><h2 className="font-bold">Recent student registrations</h2><Link href="/system-admin/students" className="text-sm font-bold text-navy underline">Student Register</Link></div>{recentResult.data?.length ? <ul className="divide-y divide-slate-100">{recentResult.data.map((student) => <li key={student.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm"><span><strong>{student.admission_number}</strong> · {student.first_name} {student.middle_name ?? ''} {student.last_name}<span className="block text-xs text-slate-500">{classNames.get(student.class_id ?? '') ?? 'Placement pending'} · {student.status}</span></span><time className="text-xs text-slate-500">{new Date(student.created_at).toLocaleDateString('en-KE')}</time></li>)}</ul> : <p className="p-4 text-sm text-slate-500">No registered students yet.</p>}</section>
  </div>;
}
