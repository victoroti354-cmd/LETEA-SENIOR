'use client';

import { useActionState } from 'react';
import { saveAssessmentMarksWithFeedback } from '@/app/academics-admin/actions';

export default function SaveMarksForm({
  assessmentId,
  canSave,
  children,
}: {
  assessmentId: string;
  canSave: boolean;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(saveAssessmentMarksWithFeedback, {});

  return (
    <form action={formAction} data-assessment-id={assessmentId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {children}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4">
        <p className="text-xs text-slate-500">Draft marks are checked against the assessment maximum and enrollment before saving.</p>
        <button type="submit" disabled={!canSave || pending} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {pending ? 'Saving draft marks…' : 'Save draft marks'}
        </button>
        {state.error && <p role="alert" className="w-full text-sm font-semibold text-rose-700">{state.error}</p>}
        {state.success && <p role="status" className="w-full text-sm font-semibold text-emerald-700">{state.success}</p>}
      </footer>
    </form>
  );
}
