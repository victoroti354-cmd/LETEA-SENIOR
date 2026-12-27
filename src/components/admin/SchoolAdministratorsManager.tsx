'use client';

import { useEffect, useState, type FormEvent } from 'react';

type AdministratorRole = 'system_super_admin' | 'principal_admin' | 'deputy_principal' | 'director_of_studies';
type Account = {
  id: string;
  full_name: string;
  phone: string | null;
  role: AdministratorRole;
  username: string | null;
  is_active: boolean;
  account_status: string;
  password_change_required: boolean;
  created_at: string;
  updated_at: string;
  email: string | null;
  lastSignInAt: string | null;
};
type Activity = { id: string; actor_profile_id: string | null; action: string; entity: string; entity_id: string | null; details: unknown; created_at: string };

const positionLabels: Record<Exclude<AdministratorRole, 'system_super_admin'>, string> = {
  principal_admin: 'Principal',
  deputy_principal: 'Deputy Principal',
  director_of_studies: 'Director of Studies',
};

function positionForRole(role: AdministratorRole) {
  return role === 'principal_admin' ? 'principal'
    : role === 'deputy_principal' ? 'deputy_principal'
      : role === 'director_of_studies' ? 'director_of_studies'
        : '';
}

export default function SchoolAdministratorsManager({ currentProfileId }: { currentProfileId: string }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [position, setPosition] = useState('principal');
  const [editing, setEditing] = useState<Account | null>(null);

  async function load() {
    const response = await fetch('/api/system-admin/administrators', { credentials: 'same-origin', cache: 'no-store' });
    const result = await response.json() as { accounts?: Account[]; activities?: Activity[]; error?: string };
    if (!response.ok) throw new Error(result.error ?? 'Administrator accounts could not be loaded.');
    setAccounts(result.accounts ?? []);
    setActivities(result.activities ?? []);
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { void load().catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Administrator accounts could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    }); });
    return () => { active = false; };
  }, []);

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyId('create');
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/system-admin/administrators', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, phone, password, position }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Administrator account could not be created.');
      setNotice('Administrator account created. The initial password must be changed at first sign-in.');
      setFullName(''); setEmail(''); setPhone(''); setPassword(''); setPosition('principal');
      await load();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Administrator account could not be created.');
    } finally {
      setBusyId('');
    }
  }

  async function updateAdministrator(account: Account, status = account.account_status, positionValue = positionForRole(account.role)) {
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/system-admin/administrators', {
        method: 'PATCH', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: account.id, fullName: account.full_name, email: account.email ?? '', phone: account.phone ?? '', position: positionValue, status }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Administrator could not be updated.');
      setNotice('Administrator account updated.');
      await load();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Administrator could not be updated.');
    } finally {
      setBusyId('');
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/system-admin/administrators', {
        method: 'PATCH', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: editing.id,
          fullName: String(form.get('fullName') ?? '').trim(),
          email: String(form.get('email') ?? '').trim(),
          phone: String(form.get('phone') ?? '').trim(),
          position: String(form.get('position') ?? ''),
          status: String(form.get('status') ?? 'active'),
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Administrator could not be updated.');
      setEditing(null);
      setNotice('Administrator details updated.');
      await load();
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : 'Administrator could not be updated.');
    } finally {
      setBusyId('');
    }
  }

  async function removeAdministrator(account: Account) {
    const confirmed = window.prompt(`PERMANENT REMOVE: Type DELETE ADMINISTRATOR to remove ${account.full_name}.`);
    if (confirmed !== 'DELETE ADMINISTRATOR') return;
    setBusyId(account.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/system-admin/administrators', {
        method: 'DELETE', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: account.id, confirmation: confirmed }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Administrator could not be removed.');
      setNotice('Administrator account permanently removed.');
      await load();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Administrator could not be removed.');
    } finally {
      setBusyId('');
    }
  }

  if (loading) return <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Loading school administrators…</p>;

  return (
    <div className="space-y-6">
      <header><p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Primary account owner</p><h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">School Administrators</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Manage independent Principal, Deputy Principal and Director of Studies accounts. These positions receive complete access to the existing Super Admin portal.</p></header>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-navy">Register administrator</h2>
        <form onSubmit={submitCreate} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Full name<input className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} maxLength={160} /></label>
          <label className="text-sm font-semibold text-slate-700">Official email<input className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
          <label className="text-sm font-semibold text-slate-700">Phone<input className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} /></label>
          <label className="text-sm font-semibold text-slate-700">Position<select className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" value={position} onChange={(event) => setPosition(event.target.value)}><option value="principal">Principal</option><option value="deputy_principal">Deputy Principal</option><option value="director_of_studies">Director of Studies</option></select></label>
          <label className="text-sm font-semibold text-slate-700 md:col-span-2">Initial password<input className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} maxLength={128} autoComplete="new-password" /><span className="mt-1 block text-xs font-normal text-slate-500">At least 12 characters with uppercase, lowercase, number and symbol.</span></label>
          <button type="submit" disabled={busyId === 'create'} className="rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white md:max-w-xs">{busyId === 'create' ? 'Creating…' : 'Register administrator'}</button>
        </form>
      </section>

      {editing && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="text-lg font-bold text-navy">Edit administrator</h2><form onSubmit={saveEdit} className="mt-4 grid gap-4 md:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Full name<input name="fullName" defaultValue={editing.full_name} required maxLength={160} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" /></label><label className="text-sm font-semibold text-slate-700">Official email<input name="email" type="email" defaultValue={editing.email ?? ''} required maxLength={254} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" /></label><label className="text-sm font-semibold text-slate-700">Phone<input name="phone" defaultValue={editing.phone ?? ''} maxLength={30} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" /></label><label className="text-sm font-semibold text-slate-700">Position<select name="position" defaultValue={positionForRole(editing.role)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"><option value="principal">Principal</option><option value="deputy_principal">Deputy Principal</option><option value="director_of_studies">Director of Studies</option></select></label><label className="text-sm font-semibold text-slate-700">Status<select name="status" defaultValue={editing.account_status} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"><option value="active">Active</option><option value="suspended">Suspended</option><option value="disabled">Disabled</option></select></label><div className="flex items-end gap-2"><button type="submit" disabled={busyId === editing.id} className="rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white">Save</button><button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-navy">Cancel</button></div></form></section>}

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[1050px] text-left"><thead className="border-b border-slate-200 bg-slate-50"><tr><th className="px-4 py-3 text-xs uppercase text-slate-600">Administrator</th><th className="px-4 py-3 text-xs uppercase text-slate-600">Position</th><th className="px-4 py-3 text-xs uppercase text-slate-600">Email / status</th><th className="px-4 py-3 text-xs uppercase text-slate-600">Created / last login</th><th className="px-4 py-3 text-xs uppercase text-slate-600">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{accounts.map((account) => <tr key={account.id}><td className="px-4 py-4"><p className="font-bold text-slate-800">{account.full_name}</p><p className="mt-1 font-mono text-[10px] text-slate-500">{account.id}</p></td><td className="px-4 py-4 text-sm text-slate-700">{account.role === 'system_super_admin' ? 'Primary Super Admin' : positionLabels[account.role]}</td><td className="px-4 py-4"><p className="text-sm text-slate-700">{account.email ?? 'No email returned'}</p><p className="mt-1 text-xs font-bold text-slate-500">{account.account_status}</p></td><td className="px-4 py-4 text-xs text-slate-600"><p>Created {new Date(account.created_at).toLocaleString('en-KE')}</p><p className="mt-1">Last login {account.lastSignInAt ? new Date(account.lastSignInAt).toLocaleString('en-KE') : 'Never recorded'}</p></td><td className="px-4 py-4"><div className="flex flex-wrap gap-2">{account.id !== currentProfileId && account.role !== 'system_super_admin' && <><button type="button" disabled={busyId === account.id} onClick={() => setEditing(account)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy">Edit</button><button type="button" disabled={busyId === account.id} onClick={() => void updateAdministrator(account, account.account_status === 'active' ? 'suspended' : 'active')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy">{account.account_status === 'active' ? 'Deactivate' : 'Reactivate'}</button><button type="button" disabled={busyId === account.id} onClick={() => void removeAdministrator(account)} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-800">Remove</button></>}</div></td></tr>)}</tbody></table></section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-navy">Recent administrator activity</h2><div className="mt-4 space-y-2">{activities.length ? activities.map((activity) => <article key={activity.id} className="rounded-xl border border-slate-100 p-3"><p className="text-sm font-bold text-slate-800">{activity.action.replaceAll('_', ' ')}</p><p className="mt-1 text-xs text-slate-500">{new Date(activity.created_at).toLocaleString('en-KE')} · {activity.entity_id ?? 'No affected record'}</p></article>) : <p className="text-sm text-slate-500">No administrator activity is recorded yet.</p>}</div></section>
    </div>
  );
}
