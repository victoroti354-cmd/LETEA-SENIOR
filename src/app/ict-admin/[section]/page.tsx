import LivePortalShell from '@/components/live/LivePortalShell';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import { MonitorCog, ShieldCheck, TicketCheck, Users } from 'lucide-react';

export default async function IctModulePage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const tableMap: Record<string, LiveTableName> = {
    assets: 'ict_assets',
    tickets: 'ict_support_tickets',
    users: 'profiles',
    security: 'notifications',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView role="ict_admin" title={`ICT · ${section.replaceAll('-', ' ')}`} table={table} backHref="/ict-admin" />;
  return <LivePortalShell role="ict_admin" title="ICT Admin" subtitle={`Module: ${section.replaceAll('-', ' ')}`} navigation={[
    { title: 'Overview', href: '/ict-admin' },
    { title: 'ICT assets', href: '/ict-admin/assets', icon: MonitorCog },
    { title: 'Support tickets', href: '/ict-admin/tickets', icon: TicketCheck },
    { title: 'User support', href: '/ict-admin/users', icon: Users },
    { title: 'Security status', href: '/ict-admin/security', icon: ShieldCheck },
  ]} metrics={[{ label: 'User profiles', table: 'profiles' }, { label: 'Learning materials', table: 'learning_materials' }, { label: 'Notifications', table: 'notifications' }]} />;
}
