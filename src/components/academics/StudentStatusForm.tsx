'use client';

import { useActionState } from 'react';
import { updateStudentAcademicStatus } from '@/app/academics-admin/actions';

export default function StudentStatusForm({
  studentId,
  studentName,
  currentStatus,
}: {
  studentId: string;
  studentName: string;
  currentStatus: string;
}) {
  const [state, formAction, pending] = useActionState(updateStudentAcademicStatus, {});
  const statuses = ['active', 'inactive', 'graduated', 'transferred'];

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const formData = new FormData(event.currentTarget);
        const nextStatus = String(formData.get('status') ?? '');
        if (!window.confirm(`Change ${studentName}'s academic status from ${currentStatus} to ${nextStatus}? Existing academic and examination history will be retained.`)) {
          event.preventDefault();
        }
      }}
      className="space-y-3 rounded-xl border border-slate-200 p-4"
    >
      <input type="hidden" name="student_id" value={studentId} />
      <h3 className="font-bold">Student status</h3>
      <p className="text-sm text-slate-600">Deactivation changes the school record to inactive; it does not delete the learner or their academic history.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
        <label className="grid gap-1 text-xs font-semibold">Status
          <select name="status" defaultValue={currentStatus} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Reason
          <input name="reason" required minLength={5} maxLength={2000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <button type="submit" disabled={pending} className="self-end rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {pending ? 'Saving…' : 'Update status'}
        </button>
      </div>
      {state.error && <p role="alert" className="text-sm text-rose-800">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-800">{state.success}</p>}
    </form>
  );
}
