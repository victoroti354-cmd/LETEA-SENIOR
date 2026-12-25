import { redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { portalForRole, type SchoolRole } from '@/lib/school-domain';

const notificationRoles: SchoolRole[] = [
  'admin',
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'ict_admin',
  'teacher',
  'student',
  'parent',
];

export default async function NotificationsPage() {
  const { profile } = await requireSchoolRole(notificationRoles);
  redirect(portalForRole[profile.role]);
}
