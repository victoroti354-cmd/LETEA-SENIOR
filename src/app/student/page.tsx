import type { Metadata } from 'next';
import PortalConfigurationNotice from '@/components/PortalConfigurationNotice';
import { LiveStudentPortal } from '@/components/live/LiveRolePortals';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Student Portal',
  robots: { index: false, follow: false },
};

export default async function StudentHome() {
  if (!supabaseConfigured) return <PortalConfigurationNotice portal="Student" />;
  return <LiveStudentPortal />;
}
