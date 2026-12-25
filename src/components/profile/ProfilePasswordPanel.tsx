'use client';

import { useState } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import InitialPasswordChangeForm from '@/components/auth/InitialPasswordChangeForm';

export default function ProfilePasswordPanel() {
  const [open, setOpen] = useState(false);

  return (
    <div className="ml-auto">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-2 rounded-lg border border-white/40 px-3 py-2 text-sm font-bold text-white hover:bg-white/10"
      >
        {open ? <X size={16} /> : <LockKeyhole size={16} />}
        {open ? 'Close password form' : 'Change password'}
      </button>
      {open && (
        <section className="mt-4 w-full rounded-xl bg-white p-4 text-slate-800 shadow-lg sm:w-[min(28rem,calc(100vw-3rem))]">
          <h2 className="font-bold text-slate-900">Update your password</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">Confirm your current password, then choose a new password. You will need to sign in again after it is saved.</p>
          <InitialPasswordChangeForm requiredChange={false} />
        </section>
      )}
    </div>
  );
}
