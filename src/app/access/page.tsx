import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, BookOpenCheck, Globe2, ShieldCheck, Users } from 'lucide-react';
import SchoolLogo from '@/components/SchoolLogo';

export const metadata: Metadata = {
  title: 'Private Access | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default function AccessPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-mist px-5 py-7 sm:px-8 sm:py-9">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[660px] bg-gradient-to-br from-navy via-[#18334f] to-[#244764]" />
      <div aria-hidden="true" className="absolute -right-32 top-12 h-80 w-80 rounded-full border border-white/10 sm:right-8 sm:top-4" />
      <div aria-hidden="true" className="absolute -right-20 top-24 h-56 w-56 rounded-full border border-gold/20 sm:right-20 sm:top-16" />

      <div className="relative mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3">
            <SchoolLogo height={48} />
            <span>
              <span className="block font-extrabold tracking-wide text-white">LETEA</span>
              <span className="block text-[9px] font-bold tracking-[.2em] text-slate-300">SENIOR SCHOOL</span>
            </span>
          </Link>
          <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:border-gold/70 hover:bg-white/15">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to school website
          </Link>
        </header>

        <section className="mx-auto mt-14 grid max-w-5xl items-center gap-10 pb-8 sm:mt-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
          <div className="max-w-xl text-white">
            <p className="eyebrow text-gold">Private administrator access</p>
            <h1 className="display-heading mt-4 text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">
              School leadership, all in one place.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-200">
              Secure tools for the people responsible for LETEA Senior School&apos;s day-to-day operations.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-100">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-gold"><Users size={17} aria-hidden="true" /></span>
                Accounts and access
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-100">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-gold"><BookOpenCheck size={17} aria-hidden="true" /></span>
                Academic operations
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-100">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-gold"><Globe2 size={17} aria-hidden="true" /></span>
                School website
              </li>
            </ul>
          </div>

          <article className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 shadow-2xl shadow-navy/20 sm:p-9">
            <div className="absolute inset-x-0 top-0 h-1 bg-gold" />
            <div className="flex items-start justify-between gap-4">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-navy text-gold">
                <ShieldCheck size={26} aria-hidden="true" />
              </span>
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Secure portal
              </span>
            </div>
            <p className="mt-8 text-xs font-bold uppercase tracking-[.16em] text-amber-800">Administrator sign in</p>
            <h2 className="display-heading mt-2 text-3xl font-extrabold text-navy">Super Admin</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Manage school administration, accounts, academic records, and website content.
            </p>
            <Link href="/access/super-admin/login" className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white transition hover:bg-[#244764] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 sm:w-auto">
              Continue to Super Admin login
              <ArrowLeft className="rotate-180" size={16} aria-hidden="true" />
            </Link>
            <div className="mt-7 border-t border-slate-100 pt-5">
              <p className="text-xs leading-5 text-slate-500">For authorized administrator accounts only. Your existing role permissions remain in effect after sign in.</p>
            </div>
          </article>
        </section>

        <footer className="relative mt-5 border-t border-slate-200/80 pt-5 text-center text-xs text-slate-500">
          LETEA Senior School · Private administration portal
        </footer>
      </div>
    </main>
  );
}