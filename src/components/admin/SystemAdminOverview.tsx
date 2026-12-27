import Link from 'next/link';
import { Activity, ArrowUpRight, Bell, Database, GraduationCap, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';

const trackedActions = [
  'school_account_provisioned',
  'school_account_status_changed',
  'initial_password_changed',
  'admission_accounts_provisioned',
  'first_system_super_admin_created',
];

async function getCount(query: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const result = await query;
  return result.error ? null : result.count;
}

function formatNumber(value: number | string | null) {
  return value === null ? 'Unavailable' : typeof value === 'number' ? new Intl.NumberFormat('en-KE').format(value) : value;
}

export default async function SystemAdminOverview() {
  const { profile, supabase } = await requireSchoolRole([...completeAdministratorRoles]);
  const admin = createSupabaseAdminClient();
  const [profiles, staff, students, guardians, active, suspended, pending, disabled, classes, currentYear, unread, audit] = await Promise.all([
    getCount(admin.from('profiles').select('id', { count: 'exact', head: true })),
    getCount(admin.from('staff').select('id', { count: 'exact', head: true })),
    getCount(admin.from('students').select('id', { count: 'exact', head: true })),
    getCount(admin.from('guardians').select('id', { count: 'exact', head: true })),
    getCount(admin.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'active')),
    getCount(admin.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'suspended')),
    getCount(admin.from('profiles').select('id', { count: 'exact', head: true }).eq('password_change_required', true).eq('account_status', 'active')),
    getCount(admin.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'disabled')),
    getCount(admin.from('classes').select('id', { count: 'exact', head: true })),
    admin.from('academic_years').select('name').eq('is_current', true).maybeSingle(),
    getCount(supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null)),
    admin.from('audit_logs')
      .select('id, actor_profile_id, action, entity, entity_id, created_at')
      .in('action', trackedActions)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const allUsers = profiles ?? 0;
  const distribution = [
    { label: 'Staff accounts', value: staff, icon: Users, tone: 'bg-[#EAF0F5] text-navy' },
    { label: 'Student accounts', value: students, icon: GraduationCap, tone: 'bg-emerald-50 text-emerald-800' },
    { label: 'Guardian accounts', value: guardians, icon: Users, tone: 'bg-amber-50 text-amber-800' },
  ];
  const totalDistribution = Math.max(1, (staff ?? 0) + (students ?? 0) + (guardians ?? 0));
  const stats = [
    { label: 'Total user profiles', value: profiles, icon: Users, description: 'Trusted school identities' },
    { label: 'Active accounts', value: active, icon: ShieldCheck, description: 'Enabled and available' },
    { label: 'Pending first login', value: pending, icon: Activity, description: 'Password change required' },
    { label: 'Suspended / disabled', value: suspended === null || disabled === null ? null : suspended + disabled, icon: LockKeyhole, description: 'Blocked from portal access' },
    { label: 'Registered classes', value: classes, icon: GraduationCap, description: 'Visible to control centre' },
    { label: 'Current academic year', value: currentYear.error ? null : currentYear.data?.name ?? 'Not configured', icon: Database, description: 'Active year record' },
    { label: 'Unread notifications', value: unread, icon: Bell, description: 'For this administrator' },
    { label: 'Tracked security events', value: audit.error ? null : audit.data?.length ?? 0, icon: ShieldCheck, description: 'Recent account and setup events' },
  ];

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase text-amber-800">System Super Admin</p>
          <h2 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">Control centre overview</h2>
          <p className="mt-2 text-sm text-slate-600">Live account and platform signals. Confidential learner, finance, and HR records remain within their assigned portals.</p>
        </div>
        <p className="text-xs text-slate-500">Updated {new Date().toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, description }) => (
          <article key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3"><p className="text-xs font-semibold text-slate-500">{label}</p><Icon size={17} className="text-amber-800" /></div>
            <p className="mt-3 text-2xl font-extrabold text-navy">{formatNumber(value)}</p>
            <p className="mt-1 text-[11px] text-slate-500">{description}</p>
          </article>
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-navy">Account distribution</h3><p className="mt-1 text-xs text-slate-500">Counts use protected account tables; no sample figures.</p></div><Users size={18} className="text-slate-400" /></div>
          <div className="mt-5 space-y-4">
            {distribution.map(({ label, value, icon: Icon, tone }) => {
              const percentage = value === null ? 0 : Math.round((value / totalDistribution) * 100);
              return <div key={label}>
                <div className="mb-1.5 flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-medium text-slate-700"><span className={`grid h-7 w-7 place-items-center rounded-md ${tone}`}><Icon size={14} /></span>{label}</span><span className="text-xs font-bold text-slate-600">{formatNumber(value)}{value === null ? '' : ` · ${percentage}%`}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-navy" style={{ width: `${percentage}%` }} /></div>
              </div>;
            })}
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4"><span className="text-xs text-slate-500">Total profiles: </span><span className="text-xs font-bold text-navy">{formatNumber(allUsers)}</span></div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-navy">Platform checks</h3><p className="mt-1 text-xs text-slate-500">Connection and configuration facts available to this server.</p></div><Database size={18} className="text-slate-400" /></div>
          <ul className="mt-4 divide-y divide-slate-100">
            <li className="flex items-center justify-between gap-3 py-3"><span className="text-sm text-slate-700">Supabase connection</span><span className="flex items-center gap-2 text-xs font-bold text-emerald-800"><span className="h-2 w-2 rounded-full bg-emerald-600" />Connected</span></li>
            <li className="flex items-center justify-between gap-3 py-3"><span className="text-sm text-slate-700">Current academic year</span><span className="text-xs font-semibold text-slate-600">{currentYear.error ? 'Unavailable' : currentYear.data?.name ?? 'Not configured'}</span></li>
            <li className="flex items-center justify-between gap-3 py-3"><span className="text-sm text-slate-700">Tracked account events</span><span className="text-xs font-semibold text-slate-600">{audit.error ? 'Unavailable' : `${audit.data?.length ?? 0} recent`}</span></li>
            <li className="flex items-center justify-between gap-3 py-3"><span className="text-sm text-slate-700">Backup status</span><span className="text-xs font-semibold text-amber-800">Not exposed by this project</span></li>
          </ul>
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-navy">Recent account activity</h3><p className="mt-1 text-xs text-slate-500">Only account administration events are shown here.</p></div><Link href="/system-admin/activity" className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 hover:underline">View logs<ArrowUpRight size={14} /></Link></div>
        {audit.error ? <p className="p-5 text-sm text-slate-500">Activity is not available under current database grants.</p> : audit.data?.length ? (
          <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left"><thead className="bg-slate-50"><tr>{['Action', 'Area', 'Actor', 'Time', 'Result'].map((head) => <th key={head} className="px-5 py-3 text-[10px] font-bold uppercase text-slate-500">{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{audit.data.map((event) => <tr key={event.id}><td className="px-5 py-3 text-sm font-medium text-slate-800">{event.action.replaceAll('_', ' ')}</td><td className="px-5 py-3 text-sm capitalize text-slate-600">{event.entity.replaceAll('_', ' ')}</td><td className="px-5 py-3 font-mono text-xs text-slate-500">{event.actor_profile_id?.slice(0, 8) ?? 'System'}</td><td className="px-5 py-3 text-xs text-slate-500">{new Date(event.created_at).toLocaleString('en-KE')}</td><td className="px-5 py-3 text-xs font-semibold text-emerald-800">Recorded</td></tr>)}</tbody></table></div>
        ) : <p className="p-5 text-sm text-slate-500">No tracked account activity yet.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-navy">Quick actions</h3>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/system-admin/users" className="rounded-lg bg-navy px-4 py-2.5 text-xs font-bold text-white">Manage accounts</Link>
          <Link href="/system-admin/security" className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700">Review security</Link>
          <Link href="/system-admin/database" className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700">Database overview</Link>
        </div>
      </section>
    </div>
  );
}
