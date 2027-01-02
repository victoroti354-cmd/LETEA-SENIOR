import Link from 'next/link';
import {
  Activity,
  BookOpenCheck,
  Building2,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LockKeyhole,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { completeAdministratorRoles } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';

type ConfigurationState = 'ready' | 'attention' | 'unavailable';
type CountResult = { count: number | null; error: { message: string } | null };

type ConfigurationCard = {
  title: string;
  value: string;
  detail: string;
  href: string;
  icon: LucideIcon;
  state: ConfigurationState;
};

function countCard(
  title: string,
  result: CountResult,
  itemName: string,
  detail: string,
  href: string,
  icon: LucideIcon,
): ConfigurationCard {
  if (result.error) {
    return {
      title,
      value: 'Unavailable',
      detail: `Could not read ${itemName}: ${result.error.message}`,
      href,
      icon,
      state: 'unavailable',
    };
  }

  const count = result.count ?? 0;
  return {
    title,
    value: `${count} active`,
    detail: count ? detail : `No active ${itemName} are configured yet.`,
    href,
    icon,
    state: count ? 'ready' : 'attention',
  };
}

export default async function SystemAdminConfiguration() {
  const { supabase } = await requireSchoolRole([...completeAdministratorRoles], '/access/super-admin/login');
  const [
    websiteResult,
    yearsResult,
    termsResult,
    classesResult,
    subjectsResult,
    offeringsResult,
    gradingScalesResult,
  ] = await Promise.all([
    supabase.from('website_settings')
      .select('school_name,website_title')
      .eq('id', 1)
      .maybeSingle(),
    supabase.from('academic_years')
      .select('id,name,is_current,starts_on')
      .order('starts_on', { ascending: false }),
    supabase.from('terms')
      .select('id,name,academic_year_id,starts_on')
      .order('starts_on', { ascending: false }),
    supabase.from('classes').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('subjects').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('grade_subject_offerings').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('assessment_grading_scales').select('id', { count: 'exact', head: true }).eq('status', 'active'),
  ]);

  const currentYear = yearsResult.data?.find((year) => year.is_current);
  const currentYearTerms = currentYear
    ? (termsResult.data ?? []).filter((term) => term.academic_year_id === currentYear.id)
    : [];
  const schoolName = websiteResult.data?.school_name.trim();
  const cards: ConfigurationCard[] = [
    {
      title: 'School identity and website',
      value: websiteResult.error
        ? 'Unavailable'
        : schoolName || 'Needs setup',
      detail: websiteResult.error
        ? `Could not read school website settings: ${websiteResult.error.message}`
        : websiteResult.data?.website_title || 'Add the school name and website details.',
      href: '/system-admin/website-settings?return_to=configuration',
      icon: Building2,
      state: websiteResult.error ? 'unavailable' : schoolName ? 'ready' : 'attention',
    },
    {
      title: 'Academic year and terms',
      value: yearsResult.error
        ? 'Unavailable'
        : currentYear?.name ?? 'No current year',
      detail: yearsResult.error
        ? `Could not read academic years: ${yearsResult.error.message}`
        : termsResult.error
          ? `Could not read terms: ${termsResult.error.message}`
          : currentYear
            ? currentYearTerms.length
              ? `${currentYearTerms.length} terms configured: ${currentYearTerms.map((term) => term.name).join(', ')}`
              : 'No terms are configured for the current year.'
            : `${yearsResult.data?.length ?? 0} academic years available; none is marked current.`,
      href: '/system-admin/academic-years?return_to=configuration',
      icon: CalendarDays,
      state: yearsResult.error || termsResult.error
        ? 'unavailable'
        : currentYear && currentYearTerms.length
          ? 'ready'
          : 'attention',
    },
    countCard(
      'Classes and streams',
      classesResult,
      'classes',
      'Active classes available to school workflows.',
      '/system-admin/grades?return_to=configuration',
      GraduationCap,
    ),
    countCard(
      'Subject catalogue',
      subjectsResult,
      'subjects',
      'Active subjects in the school catalogue.',
      '/system-admin/subjects?return_to=configuration',
      BookOpenCheck,
    ),
    countCard(
      'Grade subject offerings',
      offeringsResult,
      'grade subject offerings',
      'Active subject offerings across configured grades and years.',
      '/system-admin/offerings?return_to=configuration',
      Settings2,
    ),
    countCard(
      'Assessment grading scales',
      gradingScalesResult,
      'grading scales',
      'Active scales available to academic assessment workflows.',
      '/system-admin/grading?return_to=configuration',
      ClipboardCheck,
    ),
  ];

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-[11px] font-bold uppercase tracking-[.18em] text-amber-800">System administration</p>
        <h1 className="mt-2 text-2xl font-extrabold text-navy sm:text-3xl">System configuration</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Review the school settings currently stored in the system and open the existing module that manages each area.
          This page is read-only; it does not create settings or change school records.
        </p>
      </header>

      <section aria-label="Current configuration" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ title, value, detail, href, icon: Icon, state }) => (
          <Link key={title} href={href} className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-amber-300 hover:shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-navy group-hover:bg-amber-50 group-hover:text-amber-800">
                <Icon size={19} />
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                state === 'ready'
                  ? 'bg-emerald-50 text-emerald-800'
                  : state === 'attention'
                    ? 'bg-amber-50 text-amber-900'
                    : 'bg-rose-50 text-rose-800'
              }`}>
                {state === 'ready' ? 'Configured' : state === 'attention' ? 'Needs attention' : 'Unavailable'}
              </span>
            </div>
            <h2 className="mt-4 font-bold text-slate-900">{title}</h2>
            <p className="mt-2 break-words text-lg font-extrabold text-navy">{value}</p>
            <p className="mt-2 min-h-10 text-sm leading-5 text-slate-600">{detail}</p>
            <span className="mt-4 inline-block text-xs font-bold text-navy underline">Open existing settings</span>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
        <div className="flex items-start gap-3">
          <Activity size={18} className="mt-0.5 shrink-0 text-blue-800" />
          <div>
            <h2 className="font-bold text-blue-950">Other protected administration areas</h2>
            <p className="mt-1 text-sm leading-6 text-blue-900">
              User access, security reviews, notices, and platform diagnostics remain in their existing role-protected modules.
              No database, RLS, or deployment settings are exposed here.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold">
              <Link className="text-blue-950 underline" href="/system-admin/security?return_to=configuration"><LockKeyhole className="mr-1 inline" size={14} />Security and audit</Link>
              <Link className="text-blue-950 underline" href="/system-admin/health?return_to=configuration">System health</Link>
              <Link className="text-blue-950 underline" href="/system-admin/announcements?return_to=configuration">School notices</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
