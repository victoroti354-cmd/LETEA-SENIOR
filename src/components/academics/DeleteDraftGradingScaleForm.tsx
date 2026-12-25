'use client';

import { deleteDraftAssessmentGradingScale } from '@/app/academics-admin/actions';

export default function DeleteDraftGradingScaleForm({ gradingScaleId }: { gradingScaleId: string }) {
  return (
    <form
      action={deleteDraftAssessmentGradingScale}
      onSubmit={(event) => {
        if (!window.confirm('Delete this draft scale and all its bands? Only unassigned drafts can be deleted.')) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="grading_scale_id" value={gradingScaleId} />
      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
        Delete draft
      </button>
    </form>
  );
}
