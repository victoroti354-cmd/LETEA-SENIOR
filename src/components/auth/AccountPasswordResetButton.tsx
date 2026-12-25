'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type AccountRole = 'student' | 'teacher';

export default function AccountPasswordResetButton({
  profileId,
  accountRole,
  accountName,
  disabled = false,
  onReset,
}: {
  profileId: string;
  accountRole: AccountRole;
  accountName: string;
  disabled?: boolean;
  onReset?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');

  async function resetPassword() {
    if (!window.confirm(`Reset the password for ${accountName}? The account will require a new private password at next sign-in.`)) return;
    setBusy(true);
    setError('');
    setTemporaryPassword('');
    try {
      const response = await fetch('/api/system-admin/users/reset-password', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId }),
      });
      const result = await response.json() as { error?: string; temporaryPassword?: string };
      if (!response.ok || !result.temporaryPassword) {
        setError(result.error ?? 'The password could not be reset.');
        return;
      }
      setTemporaryPassword(result.temporaryPassword);
      onReset?.();
      router.refresh();
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'The password could not be reset.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => void resetPassword()}
        className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-50"
      >
        {busy ? 'Resetting…' : accountRole === 'student' ? 'Reset to admission number' : 'Issue temporary password'}
      </button>
      {temporaryPassword && <p role="status" className="max-w-64 break-words rounded-lg bg-amber-50 p-2 text-xs text-amber-950">
        Temporary password: <code className="font-bold">{temporaryPassword}</code>. Share privately; change it at next sign-in.
      </p>}
      {error && <p role="alert" className="max-w-64 text-xs text-rose-700">{error}</p>}
    </div>
  );
}
