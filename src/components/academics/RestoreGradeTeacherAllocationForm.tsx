'use client';

import { useActionState } from 'react';
import {
  restoreGradeTeacherAllocation,
  type RestoreGradeTeacherAllocationState,
} from '@/app/academics-admin/actions';

export default function RestoreGradeTeacherAllocationForm({ allocationId }: { allocationId: string }) {
  const initialState: RestoreGradeTeacherAllocationState = {};
  const [state, formAction, pending] = useActionState(restoreGradeTeacherAllocation, initialState);

  return (
    <div className="grid gap-2">
      <form action={formAction}>
        <input type="hidden" name="allocation_id" value={allocationId} />
        <button disabled={pending} className="rounded-md border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 disabled:opacity-50">
          {pending ? 'Restoring…' : 'Restore'}
        </button>
      </form>
      {state.error && <p role="alert" className="max-w-64 text-xs text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="max-w-64 text-xs text-emerald-800">{state.success}</p>}
    </div>
  );
}
