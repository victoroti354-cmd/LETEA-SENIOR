'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { enrollAdmission } from '@/app/admissions-admin/actions';

export type AdmissionClassOption = {
  id: string;
  name: string;
  grade_level: string | null;
  academic_year: string | null;
};

export default function AdmissionsProvisioningButton({
  applicationId,
  applicationStatus,
  provisioningStatus,
  classes,
}: {
  applicationId: string;
  applicationStatus: string;
  provisioningStatus: string;
  classes: AdmissionClassOption[];
}) {
  const router = useRouter();
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const completed = applicationStatus === 'admitted' || provisioningStatus === 'created';

  async function enroll() {
    if (!classId) {
      setIsError(true);
      setMessage('Select a class placement first.');
      return;
    }
    setBusy(true);
    setMessage('');
    const result = await enrollAdmission({ applicationId, classId });
    if (!result.ok) {
      setIsError(true);
      setMessage(result.error ?? 'Enrollment failed.');
    } else {
      setIsError(false);
      const credentials = [
        result.initialStudentPassword ? `Student username and one-time password are both ${result.admissionNumber}; the student must change it at first sign-in.` : '',
        result.initialGuardianPassword ? `Guardian login: ${result.admissionNumber} / ${result.initialGuardianPassword}.` : '',
      ].filter(Boolean).join(' ');
      setMessage(`Enrolled with admission number ${result.admissionNumber}.${credentials ? ` ${credentials} Share credentials securely.` : ''}`);
      router.refresh();
    }
    setBusy(false);
  }

  if (completed) return <p className="text-xs font-semibold text-emerald-800">Enrolled · {provisioningStatus.replaceAll('_', ' ')}</p>;
  if (applicationStatus !== 'approved') return <p className="text-xs text-slate-500">Enrollment is available after approval.</p>;

  return (
    <div className="min-w-52">
      <label className="block text-xs font-semibold text-slate-600">
        Class placement
        <select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
          <option value="">Select class</option>
          {classes.map((classOption) => <option key={classOption.id} value={classOption.id}>{classOption.name}{classOption.academic_year ? ` · ${classOption.academic_year}` : ''}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => void enroll()} disabled={busy || !classes.length} className="mt-2 rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? 'Enrolling…' : provisioningStatus === 'failed' ? 'Retry enrollment' : 'Confirm enrollment'}
      </button>
      {!classes.length && <p className="mt-1 text-xs text-amber-800">No matching class/year placement is configured.</p>}
      {message && <p role={isError ? 'alert' : 'status'} className={`mt-2 max-w-64 text-xs leading-5 ${isError ? 'text-red-700' : 'text-emerald-800'}`}>{message}</p>}
    </div>
  );
}
