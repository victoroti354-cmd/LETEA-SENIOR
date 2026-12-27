'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSchoolRole, type SchoolRole } from '@/lib/school-domain';
import AccountPasswordResetButton from '@/components/auth/AccountPasswordResetButton';

type Account = {
  id: string;
  full_name: string;
  role: SchoolRole;
  username: string | null;
  is_active: boolean;
  account_status: string;
  password_change_required: boolean;
};

async function fetchSchoolAccounts(supabase: ReturnType<typeof createSupabaseBrowserClient>): Promise<Account[]> {
  const { data, error } = await supabase.rpc('list_school_account_access');
  if (error) throw error;
  return (data ?? []).map((account) => {
    if (!isSchoolRole(account.role)) throw new Error('The account list contains an unrecognized school role.');
    return { ...account, role: account.role };
  });
}

const provisionableRoles: { value: SchoolRole; label: string }[] = [
  { value: 'teacher', label: 'Teacher' },
];

export default function AccountAccessManager({ provisioningConfigured, currentProfileId }: { provisioningConfigured: boolean; currentProfileId: string }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [provisionError, setProvisionError] = useState('');
  const [provisionNotice, setProvisionNotice] = useState('');
  const [provisionPending, setProvisionPending] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [accountRole, setAccountRole] = useState<SchoolRole>('teacher');
  const [busyAccountId, setBusyAccountId] = useState('');
  const [loading, setLoading] = useState(true);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const loadAccounts = useCallback(async () => {
    setAccounts(await fetchSchoolAccounts(supabase));
  }, [supabase]);

  async function provisionAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProvisionError('');
    setProvisionNotice('');
    setProvisionPending(true);
    try {
      const response = await fetch('/api/system-admin/users', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, phone, password: initialPassword, role: accountRole }),
      });
      const result = await response.json() as { error?: string; account?: Account };
      if (!response.ok || !result.account) {
        setProvisionError(result.error || 'The account could not be created.');
        return;
      }

      const createdAccount = result.account;
      setAccounts((current) => [
        createdAccount,
        ...current.filter((account) => account.id !== createdAccount.id),
      ]);
      setProvisionNotice(`Account created with role number ${createdAccount.username}. Issue the temporary password securely; the account must change it at first sign-in.`);
      setFullName('');
      setEmail('');
      setPhone('');
      setInitialPassword('');
      setAccountRole('teacher');
    } catch (provisionFailure) {
      setProvisionError(provisionFailure instanceof Error ? provisionFailure.message : 'The account could not be created.');
    } finally {
      setProvisionPending(false);
    }
  }

  useEffect(() => {
    let active = true;
    void fetchSchoolAccounts(supabase).then((schoolAccounts) => {
        if (!active) return;
        setAccounts(schoolAccounts);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Accounts could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [supabase]);

  const visibleAccounts = accounts.filter((account) => {
    const query = search.trim().toLowerCase();
    return !query
      || account.full_name.toLowerCase().includes(query)
      || account.role.replaceAll('_', ' ').includes(query)
      || (account.username ?? '').toLowerCase().includes(query)
      || account.id.toLowerCase().includes(query);
  });

  async function permanentlyDeleteTeacher(account: Account) {
    const typed = window.prompt(`PERMANENT DELETE: Type DELETE TEACHER to permanently remove ${account.full_name || 'this teacher'} (${account.username || account.id}). This cannot be undone.`);
    if (typed !== 'DELETE TEACHER') return;
    setBusyAccountId(account.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/system-admin/users', {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: account.id, confirmation: typed }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'The teacher account could not be permanently deleted.');
      setNotice(`${account.full_name || 'Teacher'} was permanently deleted.`);
      await loadAccounts();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The teacher account could not be permanently deleted.');
    } finally {
      setBusyAccountId('');
    }
  }

  async function updateAccountStatus(account: Account, status: 'active' | 'suspended' | 'disabled') {
    setBusyAccountId(account.id);
    setError('');
    setNotice('');
    try {
      const { error: updateError } = await supabase.rpc('set_school_profile_status', {
        target_profile_id: account.id,
        target_status: status,
      });
      if (updateError) throw updateError;
      setNotice(`${account.full_name || 'School account'} is now ${status}.`);
      await loadAccounts();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Account access could not be updated.');
    } finally {
      setBusyAccountId('');
    }
  }

  async function changePrincipalSuperAdminRole(account: Account, makeSuperAdmin: boolean) {
    const confirmed = window.confirm(makeSuperAdmin
      ? `Grant ${account.full_name || 'this Principal'} full System Super Admin access?`
      : `Return ${account.full_name || 'this account'} to Principal access?`);
    if (!confirmed) return;
    setBusyAccountId(account.id);
    setError('');
    setNotice('');
    try {
      const { error: roleError } = await supabase.rpc('set_principal_super_admin_role', {
        target_profile_id: account.id,
        make_super_admin: makeSuperAdmin,
      });
      if (roleError) throw roleError;
      setNotice(makeSuperAdmin
        ? `${account.full_name || 'Principal'} now has System Super Admin access.`
        : `${account.full_name || 'Super Admin'} has been returned to Principal access.`);
      await loadAccounts();
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : 'The Principal’s Super Admin access could not be changed.');
    } finally {
      setBusyAccountId('');
    }
  }

  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">System Super Admin</p>
          <h1 className="mt-2 text-2xl font-extrabold text-navy">User account access</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Create teacher accounts and manage school access. A System Super Admin can explicitly grant an active Principal elevated access for delegated portal administration; student accounts are provisioned through student registration.</p>
        </div>
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-navy">Create a school account</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">A teacher number is generated automatically and used as the login username and staff number. The temporary password is not stored in school tables.</p>
          {!provisioningConfigured && (
            <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Account provisioning is disabled because the server configuration is incomplete. Configure <code>SUPABASE_SERVICE_ROLE_KEY</code> only as a server-side secret. Never expose it in browser code or a <code>NEXT_PUBLIC_</code> variable.
            </p>
          )}
          <form onSubmit={(event) => void provisionAccount(event)} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-name" className="block text-sm font-semibold text-slate-700">Full name</label>
              <input id="account-name" value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={160} required disabled={!provisioningConfigured || provisionPending} autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 disabled:bg-slate-50" />
            </div>
            <div>
              <label htmlFor="account-email" className="block text-sm font-semibold text-slate-700">Email address</label>
              <input id="account-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required disabled={!provisioningConfigured || provisionPending} autoComplete="email" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 disabled:bg-slate-50" />
            </div>
            <div>
              <label htmlFor="account-role" className="block text-sm font-semibold text-slate-700">Assigned role</label>
              <select id="account-role" value={accountRole} onChange={(event) => {
                const selectedRole = provisionableRoles.find((role) => role.value === event.target.value);
                if (selectedRole) setAccountRole(selectedRole.value);
              }} required disabled={!provisioningConfigured || provisionPending} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 disabled:bg-slate-50">
                {provisionableRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">The teacher number is assigned automatically.</p>
            </div>
            <div>
              <label htmlFor="account-phone" className="block text-sm font-semibold text-slate-700">Phone number</label>
              <input id="account-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} disabled={!provisioningConfigured || provisionPending} autoComplete="tel" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 disabled:bg-slate-50" />
            </div>
            <div>
              <label htmlFor="account-password" className="block text-sm font-semibold text-slate-700">Initial password</label>
              <input id="account-password" type="password" value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} minLength={12} maxLength={128} required disabled={!provisioningConfigured || provisionPending} autoComplete="new-password" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 disabled:bg-slate-50" />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={!provisioningConfigured || provisionPending} className="w-full rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white hover:bg-navy/90 disabled:cursor-not-allowed disabled:opacity-50">
                {provisionPending ? 'Creating account…' : 'Create staff account'}
              </button>
            </div>
          </form>
          {provisionError && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{provisionError}</p>}
          {provisionNotice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{provisionNotice}</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label htmlFor="account-search" className="block text-sm font-semibold text-slate-700">Search accounts</label>
          <input id="account-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, role or profile ID" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10 sm:max-w-md" />
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
          {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
          {loading ? (
            <p role="status" className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Loading authorized school accounts…</p>
          ) : visibleAccounts.length === 0 && !error ? (
            <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No matching school profiles are visible to this account.</p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-slate-600">Profile</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-slate-600">Username</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-slate-600">Role</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-slate-600">Status</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-slate-600">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleAccounts.map((account) => (
                    <tr key={account.id}>
                      <td className="px-4 py-3">
                        <span className="block text-sm font-semibold text-slate-800">{account.full_name || 'Unnamed account'}</span>
                        <span className="mt-1 block font-mono text-[10px] text-slate-500">{account.id}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-sm uppercase text-slate-700">{account.username?.toUpperCase() || '—'}</td>
                      <td className="px-4 py-3 text-sm capitalize text-slate-700">{account.role.replaceAll('_', ' ')}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${account.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {!account.is_active ? account.account_status : account.password_change_required ? 'Pending first login' : 'Active'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button type="button" disabled={busyAccountId === account.id} onClick={() => void updateAccountStatus(account, account.is_active ? 'suspended' : 'active')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50 disabled:opacity-50">
                            {busyAccountId === account.id ? 'Updating…' : account.is_active ? 'Suspend' : 'Reactivate'}
                          </button>
                          {account.is_active && <button type="button" disabled={busyAccountId === account.id} onClick={() => void updateAccountStatus(account, 'disabled')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-50 disabled:opacity-50">Disable</button>}
                          {account.role === 'principal_admin' && <button type="button" disabled={busyAccountId === account.id || !account.is_active || account.password_change_required} onClick={() => void changePrincipalSuperAdminRole(account, true)} title={!account.is_active ? 'The principal account must be active.' : account.password_change_required ? 'The principal must change the initial password before elevation.' : 'Grant Super Admin access to this principal.'} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50">Grant Super Admin</button>}
                          {account.role === 'system_super_admin' && account.id !== currentProfileId && <button type="button" disabled={busyAccountId === account.id} onClick={() => void changePrincipalSuperAdminRole(account, false)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Return to Principal</button>}
                          {account.role === 'teacher' && <button type="button" disabled={busyAccountId === account.id} onClick={() => void permanentlyDeleteTeacher(account)} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-50 disabled:opacity-50">Permanently delete</button>}
                          {account.role === 'teacher' && <AccountPasswordResetButton
                            profileId={account.id}
                            accountRole="teacher"
                            accountName={account.full_name || 'this teacher'}
                            disabled={!account.is_active}
                            onReset={() => {
                              void loadAccounts().catch((loadError: unknown) => {
                                setError(loadError instanceof Error ? loadError.message : 'Account status could not be refreshed.');
                              });
                            }}
                          />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
