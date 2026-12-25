'use client';

import { useActionState } from 'react';
import { setAcademicClassActive, type AcademicClassActionState } from '@/app/academics-admin/actions';

export default function AcademicClassStatusForm({
  classId,
  isActive,
  disabled = false,
}: {
  classId: string;
  isActive: boolean;
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState<AcademicClassActionState, FormData>(
    setAcademicClassActive,
    {},
  );
  const actionLabel = isActive ? 'Archive' : 'Restore';

  return (
    <div className="min-w-[120px] space-y-2">
      <form
        action={formAction}
        onSubmit={(event) => {
          const prompt = isActive
            ? 'Archive this class? Classes with currently enrolled students cannot be archived. Student records and history will not be deleted.'
            : 'Restore this class to active use?';
          if (!window.confirm(prompt)) event.preventDefault();
        }}
      >
        <input type="hidden" name="class_id" value={classId} />
        <input type="hidden" name="is_active" value={String(!isActive)} />
        <button
          disabled={disabled || pending}
          className={`rounded-md px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${isActive ? 'border border-rose-200 text-rose-700 hover:bg-rose-50' : 'border border-emerald-200 text-emerald-800 hover:bg-emerald-50'}`}
        >
          {pending ? 'Saving…' : actionLabel}
        </button>
      </form>
      {state.error && <p role="alert" className="max-w-[200px] text-xs text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="max-w-[200px] text-xs text-emerald-700">{state.success}</p>}
    </div>
  );
}
