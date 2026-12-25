import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true } };
import PortalLayout from '@/components/layouts/PortalLayout';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { academicModulesForRole } from '@/lib/module-registry';

export default async function AcademicsLayout({ children }: { children: ReactNode }) {
  const { profile, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const notifications = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null);
  return <PortalLayout title="Academic Management" fullName={profile.full_name || 'Academic Administrator'} unreadCount={notifications.error ? null : notifications.count ?? 0} modules={academicModulesForRole(profile.role)} gradeFiltering systemAdminHref={profile.role === 'system_super_admin' ? '/system-admin' : undefined}>{children}</PortalLayout>;
}
