import type { Metadata } from 'next';
import ParentPortal from '@/components/parent/ParentPortal';
import PortalGate from '@/components/PortalGate';
import { LiveParentPortal } from '@/components/live/LiveRolePortals';
import { supabaseConfigured } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Parent portal',
  robots: { index: false, follow: false },
};

export default async function ParentPage() {
  if (supabaseConfigured) return <LiveParentPortal />;
  return <PortalGate role="parent" title="Parent"><ParentPortal /></PortalGate>;
}
