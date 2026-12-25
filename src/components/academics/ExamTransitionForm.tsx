'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { transitionAcademicExam, type AcademicExamTransitionState } from '@/app/academics-admin/actions';

export default function ExamTransitionForm({
  examId,
  isPublished,
  publicationBlockers,
  incompleteResultCount,
}: {
  examId: string;
  isPublished: boolean;
  publicationBlockers: {
    assessmentId: string;
    subjectName: string;
    issues: string[];
    marksheetHref: string;
  }[];
  incompleteResultCount: number;
}) {
  const initialState: AcademicExamTransitionState = {};
  const [state, formAction, pending] = useActionState(transitionAcademicExam, initialState);
  const [allowIncomplete, setAllowIncomplete] = useState(false);
  const publishBlocked = !isPublished
    && (publicationBlockers.length > 0 || (incompleteResultCount > 0 && !allowIncomplete));

  return (
    <form action={formAction} className="grid gap-3 rounded-xl border border-blue-200 bg-white p-4">
      <input type="hidden" name="exam_id" value={examId} />
      <input type="hidden" name="target_status" value={isPublished ? 'unpublished' : 'published'} />
      <div>
        <h3 className="font-bold text-slate-900">{isPublished ? 'Unpublish results' : 'Publish exam results'}</h3>
        <p className="mt-1 text-sm text-slate-600">
          {isPublished
            ? 'This hides the exam results from students until they are published again.'
            : 'Publish all subjects together. Students can see results after publication.'}
        </p>
      </div>
      {isPublished
        ? <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Why are you unpublishing these results? (at least 10 characters)
          <textarea name="transition_reason" required minLength={10} maxLength={2000} rows={2} className="rounded-lg border border-slate-300 px-3 py-2 font-normal" />
        </label>
        : publicationBlockers.length > 0
          ? <section role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-bold">A few subject sheets need attention first.</p>
            <p className="mt-1 text-xs">Complete the items shown beside each subject. Empty subject registers do not need marks.</p>
            <ul className="mt-3 space-y-2">
              {publicationBlockers.map((blocker) => <li key={blocker.assessmentId} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white p-2">
                <span><strong>{blocker.subjectName}:</strong> {blocker.issues.join(' · ')}</span>
                <Link href={blocker.marksheetHref} className="shrink-0 font-bold text-navy underline">Open subject sheet</Link>
              </li>)}
            </ul>
            {incompleteResultCount > 0 && <p className="mt-3 text-xs">After each subject has at least one approved mark, you can choose to publish while some students are still missing marks.</p>}
          </section>
          : incompleteResultCount > 0
            ? <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <p><strong>{incompleteResultCount} student-subject result(s)</strong> are still missing or awaiting approval.</p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="allow_incomplete"
                  checked={allowIncomplete}
                  onChange={(event) => setAllowIncomplete(event.target.checked)}
                  className="mt-1"
                />
                <span>Publish the approved results now and leave those results unpublished.</span>
              </label>
              {allowIncomplete && <label className="grid gap-1 text-xs font-semibold">
                Briefly explain why results are incomplete (at least 10 characters)
                <textarea name="transition_reason" required minLength={10} maxLength={2000} rows={2} className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-normal" />
              </label>}
            </div>
            : <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">All subject results are ready to publish.</p>}
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 sm:col-span-2">{state.success}</p>}
      <button type="submit" disabled={pending || publishBlocked} className="justify-self-start rounded-lg bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
        {pending ? 'Please wait…' : isPublished ? 'Unpublish results' : 'Publish all results'}
      </button>
    </form>
  );
}
