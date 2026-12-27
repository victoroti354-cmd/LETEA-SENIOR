import type { Metadata } from 'next';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { adminPortalRoles, type SchoolRole } from '@/lib/school-domain';
import { modulesForRole } from '@/lib/module-registry';
import PortalLayout from '@/components/layouts/PortalLayout';
import SystemAdminChrome from '@/components/admin/SystemAdminChrome';
import ProfileWorkspace from '@/components/profile/ProfileWorkspace';

export const metadata: Metadata = {
  title: 'My profile',
  robots: { index: false, follow: false },
};

const portalTitles: Record<SchoolRole, string> = {
  admin: 'School Admin',
  system_super_admin: 'System Admin',
  principal_admin: 'Principal',
  academics_admin: 'Academics',
  hod: 'Head of Department',
  finance_admin: 'Finance',
  admissions_admin: 'Admissions',
  deputy_principal: 'Deputy Principal',
  director_of_studies: 'Director of Studies',
  ict_admin: 'ICT Admin',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent / Guardian',
};

export default async function ProfilePage() {
  const { profile, supabase } = await requireSchoolRole([
    'admin',
    'system_super_admin',
    'principal_admin',
    'academics_admin',
    'hod',
    'finance_admin',
    'admissions_admin',
    'deputy_principal',
    'director_of_studies',
    'ict_admin',
    'teacher',
    'student',
    'parent',
  ]);
  const { count: unreadCount, error } = await supabase.from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profile.id)
    .is('read_at', null);
  const content = <ProfileWorkspace />;

  if (adminPortalRoles.some((role) => role === profile.role)) {
    return (
      <SystemAdminChrome
        fullName={profile.full_name || 'School Administrator'}
        unreadCount={error ? null : countOrZero(unreadCount)}
        systemStatus="connected"
        role={profile.role}
      >
        {content}
      </SystemAdminChrome>
    );
  }

  return (
    <PortalLayout
      title={portalTitles[profile.role]}
      fullName={profile.full_name || portalTitles[profile.role]}
      unreadCount={error ? null : countOrZero(unreadCount)}
      modules={modulesForRole(profile.role)}
      gradeFiltering={profile.role === 'teacher'}
    >
      {content}
    </PortalLayout>
  );
}

function countOrZero(count: number | null) {
  return count ?? 0;
}
