import Link from 'next/link';
import AdmissionsApplicationsTable from '@/components/admissions/AdmissionsApplicationsTable';
import type { AdmissionClassOption } from '@/components/live/AdmissionsProvisioningButton';
import { requireSchoolRole } from '@/lib/supabase/auth';

export default async function AdmissionsApplicationsView() {
  const { supabase } = await requireSchoolRole(['admissions_admin']);
  const [applicationsResult, classesResult, yearsResult] = await Promise.all([
    supabase
      .from('admission_applications')
      .select('id, application_number, applicant_name, guardian_name, guardian_email, guardian_phone, requested_class, academic_year, admission_number, status, account_provisioning_status, application_details, created_at')
      .order('created_at', { ascending: false })
      .limit(250),
    supabase.from('classes').select('id,name,grade_level,academic_year_id').in('grade_level', ['Grade 10', 'Grade 11', 'Grade 12']).order('name'),
    supabase.from('academic_years').select('id,name'),
  ]);
  if (applicationsResult.error || classesResult.error || yearsResult.error) {
    const error = applicationsResult.error ?? classesResult.error ?? yearsResult.error;
    return <main className="min-h-screen bg-mist p-6"><section role="alert" className="mx-auto max-w-5xl rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-800">Admissions could not be loaded: {error?.message ?? 'Unknown database error'}</section></main>;
  }

  const yearNameById = new Map((yearsResult.data ?? []).map((year) => [year.id, year.name]));
  const classOptions: AdmissionClassOption[] = (classesResult.data ?? []).map((classRow) => ({
    id: classRow.id,
    name: classRow.name,
    grade_level: classRow.grade_level,
    academic_year: yearNameById.get(classRow.academic_year_id) ?? null,
  }));
  return (
    <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px]">
        <header className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-800">Admissions Admin</p>
            <h1 className="mt-2 text-2xl font-extrabold text-navy">Admission applications</h1>
            <p className="mt-2 text-sm text-slate-600">Search and filter live submissions, make decisions and confirm class enrollment.</p>
          </div>
          <Link href="/admissions-admin" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy">Back</Link>
        </header>
        <AdmissionsApplicationsTable applications={applicationsResult.data ?? []} classOptions={classOptions} />
      </div>
    </main>
  );
}
