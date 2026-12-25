import type { ReactNode } from 'react';
import PortalLayout from '@/components/layouts/PortalLayout';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { modulesForRole } from '@/lib/module-registry';

export default async function ParentLayout({ children }: { children: ReactNode }) {
  const { profile, supabase } = await requireSchoolRole(['parent']);
  const notifications = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null);
  return <PortalLayout title="Parent / Guardian" fullName={profile.full_name || 'Parent / Guardian'} unreadCount={notifications.error ? null : notifications.count ?? 0} modules={modulesForRole(profile.role)}>{children}</PortalLayout>;
}
