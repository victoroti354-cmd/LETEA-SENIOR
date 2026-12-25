import type { Metadata } from 'next';
import PortalConfigurationNotice from '@/components/PortalConfigurationNotice';
import { supabaseConfigured } from '@/lib/supabase/config';
import TeacherAcademicDashboard from '@/components/academics/TeacherAcademicDashboard';

export const metadata: Metadata = {
  title: 'Teacher Portal',
  robots: { index: false, follow: false },
};

export default async function TeacherHome({ searchParams }: { searchParams: Promise<{ grade?: string | string[] }> }) {
  if (!supabaseConfigured) return <PortalConfigurationNotice portal="Teacher" />;
  const search = await searchParams;
  const grade = Array.isArray(search.grade) ? search.grade[0] : search.grade;
  return <TeacherAcademicDashboard gradeLevel={grade || 'Grade 10'} />;
}
