'use client';

import PathwayTrackFields from './PathwayTrackFields';
import {
  deleteCurriculumSubjectAssignment,
  updateCurriculumSubjectAssignment,
} from '@/app/academics-admin/actions';

type PathwayOption = { id: string; name: string };
type TrackOption = { id: string; name: string; pathway_id: string };
type LearningAreaOption = { id: string; name: string };
type Assignment = {
  id: string;
  grade_level: string;
  subject_id: string;
  pathway_id: string | null;
  track_id: string | null;
  learning_area_id: string | null;
};

export default function CurriculumSubjectAssignmentEditor({
  assignment,
  pathways,
  tracks,
  learningAreas,
}: {
  assignment: Assignment;
  pathways: PathwayOption[];
  tracks: TrackOption[];
  learningAreas: LearningAreaOption[];
}) {
  return (
    <form action={updateCurriculumSubjectAssignment} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <input type="hidden" name="assignment_id" value={assignment.id} />
      <PathwayTrackFields
        pathways={pathways}
        tracks={tracks}
        initialPathwayId={assignment.pathway_id ?? ''}
        initialTrackId={assignment.track_id ?? ''}
      />
      <select
        name="learning_area_id"
        aria-label="Learning area (optional)"
        defaultValue={assignment.learning_area_id ?? ''}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
      >
        <option value="">No learning area (optional)</option>
        {learningAreas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
      </select>
      <div className="flex flex-wrap gap-2 xl:col-span-4">
        <button type="submit" className="rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white">Save changes</button>
        <button
          type="submit"
          formAction={deleteCurriculumSubjectAssignment}
          formNoValidate
          onClick={(event) => {
            if (!window.confirm('Remove this subject mapping from the grade?')) event.preventDefault();
          }}
          className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700"
        >
          Remove mapping
        </button>
      </div>
    </form>
  );
}
