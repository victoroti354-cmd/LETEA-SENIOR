import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};
import PortalLayout from '@/components/layouts/PortalLayout';
import PortalConfigurationNotice from '@/components/PortalConfigurationNotice';
import { supabaseConfigured } from '@/lib/supabase/config';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { modulesForRole } from '@/lib/module-registry';

export default async function TeacherLayout({ children }: { children: ReactNode }) {
  if (!supabaseConfigured) return <PortalConfigurationNotice portal="Teacher" />;
  const { profile, supabase } = await requireSchoolRole(['teacher']);
  const notifications = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null);
  return <PortalLayout title="Teacher" fullName={profile.full_name || 'Teacher'} unreadCount={notifications.error ? null : notifications.count ?? 0} modules={modulesForRole(profile.role)} gradeFiltering>{children}</PortalLayout>;
}
