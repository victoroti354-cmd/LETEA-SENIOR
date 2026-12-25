'use client';

import { useActionState } from 'react';
import { updateOwnProfile, type ProfileUpdateState } from '@/app/profile/actions';

export default function ProfileEditForm({ fullName, phone }: { fullName: string; phone: string | null }) {
  const [state, formAction, pending] = useActionState<ProfileUpdateState, FormData>(updateOwnProfile, {});

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
        Display name
        <input
          name="full_name"
          defaultValue={fullName}
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          className="rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
        Contact phone
        <input
          name="phone"
          type="tel"
          defaultValue={phone ?? ''}
          maxLength={32}
          autoComplete="tel"
          placeholder="+254 7XX XXX XXX"
          className="rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
        />
      </label>
      <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
        This updates your account profile only. Official student, guardian, and staff records are managed by the school.
      </p>
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 sm:col-span-2">{state.success}</p>}
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? 'Saving profile…' : 'Save profile'}
        </button>
      </div>
    </form>
  );
}
