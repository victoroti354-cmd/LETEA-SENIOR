'use client';

import { useActionState } from 'react';
import { createAcademicClass, type CreateAcademicClassState } from '@/app/academics-admin/actions';

export default function CreateAcademicClassForm({
  gradeLevel,
  years,
  disabled = false,
}: {
  gradeLevel: string;
  years: { id: string; name: string; is_current: boolean }[];
  disabled?: boolean;
}) {
  const initialState: CreateAcademicClassState = {};
  const [state, formAction, pending] = useActionState(createAcademicClass, initialState);

  return (
    <form action={formAction} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-5">
      <h2 className="font-bold sm:col-span-2 xl:col-span-5">Create class</h2>
      <label className="grid gap-1 text-sm font-semibold">Class name<input name="name" required minLength={2} maxLength={100} placeholder="Grade 10 East" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <label className="grid gap-1 text-sm font-semibold">Stream / section<input name="stream" maxLength={100} placeholder="East" className="rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <label className="grid gap-1 text-sm font-semibold">Grade<select name="grade_level" defaultValue={gradeLevel} className="rounded-lg border border-slate-300 px-3 py-2 font-normal">{['Grade 10', 'Grade 11', 'Grade 12'].map((grade) => <option key={grade}>{grade}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-semibold">Academic year<select name="academic_year_id" required defaultValue={years.find((year) => year.is_current)?.id ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="">Select year</option>{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_current ? ' · Active' : ''}</option>)}</select></label>
      <button disabled={pending || disabled || !years.length} className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{pending ? 'Creating…' : 'Create class'}</button>
      {state.error && <p role="alert" className="text-sm text-rose-700 sm:col-span-2 xl:col-span-5">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-700 sm:col-span-2 xl:col-span-5">{state.success}</p>}
    </form>
  );
}
