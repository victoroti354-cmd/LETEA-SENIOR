'use client';

import { useActionState, useMemo, useState } from 'react';
import { updateStudentAcademicPathway, type StudentAcademicPathwayState } from '@/app/academics-admin/actions';

type Pathway = { id: string; name: string };
type Track = { id: string; name: string; pathway_id: string; grade_level: string };
type Subject = { id: string; name: string; code: string; is_active: boolean };
type Offering = { subject_id: string; is_active: boolean };
type Assignment = { subject_id: string; pathway_id: string | null; track_id: string | null };

function eligibleSubjects(
  pathwayId: string,
  trackId: string,
  subjects: Subject[],
  offerings: Offering[],
  assignments: Assignment[],
) {
  const offeredIds = new Set(offerings
    .filter((offering) => offering.is_active)
    .map((offering) => offering.subject_id));
  const assignedIds = new Set(assignments
    .filter((assignment) => (!assignment.pathway_id || assignment.pathway_id === pathwayId)
      && (!assignment.track_id || assignment.track_id === trackId))
    .map((assignment) => assignment.subject_id));
  return subjects.filter((subject) => subject.is_active && offeredIds.has(subject.id) && assignedIds.has(subject.id));
}

export default function StudentPathwayForm({
  studentId,
  gradeLevel,
  academicYearName,
  pathwayId: initialPathwayId,
  trackId: initialTrackId,
  currentSubjectIds,
  pathways,
  tracks,
  subjects,
  offerings,
  assignments,
}: {
  studentId: string;
  gradeLevel: string;
  academicYearName: string;
  pathwayId: string;
  trackId: string;
  currentSubjectIds: string[];
  pathways: Pathway[];
  tracks: Track[];
  subjects: Subject[];
  offerings: Offering[];
  assignments: Assignment[];
}) {
  const [state, formAction, pending] = useActionState<StudentAcademicPathwayState, FormData>(
    updateStudentAcademicPathway,
    {},
  );
  const [pathwayId, setPathwayId] = useState(initialPathwayId);
  const [trackId, setTrackId] = useState(initialTrackId);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState(() => new Set(currentSubjectIds));
  const eligible = useMemo(
    () => eligibleSubjects(pathwayId, trackId, subjects, offerings, assignments),
    [pathwayId, trackId, subjects, offerings, assignments],
  );
  const eligibleIds = useMemo(() => new Set(eligible.map((subject) => subject.id)), [eligible]);
  const selected = eligible.filter((subject) => selectedSubjectIds.has(subject.id));
  const added = selected.filter((subject) => !currentSubjectIds.includes(subject.id));
  const removed = subjects.filter((subject) => currentSubjectIds.includes(subject.id) && !selectedSubjectIds.has(subject.id));
  const availableTracks = tracks.filter((track) => track.pathway_id === pathwayId && track.grade_level === gradeLevel);
  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

  function changePathway(nextPathwayId: string) {
    setPathwayId(nextPathwayId);
    setTrackId('');
    const validIds = new Set(eligibleSubjects(nextPathwayId, '', subjects, offerings, assignments).map((subject) => subject.id));
    setSelectedSubjectIds((current) => new Set([...current].filter((id) => validIds.has(id))));
  }

  function changeTrack(nextTrackId: string) {
    setTrackId(nextTrackId);
    const validIds = new Set(eligibleSubjects(pathwayId, nextTrackId, subjects, offerings, assignments).map((subject) => subject.id));
    setSelectedSubjectIds((current) => new Set([...current].filter((id) => validIds.has(id))));
  }

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <input type="hidden" name="student_id" value={studentId} />
      <input type="hidden" name="subject_ids" value={JSON.stringify([...selectedSubjectIds].filter((id) => eligibleIds.has(id)))} />
      <header>
        <h3 className="font-bold text-slate-900">Academic details · change pathway</h3>
        <p className="mt-1 text-sm text-slate-600">{gradeLevel} · {academicYearName}</p>
        <p className="mt-1 text-xs text-slate-500">Active subjects mapped to the selected pathway are selectable. Existing marks and results remain unchanged.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Pathway
          <select name="pathway_id" value={pathwayId} onChange={(event) => changePathway(event.target.value)} required className={field}>
            <option value="">Select pathway</option>
            {pathways.map((pathway) => <option key={pathway.id} value={pathway.id}>{pathway.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Track (optional)
          <select name="track_id" value={trackId} onChange={(event) => changeTrack(event.target.value)} className={field}>
            <option value="">No track</option>
            {availableTracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
          </select>
        </label>
      </div>
      {pathwayId && eligible.length ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-slate-800">Available subjects ({selected.length} of 7 maximum)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {eligible.map((subject) => {
              const checked = selectedSubjectIds.has(subject.id);
              return <label key={subject.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && selectedSubjectIds.size >= 7}
                  onChange={(event) => setSelectedSubjectIds((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(subject.id);
                    else next.delete(subject.id);
                    return next;
                  })}
                />
                <span>{subject.name} <span className="text-xs text-slate-500">({subject.code})</span></span>
              </label>;
            })}
          </div>
        </fieldset>
      ) : pathwayId ? (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No active subjects are mapped to this grade and pathway for the selected academic year. Make subjects available in Academic Management.</p>
      ) : <p className="text-sm text-slate-500">Choose a pathway to review eligible subjects.</p>}
      {pathwayId && selected.length < 7 && <p className="text-xs text-amber-800">This selection has {selected.length} subject(s). Complete or adjust it after additional subjects are made available.</p>}
      <section aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
        <p className="font-bold">Review proposed changes</p>
        <p className="mt-1">Subjects to add: {added.map((subject) => subject.name).join(', ') || 'None'}</p>
        <p className="mt-1">Subjects to remove from current selection: {removed.map((subject) => subject.name).join(', ') || 'None'}</p>
      </section>
      <label className="grid gap-1 text-sm font-semibold">Reason for change
        <textarea name="change_reason" required minLength={5} maxLength={2000} rows={2} className={field} />
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{state.success}</p>}
      <button type="submit" disabled={pending || !pathwayId} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {pending ? 'Saving pathway…' : 'Confirm pathway and subject changes'}
      </button>
    </form>
  );
}
