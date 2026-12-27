'use client';

import { useState, type FormEvent } from 'react';

export default function PrimaryEmailSettings({ currentEmail }: { currentEmail: string | null }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/system-admin/account-email', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newEmail }),
      });
      const result = await response.json() as { error?: string; status?: string; newEmail?: string };
      if (!response.ok) throw new Error(result.error ?? 'Primary email could not be changed.');
      setCurrentPassword(''); setNewEmail('');
      setNotice(`Verification requested for ${result.newEmail ?? 'the new email'}. Confirm both verification emails before sign-in identity changes are complete.`);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'Primary email could not be changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Primary account owner</p>
      <h1 className="mt-2 text-2xl font-extrabold text-navy">Account Settings — Change Primary Email</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Current sign-in email: <strong>{currentEmail ?? 'Unavailable'}</strong></p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
      <form onSubmit={submit} className="mt-5 grid max-w-xl gap-4">
        <label className="text-sm font-semibold text-slate-700">Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" /></label>
        <label className="text-sm font-semibold text-slate-700">New official email<input type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required maxLength={254} autoComplete="email" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" /></label>
        <button type="submit" disabled={busy} className="rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Verifying…' : 'Request email change'}</button>
      </form>
    </section>
  );
}
