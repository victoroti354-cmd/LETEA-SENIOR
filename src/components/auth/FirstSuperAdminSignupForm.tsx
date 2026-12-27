'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

const inputClass = 'mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

export default function FirstSuperAdminSignupForm({ setupOpen }: { setupOpen: boolean | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError('');
    const response = await fetch('/api/system-admin/setup', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: values.get('fullName'),
        email: values.get('email'),
        username: values.get('username'),
        setupSecret: values.get('setupSecret'),
        password: values.get('password'),
        confirmation: values.get('confirmation'),
      }),
    });
    const result = await response.json() as { ok?: boolean; error?: string };
    setBusy(false);
    if (!response.ok || !result.ok) {
      setError(result.error ?? 'Setup could not be completed.');
      return;
    }
    setCreated(true);
    form.reset();
    router.refresh();
  }

  if (setupOpen === null) return <p role="alert" className="mt-7 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Secure account setup is not configured. Add the server-only Supabase service role key and one-time system setup secret, then apply the database migrations.</p>;
  if (!setupOpen) return <div className="mt-7 space-y-4"><p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">First-time setup is closed because a System Super Admin account already exists.</p><Link href="/access/super-admin/login" className="inline-flex rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white">Go to Super Admin sign in</Link></div>;
  if (created) return <div className="mt-7 space-y-4"><p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">System Super Admin account created. Sign in with the registered email and password.</p><Link href="/access/super-admin/login" className="inline-flex rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white">Continue to sign in</Link></div>;

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-4">
      <label className="block text-sm font-semibold text-slate-700">Full name<input className={inputClass} name="fullName" autoComplete="name" minLength={2} maxLength={160} required disabled={busy} /></label>
      <label className="block text-sm font-semibold text-slate-700">Email address<input className={inputClass} name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy} /></label>
      <label className="block text-sm font-semibold text-slate-700">Username<input className={inputClass} name="username" autoComplete="username" minLength={3} maxLength={64} required disabled={busy} /></label>
      <label className="block text-sm font-semibold text-slate-700">One-time setup code<input className={inputClass} name="setupSecret" type="password" autoComplete="off" required disabled={busy} /></label>
      <label className="block text-sm font-semibold text-slate-700">Password<input className={inputClass} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required disabled={busy} /></label>
      <label className="block text-sm font-semibold text-slate-700">Confirm password<input className={inputClass} name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required disabled={busy} /></label>
      <p className="text-xs leading-5 text-slate-500">Use at least 12 characters with uppercase, lowercase, a number, and a symbol. Setup closes after the first Super Admin is created.</p>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-navy px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Creating account…' : 'Create first System Super Admin'}</button>
    </form>
  );
}
