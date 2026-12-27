'use client';

import { useActionState } from 'react';
import {
  updateStudentAcademicStatus,
  updateStudentAssessmentNumber,
  updateStudentAdmissionNumber,
} from '@/app/academics-admin/actions';
import { useState } from 'react';

export default function StudentManagementActions({
  studentId,
  studentName,
  admissionNumber,
  assessmentNumber,
  status,
  allowPermanentDelete = false,
}: {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  assessmentNumber: string | null;
  status: string;
  allowPermanentDelete?: boolean;
}) {
  const [admissionState, admissionAction, admissionPending] = useActionState(updateStudentAdmissionNumber, {});
  const [assessmentState, assessmentAction, assessmentPending] = useActionState(updateStudentAssessmentNumber, {});
  const [statusState, statusAction, statusPending] = useActionState(updateStudentAcademicStatus, {});
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const isInactive = status === 'inactive';

  async function permanentlyDeleteStudent() {
    const typed = window.prompt(`PERMANENT DELETE: Type DELETE STUDENT to permanently remove ${studentName} (${admissionNumber}) from the system. This cannot be undone.`);
    if (typed !== 'DELETE STUDENT') return;
    setDeletePending(true);
    setDeleteError('');
    try {
      const response = await fetch(`/api/system-admin/students/${studentId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: typed }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'The student could not be permanently deleted.');
      window.location.reload();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'The student could not be permanently deleted.');
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <div className="min-w-56 space-y-3">
      <form action={admissionAction} className="flex items-center gap-2">
        <input type="hidden" name="student_id" value={studentId} />
        <label className="sr-only" htmlFor={`admission-number-${studentId}`}>Admission number for {studentName}</label>
        <input
          id={`admission-number-${studentId}`}
          name="admission_number"
          defaultValue={admissionNumber}
          required
          minLength={2}
          maxLength={40}
          pattern="[A-Za-z0-9][A-Za-z0-9/_-]{1,39}"
          title="Use 2 to 40 letters, numbers, slashes, underscores or hyphens."
          className="w-36 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs"
        />
        <button type="submit" disabled={admissionPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-xs font-bold text-navy disabled:opacity-50">
          {admissionPending ? 'Saving…' : 'Save number'}
        </button>
      </form>
      {admissionState.error && <p role="alert" className="text-xs text-rose-800">{admissionState.error}</p>}
      {admissionState.success && <p role="status" className="text-xs text-emerald-800">{admissionState.success}</p>}
      <form action={assessmentAction} className="flex items-center gap-2">
        <input type="hidden" name="student_id" value={studentId} />
        <label className="sr-only" htmlFor={`assessment-number-${studentId}`}>Assessment number for {studentName}</label>
        <input
          id={`assessment-number-${studentId}`}
          name="assessment_number"
          defaultValue={assessmentNumber ?? ''}
          maxLength={40}
          pattern="[A-Za-z0-9][A-Za-z0-9/_-]{1,39}"
          title="Leave blank if not yet issued. Otherwise use 2 to 40 letters, numbers, slashes, underscores or hyphens."
          placeholder="Assessment number"
          className="w-36 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs"
        />
        <button type="submit" disabled={assessmentPending} className="rounded-md border border-slate-300 px-2 py-1.5 text-xs font-bold text-navy disabled:opacity-50">
          {assessmentPending ? 'Saving…' : 'Save assessment no.'}
        </button>
      </form>
      {assessmentState.error && <p role="alert" className="text-xs text-rose-800">{assessmentState.error}</p>}
      {assessmentState.success && <p role="status" className="text-xs text-emerald-800">{assessmentState.success}</p>}
      <form
        action={statusAction}
        onSubmit={(event) => {
          const nextAction = isInactive ? 'restore' : 'archive';
          if (!window.confirm(`${nextAction === 'archive' ? 'Archive' : 'Restore'} ${studentName}? Academic history and marks will be retained.`)) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="student_id" value={studentId} />
        <input type="hidden" name="status" value={isInactive ? 'active' : 'inactive'} />
        <input
          type="hidden"
          name="reason"
          value={isInactive ? 'Restored from student management' : 'Archived from student management'}
        />
        <button
          type="submit"
          disabled={statusPending}
          className={`rounded-md border px-2 py-1.5 text-xs font-bold disabled:opacity-50 ${isInactive ? 'border-emerald-200 text-emerald-800' : 'border-rose-200 text-rose-800'}`}
        >
          {statusPending ? 'Saving…' : isInactive ? 'Restore' : 'Archive'}
        </button>
      </form>
      {statusState.error && <p role="alert" className="text-xs text-rose-800">{statusState.error}</p>}
      {statusState.success && <p role="status" className="text-xs text-emerald-800">{statusState.success}</p>}
      {allowPermanentDelete && <button type="button" disabled={deletePending} onClick={() => void permanentlyDeleteStudent()} className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-bold text-red-800 hover:bg-red-50 disabled:opacity-50">
        {deletePending ? 'Deleting permanently…' : 'Permanently delete'}
      </button>}
      {deleteError && <p role="alert" className="text-xs text-rose-800">{deleteError}</p>}
    </div>
  );
}
