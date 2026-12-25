import type { Metadata } from 'next';
import LivePortalShell from '@/components/live/LivePortalShell';
import { BookOpenCheck, CalendarCheck, ClipboardList, HeartHandshake, ShieldAlert } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Deputy Principal',
  robots: { index: false, follow: false },
};

export default function DeputyPrincipalPage() {
  return (
    <LivePortalShell
      role="deputy_principal"
      title="Deputy Principal"
      subtitle="Daily operations, attendance oversight, discipline, welfare and delegated approvals."
      navigation={[
        { title: 'Overview', href: '/deputy-principal' },
        { title: 'My teaching', href: '/deputy-principal/teaching', icon: BookOpenCheck },
        { title: 'Attendance', href: '/deputy-principal/attendance', icon: CalendarCheck },
        { title: 'Discipline', href: '/deputy-principal/discipline', icon: ShieldAlert },
        { title: 'Welfare', href: '/deputy-principal/welfare', icon: HeartHandshake },
        { title: 'Operations', href: '/deputy-principal/operations', icon: ClipboardList },
      ]}
      metrics={[
        { label: 'Attendance records', table: 'attendance' },
        { label: 'Students', table: 'students' },
        { label: 'Events', table: 'events' },
      ]}
    />
  );
}
