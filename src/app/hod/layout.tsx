import type { ReactNode } from 'react';
import PortalLayout from '@/components/layouts/PortalLayout';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { modulesForRole } from '@/lib/module-registry';

export default async function HodLayout({ children }: { children: ReactNode }) {
  const { profile, supabase } = await requireSchoolRole(['hod']);
  const notifications = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null);
  return <PortalLayout title="Departments / HOD" fullName={profile.full_name || 'Head of Department'} unreadCount={notifications.error ? null : notifications.count ?? 0} modules={modulesForRole(profile.role)}>{children}</PortalLayout>;
}
