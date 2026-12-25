'use client';

import { useActionState } from 'react';
import { updateStudentPlacement, type StudentPlacementState } from '@/app/admissions-admin/actions';

type PlacementClass = { id: string; name: string; grade: string | null; year: string; stream: string | null };

export default function StudentPlacementForm({
  studentId,
  classId,
  boardingStatus,
  classes,
}: {
  studentId: string;
  classId: string;
  boardingStatus: string | null;
  classes: PlacementClass[];
}) {
  const initialState: StudentPlacementState = {};
  const [state, formAction, pending] = useActionState(updateStudentPlacement, initialState);

  return <form
    action={formAction}
    onSubmit={(event) => {
      const selectedClassId = String(new FormData(event.currentTarget).get('class_id') ?? '');
      if (selectedClassId !== classId
        && !window.confirm('Move this student to the selected grade and class? The previous placement will remain in enrollment history.')) {
        event.preventDefault();
      }
    }}
    className="w-full space-y-2"
  >
    <input type="hidden" name="student_id" defaultValue={studentId} />
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <select name="class_id" defaultValue={classId} required className="min-w-0 rounded border border-slate-300 px-2 py-2 text-xs">
        <option value="" disabled>Select configured placement</option>
        {classes.map((item) => <option key={item.id} value={item.id}>{item.year} · {item.grade} · {item.name}{item.stream ? ` · ${item.stream}` : ''}</option>)}
      </select>
      <select name="boarding_status" defaultValue={boardingStatus ?? 'day_scholar'} required className="rounded border border-slate-300 px-2 py-2 text-xs">
        <option value="day_scholar">Day scholar</option>
        <option value="boarder">Boarder</option>
      </select>
      <button type="submit" disabled={pending || !classes.length} className="rounded bg-navy px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
        {pending ? 'Saving…' : 'Update placement'}
      </button>
    </div>
    {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
    {state.ok && <p role="status" className="text-xs text-emerald-700">Placement updated.</p>}
  </form>;
}
