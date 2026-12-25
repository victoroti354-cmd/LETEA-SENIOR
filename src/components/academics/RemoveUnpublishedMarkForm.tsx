'use client';

import { useActionState } from 'react';
import { removeUnpublishedAssessmentMark } from '@/app/academics-admin/actions';

export default function RemoveUnpublishedMarkForm({
  markId,
  studentName,
  score,
}: {
  markId: string;
  studentName: string;
  score: number;
}) {
  const [state, formAction, pending] = useActionState(removeUnpublishedAssessmentMark, {});

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(`Remove ${studentName}'s unpublished mark of ${score}? The removal reason will be retained in the audit history.`)) {
          event.preventDefault();
        }
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="mark_id" value={markId} />
      <input
        name="reason"
        required
        minLength={5}
        maxLength={2000}
        aria-label={`Removal reason for ${studentName}`}
        placeholder="Required removal reason"
        className="w-48 rounded border border-slate-300 px-2 py-1.5 text-xs"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-800 disabled:opacity-50"
      >
        {pending ? 'Removing…' : 'Remove draft'}
      </button>
      {state.error && <p role="alert" className="w-full text-xs text-rose-800">{state.error}</p>}
      {state.success && <p role="status" className="w-full text-xs text-emerald-800">{state.success}</p>}
    </form>
  );
}
