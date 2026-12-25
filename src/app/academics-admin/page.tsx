import type { Metadata } from 'next';
import AcademicDashboard from '@/components/academics/AcademicDashboard';
import { requireSchoolRole } from '@/lib/supabase/auth';

export const metadata: Metadata = {
  title: 'Academics Admin',
  robots: { index: false, follow: false },
};

export default async function AcademicsAdminPage({ searchParams }: { searchParams: Promise<{ grade?: string | string[] }> }) {
  const { profile } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const role: 'academics_admin' | 'system_super_admin' = profile.role === 'system_super_admin'
    ? 'system_super_admin'
    : 'academics_admin';
  const search = await searchParams;
  const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
  return <AcademicDashboard gradeLevel={grade || 'Grade 10'} role={role} />;
}
