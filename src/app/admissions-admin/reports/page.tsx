import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';

const reportLinks = [
  ['Student Register CSV', '/api/admissions/reports/applications?type=students', 'Download current student records and class placement.'],
];

export default async function AdmissionsReportsPage() {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const [studentsResult, activeResult, recentResult] = await Promise.all([
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase.from('students').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('students').select('id', { count: 'exact', head: true }).gte('created_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
  ]);
  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Admissions analytics</p><h1 className="mt-2 text-3xl font-extrabold text-navy">Reports</h1><p className="mt-2 text-sm text-slate-600">Live Supabase totals and downloadable CSV registers.</p></header>
        {(studentsResult.error || activeResult.error || recentResult.error) && <p role="alert" className="rounded-xl border border-rose-200 bg-white p-4 text-sm text-rose-800">A report count is unavailable: {(studentsResult.error ?? activeResult.error ?? recentResult.error)?.message}</p>}
        <section className="grid gap-4 sm:grid-cols-3"><article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Registered students</p><p className="mt-2 text-2xl font-extrabold text-navy">{studentsResult.error ? 'Unavailable' : studentsResult.count ?? 0}</p></article><article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Active students</p><p className="mt-2 text-2xl font-extrabold text-navy">{activeResult.error ? 'Unavailable' : activeResult.count ?? 0}</p></article><article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Registered this month</p><p className="mt-2 text-2xl font-extrabold text-navy">{recentResult.error ? 'Unavailable' : recentResult.count ?? 0}</p></article></section>
        <section className="grid gap-4 md:grid-cols-2">
          {reportLinks.map(([title, href, description]) => <article key={title} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"><div><h2 className="font-bold text-slate-900">{title}</h2><p className="mt-1 text-sm text-slate-600">{description}</p></div><Link href={href} className="shrink-0 rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Download CSV</Link></article>)}
        </section>
        <p className="text-xs text-slate-500">Student counts come from Supabase; exports include only records authorised for this account.</p>
        <Link href="/admissions-admin" className="inline-block text-sm font-bold text-navy underline">Back to dashboard</Link>
      </div>
    </main>
  );
}
