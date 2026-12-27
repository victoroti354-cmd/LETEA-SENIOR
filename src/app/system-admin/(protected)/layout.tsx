import type { ReactNode } from 'react';
import { requireSchoolRole } from '@/lib/supabase/auth';
import { adminPortalRoles } from '@/lib/school-domain';
import SystemAdminChrome from '@/components/admin/SystemAdminChrome';

export const metadata = {
  title: { default: 'System Control Centre | LETEA SENIOR SCHOOL', template: '%s | System Control Centre' },
  robots: { index: false, follow: false },
};

export default async function ProtectedSystemAdminLayout({ children }: { children: ReactNode }) {
  const { profile, supabase } = await requireSchoolRole([...adminPortalRoles], '/access/super-admin/login');
  const [{ count: unreadCount, error: notificationError }, { error: connectionError }] = await Promise.all([
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('profile_id', profile.id).is('read_at', null),
    supabase.from('profiles').select('id').eq('id', profile.id).maybeSingle(),
  ]);
  return (
    <SystemAdminChrome
      fullName={profile.full_name || 'System Super Admin'}
      unreadCount={notificationError ? null : unreadCount ?? 0}
      systemStatus={connectionError ? 'unavailable' : 'connected'}
      role={profile.role}
    >
      {children}
    </SystemAdminChrome>
  );
}
