import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import InitialPasswordChangeForm from '@/components/auth/InitialPasswordChangeForm';
import SchoolLogo from '@/components/SchoolLogo';
import { isSchoolRole, portalForRole } from '@/lib/school-domain';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Change Password | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default async function ChangePasswordPage() {
  const supabase = await createSupabaseServerClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect('/login');

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role, account_status, password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (error || !profile || !isSchoolRole(profile.role) || profile.account_status !== 'active') redirect('/login?error=inactive');
  const requiredChange = profile.password_change_required;

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-5 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-soft sm:p-10">
        <Link href="/" className="inline-flex items-center gap-3">
          <SchoolLogo height={48} />
          <span><span className="block font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.2em] text-slate-500">SENIOR SCHOOL</span></span>
        </Link>
        <p className="eyebrow mt-9 text-amber-800">Account security</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">Change your password</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{requiredChange
          ? 'Set a private password before opening your school portal.'
          : 'You can change your password whenever you need to. Confirm your current password to continue.'} You will be asked to sign in again when it is saved.</p>
        <InitialPasswordChangeForm requiredChange={requiredChange} />
        {!requiredChange && <Link href={portalForRole[profile.role]} className="mt-4 block text-center text-sm font-semibold text-navy underline">Return to your portal</Link>}
      </section>
    </main>
  );
}
