import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { User } from '@supabase/supabase-js';
import { completeAdministratorRoles, isSchoolRole, portalForRole, type SchoolRole } from '@/lib/school-domain';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type AuthenticatedProfile = {
  id: string;
  full_name: string;
  role: SchoolRole;
  is_active: boolean;
  account_status: 'active' | 'suspended' | 'disabled';
  password_change_required: boolean;
};

export async function requireSchoolRole(allowedRoles: SchoolRole[], loginPath = '/login', accountOwnerOnly = false): Promise<{
  user: User;
  profile: AuthenticatedProfile;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}> {
  const context = await getCachedAuthenticatedContext(loginPath);
  const { profile } = context;
  if (!profile.is_active || profile.account_status !== 'active') redirect(`${loginPath}?error=inactive`);
  if (profile.password_change_required) redirect('/change-password');
  const effectiveAllowedRoles = accountOwnerOnly
    ? allowedRoles
    : allowedRoles.includes('system_super_admin')
      ? [...allowedRoles.filter((role) => role !== 'system_super_admin'), ...completeAdministratorRoles]
      : allowedRoles;
  if (!effectiveAllowedRoles.includes(profile.role)) redirect(portalForRole[profile.role]);
  return context;
}

const getCachedAuthenticatedContext = cache(async (loginPath: string): Promise<{
  user: User;
  profile: AuthenticatedProfile;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}> => {
  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) redirect(loginPath);

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active, account_status, password_change_required')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileError) throw new Error(`Could not verify the authenticated school profile: ${profileError.message}`);
  if (!profile || !isSchoolRole(profile.role)) redirect(`${loginPath}?error=profile`);
  return { user: userData.user, profile, supabase };
});
