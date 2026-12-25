'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSchoolRole, portalForRole, type SchoolRole } from '@/lib/school-domain';

const staffInvitationRoles: SchoolRole[] = [
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'ict_admin',
  'teacher',
];

function isStaffInvitationRole(role: unknown): role is SchoolRole {
  return staffInvitationRoles.some((staffRole) => staffRole === role);
}

export default function AcceptSchoolInvitationPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-mist"><p className="text-sm text-slate-600">Opening secure invitation…</p></main>}>
      <AcceptSchoolInvitationContent />
    </Suspense>
  );
}

function AcceptSchoolInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get('token_hash');
  const tokenType = searchParams.get('type');
  const authorizationCode = searchParams.get('code');
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const invitationVerification = useRef<{
    supabase: ReturnType<typeof createSupabaseBrowserClient>;
    promise: Promise<string>;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!invitationVerification.current) {
      const supabase = createSupabaseBrowserClient();
      invitationVerification.current = {
        supabase,
        promise: verifyInvitationSession(supabase, tokenHash, tokenType, authorizationCode),
      };
    }
    const { supabase, promise } = invitationVerification.current;
    async function verifyInvitation() {
      try {
        const invitedUserId = await promise;
        if (!active) return;
        const profile = await waitForActiveStaffProfile(supabase, invitedUserId, () => active);
        if (!active) return;
        if (!profile) {
          await rejectInvitationSession(supabase, 'This invitation has no active, authorised school role. Contact the administrator who invited you.');
        }
        setVerified(true);
      } catch (verificationError) {
        if (active) setError(verificationError instanceof Error ? verificationError.message : 'The invitation could not be verified.');
      }
    }
    void verifyInvitation();
    return () => { active = false; };
  }, [authorizationCode, tokenHash, tokenType]);

  async function setInitialPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error('The invitation session has expired. Ask the administrator to send a new invitation.');
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', userData.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!profile || !isSchoolRole(profile.role) || !isStaffInvitationRole(profile.role) || !profile.is_active) {
        await rejectInvitationSession(supabase, 'Your staff account is not active or authorised. Contact the administrator.');
        return;
      }

      router.replace(portalForRole[profile.role]);
      router.refresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'The account password could not be set.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-5 py-12">
      <section className="w-full max-w-lg rounded-3xl bg-white p-7 shadow-soft sm:p-9">
        <Link href="/login" className="text-sm font-bold text-slate-600 underline">Portal access</Link>
        <p className="eyebrow mt-8 text-amber-800">School account invitation</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">Activate your account</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">This page accepts verified Supabase staff invitations. Account role and activation status come from the school profile; they cannot be selected here.</p>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">{error}</p>}
        {!verified && !error && <p role="status" className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">Verifying invitation…</p>}
        {verified && (
          <form onSubmit={setInitialPassword} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold text-slate-700">Create password
              <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Confirm password
              <input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-navy px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Activating account…' : 'Set password and continue'}</button>
          </form>
        )}
      </section>
    </main>
  );
}

async function verifyInvitationSession(
  supabase: ReturnType<typeof createSupabaseBrowserClient>,
  tokenHash: string | null,
  tokenType: string | null,
  authorizationCode: string | null,
): Promise<string> {
  const callbackHash = new URLSearchParams(window.location.hash.slice(1));
  if ((tokenType || callbackHash.get('type')) !== 'invite') {
    throw new Error('This invitation link is missing or is not a valid staff invitation.');
  }

  let invitedUserId: string;
  if (tokenHash) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'invite' });
    if (error) throw error;
    if (!data.user) throw new Error('The invitation could not be linked to a school account.');
    invitedUserId = data.user.id;
  } else if (authorizationCode) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(authorizationCode);
    if (error) throw error;
    if (!data.user) throw new Error('The invitation could not be linked to a school account.');
    invitedUserId = data.user.id;
  } else if (callbackHash.has('access_token') && callbackHash.has('refresh_token')) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('The invitation session could not be established.');
    invitedUserId = data.session.user.id;
  } else {
    throw new Error('This invitation link is missing its verification details.');
  }

  const { data: verifiedUser, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!verifiedUser.user || verifiedUser.user.id !== invitedUserId) {
    throw new Error('The invitation could not be linked to a school account.');
  }
  window.history.replaceState({}, document.title, window.location.pathname);
  return invitedUserId;
}

async function waitForActiveStaffProfile(
  supabase: ReturnType<typeof createSupabaseBrowserClient>,
  userId: string,
  shouldContinue: () => boolean,
) {
  for (let attempt = 0; attempt < 8 && shouldContinue(); attempt += 1) {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .maybeSingle();
    if (profileError) throw new Error(`The invited school profile could not be verified: ${profileError.message}`);
    if (profile && isSchoolRole(profile.role) && isStaffInvitationRole(profile.role) && profile.is_active) return profile;
    if (attempt < 7) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return null;
}

async function rejectInvitationSession(
  supabase: ReturnType<typeof createSupabaseBrowserClient>,
  message: string,
): Promise<never> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(`${message} Sign-out also failed: ${error.message}`);
  throw new Error(message);
}
