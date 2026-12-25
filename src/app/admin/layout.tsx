import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};
import PortalLayout from '@/components/layouts/PortalLayout';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { modulesForRole } from '@/lib/module-registry';

export default async function PrincipalLayout({ children }: { children: ReactNode }) {
  const { profile, supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const notifications = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null);
  return <PortalLayout title="Principal / School Admin" fullName={profile.full_name || 'School Principal'} unreadCount={notifications.error ? null : notifications.count ?? 0} modules={modulesForRole(profile.role)}>{children}</PortalLayout>;
}
