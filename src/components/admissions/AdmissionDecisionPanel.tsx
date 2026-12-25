'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { transitionAdmissionApplication } from '@/app/admissions-admin/actions';

const transitions: Record<string, Array<{ value: string; label: string }>> = {
  received: [{ value: 'under_review', label: 'Move to review' }, { value: 'withdrawn', label: 'Mark withdrawn' }],
  submitted: [{ value: 'under_review', label: 'Move to review' }, { value: 'withdrawn', label: 'Mark withdrawn' }],
  under_review: [
    { value: 'shortlisted', label: 'Shortlist' },
    { value: 'approved', label: 'Approve' },
    { value: 'rejected', label: 'Reject' },
    { value: 'waitlisted', label: 'Waitlist' },
    { value: 'withdrawn', label: 'Mark withdrawn' },
  ],
  shortlisted: [
    { value: 'approved', label: 'Approve' },
    { value: 'rejected', label: 'Reject' },
    { value: 'waitlisted', label: 'Waitlist' },
    { value: 'withdrawn', label: 'Mark withdrawn' },
  ],
  waitlisted: [
    { value: 'approved', label: 'Approve' },
    { value: 'rejected', label: 'Reject' },
    { value: 'withdrawn', label: 'Mark withdrawn' },
  ],
};

export default function AdmissionDecisionPanel({ applicationId, status }: { applicationId: string; status: string }) {
  const router = useRouter();
  const options = transitions[status] ?? [];
  const [decision, setDecision] = useState(options[0]?.value ?? '');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [isError, setIsError] = useState(false);

  async function submit() {
    if (!decision) return;
    setBusy(true);
    setMessage('');
    const result = await transitionAdmissionApplication({ applicationId, status: decision, note });
    if (!result.ok) {
      setIsError(true);
      setMessage(result.error ?? 'The application decision could not be saved.');
    } else {
      setIsError(false);
      setMessage('Application status updated.');
      setNote('');
      router.refresh();
    }
    setBusy(false);
  }

  if (!options.length) return <p className="text-sm text-slate-500">No further status decisions are available.</p>;

  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold text-slate-700">Next decision
        <select value={decision} onChange={(event) => setDecision(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-slate-700">Internal note{decision === 'rejected' ? ' (required)' : ''}
        <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
      </label>
      <button type="button" onClick={() => void submit()} disabled={busy || (decision === 'rejected' && note.trim().length < 3)} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
        {busy ? 'Saving…' : 'Save decision'}
      </button>
      {message && <p role={isError ? 'alert' : 'status'} className={`text-sm ${isError ? 'text-rose-700' : 'text-emerald-800'}`}>{message}</p>}
    </div>
  );
}
