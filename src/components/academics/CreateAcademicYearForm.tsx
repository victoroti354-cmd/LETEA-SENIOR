'use client';

import { useActionState } from 'react';
import { createAcademicYear, type CreateAcademicYearState } from '@/app/academics-admin/actions';

export default function CreateAcademicYearForm() {
  const initialState: CreateAcademicYearState = {};
  const [state, formAction, pending] = useActionState(createAcademicYear, initialState);

  return <form action={formAction} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
    <h2 className="font-bold sm:col-span-2 xl:col-span-4">Create academic year</h2>
    <label className="grid gap-1 text-sm font-semibold">Year name<input name="name" required minLength={4} maxLength={30} placeholder="2028" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
    <label className="grid gap-1 text-sm font-semibold">Start date<input name="starts_on" type="date" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
    <label className="grid gap-1 text-sm font-semibold">End date<input name="ends_on" type="date" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
    <button disabled={pending} className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{pending ? 'Creating…' : 'Create year and terms'}</button>
    {state.error && <p role="alert" className="text-sm text-rose-700 sm:col-span-2 xl:col-span-4">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-emerald-700 sm:col-span-2 xl:col-span-4">{state.success}</p>}
    <p className="text-xs text-slate-500 sm:col-span-2 xl:col-span-4">Dates are optional at creation; enter them only when confirmed. Term 1–3 are created automatically with no assumed dates.</p>
  </form>;
}
