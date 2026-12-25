import type { Metadata } from 'next';
import AdminPortal from '@/components/admin/AdminPortal';
import LiveAdminPortal from '@/components/admin/LiveAdminPortal';
import PortalGate from '@/components/PortalGate';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Administrator Portal',
  robots: { index: false, follow: false },
};

export default async function AdminHome() {
  if (supabaseConfigured) return <LiveAdminPortal />;
  return <PortalGate role="principal_admin" title="Principal / School Admin"><AdminPortal /></PortalGate>;
}
