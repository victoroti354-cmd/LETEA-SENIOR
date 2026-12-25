'use client';

import { useActionState } from 'react';
import { setAcademicClassSupervisor, type AcademicClassActionState } from '@/app/academics-admin/actions';

type SupervisorOption = { id: string; full_name: string; role: string };

export default function ClassSupervisorForm({
  classId,
  supervisorProfileId,
  supervisors,
  disabled = false,
}: {
  classId: string;
  supervisorProfileId: string | null;
  supervisors: SupervisorOption[];
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState<AcademicClassActionState, FormData>(
    setAcademicClassSupervisor,
    {},
  );

  return (
    <form action={formAction} className="min-w-[220px] space-y-2">
      <input type="hidden" name="class_id" value={classId} />
      <label className="sr-only" htmlFor={`class-supervisor-${classId}`}>Class supervisor</label>
      <select
        id={`class-supervisor-${classId}`}
        name="supervisor_profile_id"
        defaultValue={supervisorProfileId ?? ''}
        disabled={disabled || pending}
        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs disabled:bg-slate-100"
      >
        <option value="">No supervisor assigned</option>
        {supervisors.map((supervisor) => (
          <option key={supervisor.id} value={supervisor.id}>
            {supervisor.full_name} · {supervisor.role.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
      <button
        disabled={disabled || pending}
        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-bold text-navy disabled:opacity-50"
      >
        {pending ? 'Saving…' : 'Save supervisor'}
      </button>
      {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
      {state.success && <p role="status" className="text-xs text-emerald-700">{state.success}</p>}
    </form>
  );
}
