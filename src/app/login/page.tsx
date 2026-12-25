import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowLeft,
  GraduationCap,
  ShieldCheck,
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
  { slug: 'super-admin', label: 'Super Admin', description: 'Manage students, staff, subjects, examinations and learning.', icon: ShieldCheck },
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
    <main className="min-h-screen bg-mist px-5 py-12 sm:px-8">
      <div className="mx-auto max-w-6xl">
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
        <div className="mt-12 max-w-2xl">
          <p className="eyebrow text-amber-800">Secure portal access</p>
          <h1 className="display-heading mt-3 text-4xl font-extrabold text-navy sm:text-5xl">Choose your school portal</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600">Super Admin, Teacher and Student access one shared school system. Existing administrative accounts are routed to Super Admin according to their assigned permissions.</p>
        </div>
        {notice && <p role="status" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{notice}</p>}
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {portals.map(({ slug, label, description, icon: Icon }) => (
            <Link key={slug} href={`/login/${slug}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy text-gold"><Icon size={20} /></span>
              <h2 className="mt-4 text-lg font-bold text-navy">{label}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
              <span className="mt-5 inline-block text-sm font-bold text-amber-800 group-hover:underline">Open sign-in</span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-slate-500">Need admissions information? <Link href="/admissions" className="font-bold text-navy underline underline-offset-2">Visit admissions</Link></p>
      </div>
    </main>
  );
}
