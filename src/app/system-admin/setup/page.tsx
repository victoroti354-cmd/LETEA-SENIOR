import type { Metadata } from 'next';
import Link from 'next/link';
import FirstSuperAdminSignupForm from '@/components/auth/FirstSuperAdminSignupForm';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import SchoolLogo from '@/components/SchoolLogo';

export const metadata: Metadata = {
  title: 'System Setup | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function FirstSuperAdminSetupPage() {
  let setupOpen: boolean | null = null;
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.SYSTEM_ADMIN_SETUP_SECRET) {
      throw new Error('System bootstrap is not configured.');
    }
    const admin = createSupabaseAdminClient();
    const { count, error } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'system_super_admin');
    if (!error && typeof count === 'number') setupOpen = count === 0;
  } catch {
    setupOpen = null;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-5 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-soft sm:p-10">
        <Link href="/" className="inline-flex items-center gap-3">
          <SchoolLogo height={48} />
          <span><span className="block font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.2em] text-slate-500">SENIOR SCHOOL</span></span>
        </Link>
        <p className="eyebrow mt-9 text-amber-800">One-time system setup</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">System Super Admin</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Create the initial technical administrator account. This setup is available only while no System Super Admin exists.</p>
        <FirstSuperAdminSignupForm setupOpen={setupOpen} />
      </section>
    </main>
  );
}
