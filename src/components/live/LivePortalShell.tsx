import Link from 'next/link';
import { requireSchoolRole } from '@/lib/supabase/auth';
import type { SchoolRole } from '@/lib/school-domain';
import type { LucideIcon } from 'lucide-react';

export type LivePortalNavigationItem = { title: string; href: string; icon?: LucideIcon };
export type LivePortalMetric = {
  label: string;
  table: 'profiles'|'audit_logs'|'notifications'|'academic_years'|'classes'|'students'|'assessments'|'staff'|'teaching_assignments'|'fee_accounts'|'fee_structures'|'fee_payments'|'admission_applications'|'guardians'|'attendance'|'events'|'learning_materials';
};

export default async function LivePortalShell({ role, title, subtitle, navigation, metrics }: {
  role: SchoolRole;
  title: string;
  subtitle: string;
  navigation: LivePortalNavigationItem[];
  metrics: LivePortalMetric[];
}) {
  const { supabase } = await requireSchoolRole([role]);
  const results = await Promise.all(metrics.map(async (metric) => {
    const result = await supabase.from(metric.table).select('id', { count: 'exact', head: true });
    return { ...metric, count: result.error ? null : result.count, error: result.error?.message ?? null };
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">{title}</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">Portal overview</h1>
        <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {results.map((result) => (
          <article key={result.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{result.label}</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{result.count === null ? 'Restricted' : String(result.count)}</p>
          </article>
        ))}
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-900">Available modules</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {navigation.slice(1).map(({ title: itemTitle, href }) => (
            <Link key={href} href={href} className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50/40">{itemTitle}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}
