import type { ReactNode } from 'react';
import Link from 'next/link';
import SignOutButton from '@/components/SignOutButton';
import { supabaseConfigIncomplete, supabaseConfigured } from '@/lib/supabase/config';
import { requireSchoolRole } from '@/lib/supabase/auth';
import type { SchoolRole } from '@/lib/school-domain';

export default async function PortalGate({
  role,
  title,
  children,
}: {
  role: SchoolRole;
  title: string;
  children: ReactNode;
}) {
  if (supabaseConfigured) {
    await requireSchoolRole([role]);
    return (
      <main className="grid min-h-screen place-items-center bg-mist px-5 py-12">
        <section className="w-full max-w-xl rounded-3xl border border-amber-200 bg-white p-8 shadow-soft sm:p-10">
          <p className="eyebrow text-amber-800">Authenticated {title.toLowerCase()} portal</p>
          <h1 className="mt-3 text-2xl font-extrabold text-navy">Live portal data is not connected yet.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600">Your account is authenticated and its database role is verified. This workspace is still backed by fictional browser demo records, so it is disabled here until its data services are connected and tested.</p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link href="/" className="text-sm font-bold text-navy underline underline-offset-4">Return to public website</Link>
            <SignOutButton className="rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800">Sign out</SignOutButton>
          </div>
        </section>
      </main>
    );
  }

  if (supabaseConfigIncomplete) {
    return (
      <main className="grid min-h-screen place-items-center bg-mist px-5 py-12">
        <section role="alert" className="w-full max-w-xl rounded-3xl border border-amber-200 bg-white p-8 shadow-soft sm:p-10">
          <h1 className="text-2xl font-extrabold text-navy">Portal configuration is incomplete.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600">Secure access is disabled until both the Supabase project URL and publishable key are configured.</p>
        </section>
      </main>
    );
  }

  return children;
}
