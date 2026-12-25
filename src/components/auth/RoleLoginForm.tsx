'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import type { SchoolRole } from '@/lib/school-domain';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { supabaseConfigured } from '@/lib/supabase/config';
import SchoolLogo from '@/components/SchoolLogo';

type Props = {
  role?: SchoolRole;
  portalName?: string;
  recovery?: boolean;
  serverAuthConfigured?: boolean;
};

export default function RoleLoginForm({ role, portalName, recovery = false, serverAuthConfigured = false }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [recoverySession, setRecoverySession] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role === 'student' || role === 'parent') return;
    const savedEmail = window.localStorage.getItem('lettea.login.email');
    if (savedEmail) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEmail(savedEmail);
      setRememberEmail(true);
    }
  }, [role]);

  useEffect(() => {
    if (!recovery || !supabaseConfigured) return;
    const supabase = createSupabaseBrowserClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        setRecoverySession(true);
        setMessage('Choose a new password for your account.');
      }
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) setMessage('The password recovery session could not be verified. Request a new recovery email.');
      else if (data.session) {
        setRecoverySession(true);
        setMessage('Choose a new password for your account.');
      } else setMessage('Open the password recovery link from your email, or request a new recovery email.');
    });
    return () => subscription.unsubscribe();
  }, [recovery]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, identifier: email, password }),
      });
      const result = await response.json() as { destination?: string; error?: string };
      if (!response.ok || !result.destination) {
        setMessage(result.error ?? 'Sign-in failed. Check your account details and try again.');
        return;
      }
      if (rememberEmail && /\S+@\S+\.\S+/.test(email)) window.localStorage.setItem('lettea.login.email', email.trim());
      else window.localStorage.removeItem('lettea.login.email');
      router.replace(result.destination);
      router.refresh();
    } catch (signInError) {
      setMessage(signInError instanceof Error ? signInError.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login?recovery=1`,
      });
      if (error) throw error;
      setMessage('If an account exists for that email, a password recovery link has been sent.');
    } catch (recoveryError) {
      setMessage(recoveryError instanceof Error ? recoveryError.message : 'A recovery email could not be requested.');
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      setMessage('Use at least 12 characters with uppercase, lowercase, a number, and a symbol.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('The passwords do not match.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace('/login?password=updated');
      router.refresh();
    } catch (updateError) {
      setMessage(updateError instanceof Error ? updateError.message : 'The password could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  const heading = recovery
    ? recoverySession ? 'Choose a new password' : 'Recover your password'
    : `Sign in to ${portalName ?? 'your portal'}`;

  return (
    <main className="grid min-h-screen bg-mist lg:grid-cols-[1fr_.85fr]">
      <section className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_15%,rgba(215,173,89,.2),transparent_35%)]" />
        <Link href="/" className="relative inline-flex items-center gap-3">
          <SchoolLogo height={48} />
          <span><span className="block font-extrabold tracking-wide">LETEA</span><span className="block text-[9px] font-bold tracking-[.2em] text-slate-300">SENIOR SCHOOL</span></span>
        </Link>
        <div className="relative max-w-xl">
          <p className="eyebrow text-amber-200">Secure school access</p>
          <h1 className="display-heading mt-5 text-5xl font-extrabold leading-tight">{portalName ?? 'School community'} portal.</h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-slate-200">Your portal is available only to an active account with the matching school role.</p>
        </div>
        <p className="relative text-xs text-slate-400">LETEA SENIOR SCHOOL</p>
      </section>

      <section className="grid place-items-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-soft sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/login" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-navy"><ArrowLeft size={16} /> Portal access</Link>
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-navy hover:text-amber-800"><ArrowLeft size={16} /> School website</Link>
          </div>
          <div className="mt-9">
            <SchoolLogo height={58} />
            <p className="eyebrow mt-6 text-amber-800">{recovery ? 'Account security' : portalName}</p>
            <h2 className="mt-2 text-3xl font-extrabold text-navy">{heading}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {recovery
                ? recoverySession ? 'Set a new password for your school account.' : 'Enter your school email to request a secure recovery link.'
                : role === 'student'
                    ? 'For first sign-in, use your admission number as both username and temporary password. You will be asked to create a private password immediately.'
                  : 'Use your assigned username for first access or registered email for later sign-ins.'}
            </p>
          </div>

          {!supabaseConfigured || (!recovery && !serverAuthConfigured) ? (
            <p role="alert" className="mt-7 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
              {!supabaseConfigured
                ? 'Supabase authentication is not configured. Sign-in is disabled; demo access cannot be used to enter a school portal.'
                : 'Server-side school account resolution is not configured. Ask the administrator to configure the service-role secret before sign-in.'}
            </p>
          ) : recovery && recoverySession ? (
            <form onSubmit={updatePassword} className="mt-7 space-y-4">
              <PasswordField id="new-password" label="New password" value={password} onChange={setPassword} visible={showPassword} toggle={() => setShowPassword(!showPassword)} newPassword />
              <PasswordField id="confirm-password" label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} visible={showPassword} toggle={() => setShowPassword(!showPassword)} newPassword />
              <p className="text-xs leading-5 text-slate-500">Use at least 12 characters with uppercase, lowercase, a number, and a symbol.</p>
              <SubmitButton busy={busy} idleText="Update password" busyText="Updating password…" />
              {message && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{message}</p>}
            </form>
          ) : recovery ? (
            <form onSubmit={requestPasswordRecovery} className="mt-7 space-y-4">
              <EmailField email={email} setEmail={setEmail} />
              <SubmitButton busy={busy} idleText="Send recovery link" busyText="Sending recovery email…" />
              {message && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{message}</p>}
            </form>
          ) : (
            <form onSubmit={signIn} className="mt-7 space-y-4">
              <IdentifierField role={role} identifier={email} setIdentifier={setEmail} />
              <PasswordField id="password" label="Password" value={password} onChange={setPassword} visible={showPassword} toggle={() => setShowPassword(!showPassword)} />
              {role !== 'student' && role !== 'parent' && <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={rememberEmail} onChange={(event) => setRememberEmail(event.target.checked)} className="h-4 w-4 accent-amber-700" />
                Remember my email on this device
              </label>}
              <SubmitButton busy={busy} idleText="Sign in securely" busyText="Signing in…" />
              {message && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{message}</p>}
              {role !== 'student' && role !== 'parent'
                ? <Link href="/login?recovery=1" className="block w-full text-center text-sm font-semibold text-navy underline underline-offset-2">Forgot password?</Link>
                :                 <p className="text-center text-xs leading-5 text-slate-500">Lost your password? Ask Admissions or the System Super Admin to reset it to your admission number. You will create a new password at next sign-in.</p>}
            </form>
          )}

          {!recovery && role && <AccountCreationLink role={role} />}

          <div className="mt-7 flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <ShieldCheck size={19} className="mt-0.5 shrink-0 text-emerald-700" />
            <p className="text-xs leading-5 text-slate-600">Your account role and access are verified from the protected school profile. Choosing this portal does not grant or change permissions.</p>
          </div>
        </div>
      </section>
    </main>
  );
}

function AccountCreationLink({ role }: { role: SchoolRole }) {
  const action = role === 'student'
    ? {
      href: '/admissions',
      label: 'New to LETEA? Apply for admission',
      detail: 'Student accounts are activated only after an authorised school record exists.',
    }
    : role === 'parent'
      ? {
        href: '/contact',
        label: 'Need a guardian account? Request verification',
        detail: 'Admissions must verify your identity and learner link before portal access.',
      }
      : role === 'system_super_admin'
        ? {
          href: '/system-admin/setup',
          label: 'Initial system setup',
          detail: 'One-time setup is available only before the first Super Admin account exists.',
        }
      : {
        href: '/contact',
        label: 'Need a school account?',
        detail: 'School accounts are created by a Super Admin or another authorized administrator.',
      };

  return (
    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
      <p className="text-sm font-semibold text-slate-700">Need an account?</p>
      <Link href={action.href} className="mt-1 inline-block text-sm font-bold text-navy underline underline-offset-2">
        {action.label}
      </Link>
      <p className="mt-2 text-xs leading-5 text-slate-600">{action.detail}</p>
    </div>
  );
}

function EmailField({ email, setEmail }: { email: string; setEmail: (value: string) => void }) {
  return (
    <div>
      <label htmlFor="email" className="block text-sm font-semibold text-slate-700">School email</label>
      <input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
    </div>
  );
}

function IdentifierField({ role, identifier, setIdentifier }: { role?: SchoolRole; identifier: string; setIdentifier: (value: string) => void }) {
  const learnerOrGuardian = role === 'student' || role === 'parent';
  return (
    <div>
      <label htmlFor="login-identifier" className="block text-sm font-semibold text-slate-700">{learnerOrGuardian ? 'Admission number' : 'Email or assigned username'}</label>
      <input id="login-identifier" type="text" autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  toggle,
  newPassword = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  toggle: () => void;
  newPassword?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">{label}</label>
      <div className="relative mt-2">
        <input id={id} type={visible ? 'text' : 'password'} autoComplete={newPassword ? 'new-password' : 'current-password'} minLength={newPassword ? 12 : undefined} required value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-12 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10" />
        <button type="button" onClick={toggle} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500">
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

function SubmitButton({ busy, idleText, busyText }: { busy: boolean; idleText: string; busyText: string }) {
  return (
    <button type="submit" disabled={busy} className="w-full rounded-xl bg-navy px-5 py-3.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
      {busy ? busyText : idleText}
    </button>
  );
}
