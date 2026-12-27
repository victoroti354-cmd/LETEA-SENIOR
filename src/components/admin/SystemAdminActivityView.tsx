import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const actions = [
  'school_account_provisioned',
  'school_account_status_changed',
  'initial_password_changed',
  'admission_accounts_provisioned',
  'first_system_super_admin_created',
];

export default async function SystemAdminActivityView() {
  await requireSchoolRole([...completeAdministratorRoles]);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from('audit_logs')
    .select('id, actor_profile_id, action, entity, entity_id, created_at, details')
    .in('action', actions)
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <div className="space-y-5">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-[11px] font-bold uppercase text-amber-800">Security and compliance</p>
        <h2 className="mt-2 text-2xl font-extrabold text-navy">Account activity</h2>
        <p className="mt-2 text-sm text-slate-600">Append-only administrative account events. Other confidential school activity remains scoped to its assigned portal.</p>
      </header>
      {error ? <section role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">Activity is not available. Confirm the server-side audit read grant has been applied.</section>
        : data?.length ? <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[850px] text-left"><thead className="bg-slate-50"><tr>{['Action', 'Record', 'Actor ID', 'Timestamp', 'Details'].map((heading) => <th key={heading} className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.map((event) => <tr key={event.id}><td className="px-4 py-3 text-sm font-semibold capitalize text-slate-800">{event.action.replaceAll('_', ' ')}</td><td className="px-4 py-3 text-sm capitalize text-slate-600">{event.entity.replaceAll('_', ' ')}<span className="block font-mono text-[10px] text-slate-400">{event.entity_id ?? '—'}</span></td><td className="px-4 py-3 font-mono text-xs text-slate-500">{event.actor_profile_id ?? 'System'}</td><td className="px-4 py-3 text-xs text-slate-500">{new Date(event.created_at).toLocaleString('en-KE')}</td><td className="max-w-64 truncate px-4 py-3 text-xs text-slate-500">{JSON.stringify(event.details)}</td></tr>)}</tbody></table></div>
        : <section className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No account activity has been recorded yet.</section>}
    </div>
  );
}
