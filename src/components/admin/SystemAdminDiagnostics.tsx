import Link from 'next/link';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { completeAdministratorRoles } from '@/lib/school-domain';
import { portalForRole, type SchoolRole } from '@/lib/school-domain';

const roles: Array<{ role: SchoolRole; label: string; scope: string }> = [
  { role: 'system_super_admin', label: 'System Super Admin', scope: 'Platform and account administration' },
  { role: 'principal_admin', label: 'Principal / School Admin', scope: 'School operations and HR' },
  { role: 'academics_admin', label: 'Academics Admin', scope: 'Curriculum and assessments' },
  { role: 'hod', label: 'Departments / HOD', scope: 'Assigned department supervision' },
  { role: 'finance_admin', label: 'Finance Admin', scope: 'Fees and finance operations' },
  { role: 'admissions_admin', label: 'Admissions Admin', scope: 'Admissions and enrolment' },
  { role: 'deputy_principal', label: 'Deputy Principal', scope: 'Daily operations and student welfare' },
  { role: 'ict_admin', label: 'ICT Admin', scope: 'Infrastructure and technical support' },
  { role: 'teacher', label: 'Teacher', scope: 'Assigned classes, subjects and learners' },
  { role: 'student', label: 'Student', scope: 'Own learning and school records' },
  { role: 'parent', label: 'Parent / Guardian', scope: 'Verified linked learners only' },
];

const sectionContent: Record<string, { title: string; description: string }> = {
  health: { title: 'System health', description: 'Live connection checks only; no simulated uptime or backup indicators.' },
  database: { title: 'Database overview', description: 'Protected table counts and connection checks. RLS policy details are not read from the public API.' },
  tables: { title: 'Database tables', description: 'Core school tables with live record counts when the configured server role can read them.' },
  migrations: { title: 'Migration status', description: 'Migration application status is managed by the Supabase CLI and is not exposed as a public table.' },
  roles: { title: 'Roles and boundaries', description: 'The existing trusted 11-role school hierarchy and its assigned access boundaries.' },
  portals: { title: 'Portal registry', description: 'Configured portal routes and real account counts by trusted profile role.' },
  settings: { title: 'System settings', description: 'Persistent application settings require a dedicated settings store; this project currently has none.' },
  integrations: { title: 'Integrations', description: 'Connection checks are shown only for services actually configured by this project.' },
  finance: { title: 'Finance access boundary', description: 'The technical Super Admin does not receive fee balances, payment history, or receipts.' },
  staff: { title: 'Staff accounts', description: 'Staff accounts are created through the authorized account-provisioning module.' },
  students: { title: 'Student accounts', description: 'Student records and account creation remain owned by Admissions; this view avoids exposing learner PII.' },
  guardians: { title: 'Parent / Guardian accounts', description: 'Guardian records and links are provisioned through Admissions; access follows verified student relationships.' },
};

export default async function SystemAdminDiagnostics({ section }: { section: string }) {
  const { profile } = await requireSchoolRole([...completeAdministratorRoles]);
  const admin = createSupabaseAdminClient();
  const page = sectionContent[section] ?? {
    title: section.replaceAll('-', ' '),
    description: 'This capability is not currently backed by a dedicated configuration store or verified integration.',
  };

  const profileProbe = await admin.from('profiles').select('id', { count: 'exact', head: true });
  const connection = profileProbe.error ? 'Unavailable' : 'Connected';
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const tableNames = ['profiles', 'staff', 'students', 'guardians', 'classes', 'subjects', 'academic_years', 'terms', 'audit_logs'] as const;
  const counts = section === 'database' || section === 'tables'
    ? await Promise.all(tableNames.map(async (table) => {
      const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true });
      return { table, count, error: error?.message ?? null };
    }))
    : [];
  const portalCounts = section === 'portals'
    ? await Promise.all(roles.map(async ({ role }) => {
      const { count, error } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', role);
      return { role, count, error: error?.message ?? null };
    }))
    : [];
  const isRolePage = section === 'roles';

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-[11px] font-bold uppercase text-amber-800">System administration</p>
        <h2 className="mt-2 text-2xl font-extrabold capitalize text-navy">{page.title}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{page.description}</p>
      </header>

      {section === 'health' || section === 'database' || section === 'tables' || section === 'migrations' || section === 'integrations' ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">Supabase profile query</p><p className={`mt-2 text-lg font-bold ${connection === 'Connected' ? 'text-emerald-800' : 'text-amber-800'}`}>{connection}</p><p className="mt-1 text-[11px] text-slate-500">Live server-side read check</p></article>
          <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">Server account client</p><p className={`mt-2 text-lg font-bold ${hasServiceKey ? 'text-emerald-800' : 'text-amber-800'}`}>{hasServiceKey ? 'Configured' : 'Unavailable'}</p><p className="mt-1 text-[11px] text-slate-500">Secret value is never returned</p></article>
          <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">Migration history</p><p className="mt-2 text-lg font-bold text-slate-700">CLI only</p><p className="mt-1 text-[11px] text-slate-500">No migration status is inferred from application tables</p></article>
          <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">RLS catalog status</p><p className="mt-2 text-lg font-bold text-slate-700">Not available through REST</p><p className="mt-1 text-[11px] text-slate-500">Use Supabase SQL/CLI inspection</p></article>
          <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">Backup status</p><p className="mt-2 text-lg font-bold text-slate-700">Not verified</p><p className="mt-1 text-[11px] text-slate-500">No backup API is configured here</p></article>
          {section === 'integrations' && <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">Email delivery</p><p className="mt-2 text-lg font-bold text-slate-700">Not configured</p><p className="mt-1 text-[11px] text-slate-500">No delivery provider is connected</p></article>}
        </section>
      ) : null}

      {(section === 'database' || section === 'tables') && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="border-b border-slate-100 px-5 py-4"><h3 className="font-bold text-navy">Live core table counts</h3></div>{counts.length ? <div className="divide-y divide-slate-100">{counts.map(({ table, count, error }) => <div key={table} className="flex items-center justify-between gap-4 px-5 py-3"><span className="font-mono text-xs text-slate-700">{table}</span><span className={`text-xs font-semibold ${error ? 'text-amber-800' : 'text-slate-600'}`}>{error ? 'Restricted / unavailable' : `${count ?? 0} rows`}</span></div>)}</div> : null}</section>}

      {section === 'portals' && <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{portalCounts.map(({ role, count, error }) => { const detail = roles.find((item) => item.role === role)!; return <Link key={role} href={portalForRole[role]} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-amber-300"><div className="flex items-start justify-between gap-3"><h3 className="font-bold text-navy">{detail.label}</h3><span className="text-xs font-bold text-slate-600">{error ? 'Unavailable' : `${count ?? 0} users`}</span></div><p className="mt-2 text-xs leading-5 text-slate-500">{detail.scope}</p><p className="mt-3 text-[10px] font-semibold text-emerald-800">Route enabled</p></Link>; })}</section>}

      {isRolePage && <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[700px] text-left"><thead className="bg-slate-50"><tr>{['Portal role', 'Primary boundary', 'Portal path'].map((head) => <th key={head} className="px-4 py-3 text-[10px] font-bold uppercase text-slate-500">{head}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{roles.map(({ role, label, scope }) => <tr key={role}><td className="px-4 py-3 text-sm font-semibold text-slate-800">{label}</td><td className="px-4 py-3 text-sm text-slate-600">{scope}</td><td className="px-4 py-3 font-mono text-xs text-slate-500">{portalForRole[role]}</td></tr>)}</tbody></table><p className="border-t border-slate-100 p-4 text-xs leading-5 text-slate-500">Portal role changes are not exposed here. Use the authorized provisioning workflows; confidential records remain protected by RLS.</p></section>}

      {section === 'profile' && <section className="max-w-2xl rounded-xl border border-slate-200 bg-white p-5"><h3 className="font-bold text-navy">Signed-in account</h3><dl className="mt-4 grid grid-cols-[150px_1fr] gap-x-4 gap-y-3 text-sm"><dt className="text-slate-500">Full name</dt><dd className="font-semibold text-slate-800">{profile.full_name}</dd><dt className="text-slate-500">Role</dt><dd className="capitalize text-slate-700">{profile.role.replaceAll('_', ' ')}</dd><dt className="text-slate-500">Auth user ID</dt><dd className="break-all font-mono text-xs text-slate-700">{profile.id}</dd></dl><Link href="/change-password" className="mt-5 inline-block rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-navy">Change password</Link></section>}

      {!['health', 'database', 'tables', 'migrations', 'integrations', 'portals', 'roles', 'profile'].includes(section) && <section className="rounded-xl border border-amber-200 bg-amber-50 p-5"><h3 className="font-bold text-amber-950">No persistent settings store is configured</h3><p className="mt-2 max-w-3xl text-sm leading-6 text-amber-900">This module is intentionally read-only until its schema and RLS policies are defined. No settings are saved in browser state and no placeholder controls are shown.</p></section>}
    </div>
  );
}
