'use client';

import { reviewMarkAmendment } from '@/app/academics-admin/actions';

export default function ReviewMarkAmendmentForm({
  id,
  decision,
  label,
  voidRequest,
}: {
  id: string;
  decision: 'approved' | 'rejected';
  label: string;
  voidRequest: boolean;
}) {
  const actionText = voidRequest ? 'void this published mark' : 'review this published-mark correction';
  return (
    <form
      action={reviewMarkAmendment}
      onSubmit={(event) => {
        if (!window.confirm(`Are you sure you want to ${decision === 'approved' ? actionText : 'reject this request'}?`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="amendment_id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <button className={`rounded-lg px-3 py-2 text-xs font-bold text-white ${decision === 'approved' ? 'bg-emerald-700' : 'bg-rose-700'}`}>
        {label}
      </button>
    </form>
  );
}
