import type { Metadata } from 'next';
import Link from 'next/link';
import AdmissionsOverview from '@/components/admissions/AdmissionsOverview';
import SystemAcademicOverview from '@/components/admin/SystemAcademicOverview';
import SystemAdminOverview from '@/components/admin/SystemAdminOverview';
import { adminPortalRoles, completeAdministratorRoles } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';

export const metadata: Metadata = {
  title: 'Overview',
  robots: { index: false, follow: false },
};

export default async function SystemAdminPage() {
  const { profile } = await requireSchoolRole([...adminPortalRoles], '/access/super-admin/login');
  if (completeAdministratorRoles.includes(profile.role)) return <SystemAdminOverview />;
  if (profile.role === 'academics_admin') return <SystemAcademicOverview gradeLevel="Grade 10" role="academics_admin" />;
  if (profile.role === 'admissions_admin' || profile.role === 'admin') {
    return <AdmissionsOverview role={profile.role} />;
  }

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Consolidated administration</p>
      <h2 className="mt-2 text-2xl font-extrabold text-navy">Your account is in the Super Admin portal</h2>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        Your existing account role ({profile.role.replaceAll('_', ' ')}) has been preserved. This role no longer has a separate portal. Ask a Super Admin to update your access if you need student or academic management tools.
      </p>
      <Link href="/change-password" className="mt-5 inline-flex rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-navy">Manage password</Link>
    </section>
  );
}
