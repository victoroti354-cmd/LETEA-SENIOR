'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { rejectAdmissionApplication } from '@/app/admissions-admin/actions';

export default function AdmissionsRejectionButton({ applicationId, applicationStatus }: { applicationId: string; applicationStatus: string }) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState(applicationStatus === 'declined');

  async function reject() {
    setBusy(true);
    setMessage('');
    const result = await rejectAdmissionApplication({ applicationId, reason });
    if (!result.ok) {
      setMessage(result.error ?? 'The application could not be rejected.');
    } else {
      setRejected(true);
      setReason('');
      router.refresh();
    }
    setBusy(false);
  }

  if (rejected || !['received', 'under_review'].includes(applicationStatus)) return null;

  return (
    <div className="mt-3 min-w-52">
      <label className="block text-xs font-semibold text-slate-600">
        Rejection reason
        <input value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" />
      </label>
      <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void reject()} className="mt-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-800 disabled:opacity-50">
        {busy ? 'Rejecting…' : 'Reject application'}
      </button>
      {message && <p role="alert" className="mt-2 text-xs text-red-700">{message}</p>}
    </div>
  );
}
