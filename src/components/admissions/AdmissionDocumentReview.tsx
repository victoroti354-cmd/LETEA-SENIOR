'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { reviewAdmissionDocument } from '@/app/admissions-admin/actions';

export default function AdmissionDocumentReview({ documentId, status }: { documentId: string; status: string }) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState(status === 'verified' ? 'verified' : 'missing');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveReview() {
    setBusy(true);
    setMessage('');
    const result = await reviewAdmissionDocument({ documentId, status: nextStatus, note });
    if (!result.ok) {
      setMessage(result.error ?? 'The document review could not be saved.');
    } else {
      setMessage('Document review saved.');
      router.refresh();
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
      <select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
        <option value="verified">Verified</option>
        <option value="missing">Missing</option>
        <option value="rejected">Rejected</option>
      </select>
      <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder="Review note (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
      <button type="button" onClick={() => void saveReview()} disabled={busy} className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save review'}</button>
      {message && <p role="status" className="text-xs text-slate-600 sm:col-span-3">{message}</p>}
    </div>
  );
}
