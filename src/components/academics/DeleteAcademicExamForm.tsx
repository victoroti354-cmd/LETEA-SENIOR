'use client';

import { useActionState } from 'react';
import { deleteUnusedAcademicExam, type DeleteAcademicExamState } from '@/app/academics-admin/actions';

export default function DeleteAcademicExamForm({
  examId,
  examName,
}: {
  examId: string;
  examName: string;
}) {
  const [state, formAction, pending] = useActionState<DeleteAcademicExamState, FormData>(
    deleteUnusedAcademicExam,
    {},
  );

  return (
    <div className="grid gap-2">
      <form
        action={formAction}
        onSubmit={(event) => {
          if (!window.confirm(`Delete "${examName}" and its empty marksheets? Exams with any marks, evidence, or publication history are retained.`)) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="exam_id" value={examId} />
        <button
          type="submit"
          disabled={pending}
          className="whitespace-nowrap rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-50"
        >
          {pending ? 'Deleting…' : 'Delete unused exam'}
        </button>
      </form>
      {state.error && <p role="alert" className="max-w-sm text-xs text-rose-800">{state.error}</p>}
      {state.success && <p role="status" className="max-w-sm text-xs text-emerald-800">{state.success}</p>}
    </div>
  );
}
