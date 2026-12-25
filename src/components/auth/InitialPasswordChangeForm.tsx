'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export default function InitialPasswordChangeForm({ requiredChange = true }: { requiredChange?: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const response = await fetch('/api/change-password', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, password, confirmation }),
    });
    const result = await response.json() as { ok?: boolean; error?: string };
    if (!response.ok || !result.ok) {
      setMessage(result.error ?? 'The password could not be changed.');
      setBusy(false);
      return;
    }
    router.replace('/login?password=updated');
    router.refresh();
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-4">
      {!requiredChange && <div>
        <label htmlFor="current-password" className="block text-sm font-semibold text-slate-700">Current password</label>
        <input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
      </div>}
      <div>
        <label htmlFor="new-password" className="block text-sm font-semibold text-slate-700">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
      </div>
      <div>
        <label htmlFor="confirm-password" className="block text-sm font-semibold text-slate-700">Confirm new password</label>
        <input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
      </div>
      <p className="text-xs leading-5 text-slate-500">Use 12 or more characters with uppercase, lowercase, a number, and a symbol.</p>
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-navy px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">
        {busy ? 'Updating password…' : requiredChange ? 'Set new password' : 'Change password'}
      </button>
      {message && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{message}</p>}
    </form>
  );
}
