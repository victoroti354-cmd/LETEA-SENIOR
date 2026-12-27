import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import SchoolLogo from '@/components/SchoolLogo';

export const metadata: Metadata = {
  title: 'Private Access | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default function AccessPage() {
  return (
    <main className="min-h-screen bg-mist px-5 py-12 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3">
            <SchoolLogo height={48} />
            <span><span className="block font-extrabold tracking-wide text-navy">LETEA</span><span className="block text-[9px] font-bold tracking-[.2em] text-slate-500">SENIOR SCHOOL</span></span>
          </Link>
          <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy shadow-sm transition hover:border-amber-400 hover:bg-amber-50">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to school website
          </Link>
        </div>

        <section className="mx-auto mt-16 max-w-xl">
          <p className="eyebrow text-amber-800">Private administrator access</p>
          <h1 className="display-heading mt-3 text-4xl font-extrabold text-navy sm:text-5xl">Choose an access portal</h1>
          <article className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-navy text-gold">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-xl font-bold text-navy">Super Admin</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Manage school administration, accounts, academic records, and website content.</p>
            <Link href="/access/super-admin/login" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-navy px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800">
              Continue to login
            </Link>
          </article>
        </section>
      </div>
    </main>
  );
}