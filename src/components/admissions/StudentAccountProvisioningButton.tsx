'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { enrollAdmission } from '@/app/admissions-admin/actions';

export default function StudentAccountProvisioningButton({
  applicationId,
  classId,
  studentName,
}: {
  applicationId: string;
  classId: string | null;
  studentName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  async function activate() {
    setBusy(true);
    setMessage('');
    try {
      const result = await enrollAdmission({
        applicationId,
        classId: classId ?? '',
        manualRegistration: true,
        allowUnallocated: !classId,
      });
      if (!result.ok || !result.admissionNumber) {
        setIsError(true);
        setMessage(result.error ?? 'Student access could not be activated. Retry or contact technical support.');
        return;
      }

      setIsError(false);
      setMessage(`Access activated. ${result.admissionNumber} is ${studentName}'s username and temporary password. They must change it at first sign-in.`);
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Student access could not be activated. Retry or contact technical support.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-52">
      <button
        type="button"
        onClick={() => void activate()}
        disabled={busy}
        className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? 'Activating…' : 'Activate student access'}
      </button>
      {message && <p role={isError ? 'alert' : 'status'} className={`mt-2 max-w-64 text-xs leading-5 ${isError ? 'text-rose-700' : 'text-emerald-800'}`}>{message}</p>}
    </div>
  );
}
