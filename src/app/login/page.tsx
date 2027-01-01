import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  BookOpenCheck,
  type LucideIcon,
} from 'lucide-react';
import RoleLoginForm from '@/components/auth/RoleLoginForm';
import SchoolLogo from '@/components/SchoolLogo';

export const metadata: Metadata = {
  title: 'Portal Access | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

const portals: Array<{ slug: string; label: string; description: string; icon: LucideIcon }> = [
  { slug: 'teacher', label: 'Teacher', description: 'Teaching, assessment and learner support.', icon: BookOpenCheck },
  { slug: 'student', label: 'Student', description: 'Learning resources and personal progress.', icon: GraduationCap },
];

export default async function PortalAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string; password?: string; error?: string }>;
}) {
  const params = await searchParams;
  if (params.recovery === '1') return <RoleLoginForm recovery />;

  const notice = params.password === 'updated'
    ? 'Your password has been updated. Sign in through the portal assigned to your account.'
    : params.error === 'inactive'
      ? 'This account is inactive. Contact a school administrator.'
      : params.error === 'profile'
        ? 'Your school account could not be verified. Contact an administrator.'
        : params.error === 'portal'
          ? 'Parent and guardian portal access has been retired. Contact the school office if you need help with your account.'
        : null;

  return (
    <main className="min-h-screen bg-[#eef2f5]">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.08fr)_minmax(420px,.92fr)]">
        <section className="portal-login-photo relative hidden min-h-screen overflow-hidden bg-navy text-white lg:flex lg:flex-col lg:justify-between">
          <div className="portal-login-shade absolute inset-0" />
          <div className="relative flex items-start p-10 xl:p-14">
            <Link href="/" className="inline-flex items-center gap-3">
              <SchoolLogo height={54} />
              <span>
                <span className="block text-lg font-extrabold tracking-wide">LETEA</span>
                <span className="block text-[9px] font-bold tracking-[.24em] text-slate-300">SENIOR SCHOOL</span>
              </span>
            </Link>
          </div>
          <div className="relative max-w-xl px-10 pb-16 xl:px-14 xl:pb-20">
            <p className="eyebrow text-amber-200">Welcome back</p>
            <h1 className="display-heading mt-5 text-5xl font-extrabold leading-[1.05] xl:text-6xl">Continue your school journey.</h1>
            <p className="mt-6 max-w-md text-base leading-8 text-slate-200">Choose the portal assigned to your role and access your school workspace securely.</p>
          </div>
        </section>

        <section className="relative flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:px-10 xl:px-14">
          <header className="flex items-center justify-between gap-4">
            <Link href="/" className="inline-flex items-center gap-2 text-navy lg:hidden">
              <SchoolLogo height={44} />
              <span>
                <span className="block text-sm font-extrabold tracking-wide">LETEA</span>
                <span className="block text-[8px] font-bold tracking-[.18em] text-slate-500">SENIOR SCHOOL</span>
              </span>
            </Link>
            <Link href="/" className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy shadow-sm transition hover:border-amber-400 hover:bg-amber-50">
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Back to school website</span>
              <span className="sm:hidden">Website</span>
            </Link>
          </header>

          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-10 lg:py-14">
            <p className="eyebrow text-amber-800">Secure portal access</p>
            <h1 className="display-heading mt-3 text-4xl font-extrabold leading-tight text-navy sm:text-5xl">Choose your portal</h1>
            <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600">Select your role to open the sign-in page for your LETEA school workspace.</p>

            {notice && <p role="status" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{notice}</p>}

            <div className="mt-8 grid gap-3">
              {portals.map(({ slug, label, description, icon: Icon }) => (
                <Link
                  key={slug}
                  href={`/login/${slug}`}
                  className="group grid grid-cols-[52px_1fr_auto] items-center gap-4 rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-[0_8px_24px_rgba(20,43,67,.06)] transition hover:border-amber-400 hover:bg-amber-50/30 sm:px-5"
                >
                  <span className="grid h-12 w-12 place-items-center rounded-lg bg-navy text-gold"><Icon size={21} /></span>
                  <span className="min-w-0">
                    <span className="block text-lg font-extrabold text-navy">{label}</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-600">{description}</span>
                  </span>
                  <span className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 text-navy transition group-hover:border-navy group-hover:bg-navy group-hover:text-white">
                    <ArrowRight size={17} aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>

            <p className="mt-8 text-sm text-slate-500">Need admissions information? <Link href="/admissions" className="font-bold text-navy underline underline-offset-4">Visit admissions</Link></p>
          </div>
        </section>
      </div>
    </main>
  );
}
