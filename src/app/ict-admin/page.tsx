import type { Metadata } from 'next';
import LivePortalShell from '@/components/live/LivePortalShell';
import { MonitorCog, ShieldCheck, TicketCheck, Users } from 'lucide-react';

export const metadata: Metadata = {
  title: 'ICT Admin',
  robots: { index: false, follow: false },
};

export default function IctAdminPage() {
  return (
    <LivePortalShell
      role="ict_admin"
      title="ICT Admin"
      subtitle="Technical support, device records, software licences and authorised account assistance."
      navigation={[
        { title: 'Overview', href: '/ict-admin' },
        { title: 'ICT assets', href: '/ict-admin/assets', icon: MonitorCog },
        { title: 'Support tickets', href: '/ict-admin/tickets', icon: TicketCheck },
        { title: 'User support', href: '/ict-admin/users', icon: Users },
        { title: 'Security status', href: '/ict-admin/security', icon: ShieldCheck },
      ]}
      metrics={[
        { label: 'User profiles', table: 'profiles' },
        { label: 'Learning materials', table: 'learning_materials' },
        { label: 'Notifications', table: 'notifications' },
      ]}
    />
  );
}
