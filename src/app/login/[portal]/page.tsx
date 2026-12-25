import { notFound } from 'next/navigation';
import RoleLoginForm from '@/components/auth/RoleLoginForm';
import type { SchoolRole } from '@/lib/school-domain';

const portalBySlug: Record<string, { role: SchoolRole; name: string }> = {
  'super-admin': { role: 'system_super_admin', name: 'Super Admin' },
  teacher: { role: 'teacher', name: 'Teacher' },
  student: { role: 'student', name: 'Student' },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ portal: string }>;
}) {
  const { portal } = await params;
  const name = portalBySlug[portal]?.name ?? 'School portal';
  return {
    title: `${name} Sign In | LETEA SENIOR SCHOOL`,
    robots: { index: false, follow: false },
  };
}

export default async function DedicatedPortalLoginPage({
  params,
}: {
  params: Promise<{ portal: string }>;
}) {
  const { portal } = await params;
  const config = portalBySlug[portal];
  if (!config) notFound();

  return <RoleLoginForm
    role={config.role}
    portalName={config.name}
    serverAuthConfigured={Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)}
  />;
}
