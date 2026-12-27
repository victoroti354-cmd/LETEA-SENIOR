import type { Metadata } from 'next';
import RoleLoginForm from '@/components/auth/RoleLoginForm';

export const metadata: Metadata = {
  title: 'System Admin Sign In | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default function PrivateSuperAdminLoginPage() {
  return <RoleLoginForm
    role="system_super_admin"
    portalName="Super Admin"
    serverAuthConfigured={Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)}
  />;
}