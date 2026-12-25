import { isSchoolRole } from '@/lib/school-domain';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Enter and confirm your new password.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: 'Enter and confirm your new password.' }, { status: 400 });
  const data = input as Record<string, unknown>;
  const currentPassword = typeof data.currentPassword === 'string' ? data.currentPassword : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const confirmation = typeof data.confirmation === 'string' ? data.confirmation : '';
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return Response.json({ error: 'Use at least 12 characters with uppercase, lowercase, a number, and a symbol.' }, { status: 400 });
  }
  if (password !== confirmation) return Response.json({ error: 'The passwords do not match.' }, { status: 400 });

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return Response.json({ error: 'Your session has expired. Sign in again.' }, { status: 401 });

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, account_status, password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError || !profile || profile.account_status !== 'active' || !isSchoolRole(profile.role)) {
    return Response.json({ error: 'An active school account is required to change its password.' }, { status: 403 });
  }

  if (!profile.password_change_required) {
    if (!currentPassword || !authData.user.email) {
      return Response.json({ error: 'Enter your current password to authorize this change.' }, { status: 400 });
    }
    try {
      const { url, key } = getPublicSupabaseConfig();
      const verifier = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: verified, error: verificationError } = await verifier.auth.signInWithPassword({
        email: authData.user.email,
        password: currentPassword,
      });
      if (verificationError || verified.user?.id !== authData.user.id) {
        return Response.json({ error: 'Your current password is incorrect.' }, { status: 401 });
      }
    } catch {
      return Response.json({ error: 'Password verification is temporarily unavailable. Try again later.' }, { status: 503 });
    }
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error: passwordError } = await admin.auth.admin.updateUserById(authData.user.id, {
      password,
      user_metadata: {
        ...authData.user.user_metadata,
        initial_password_type: 'changed',
      },
    });
    if (passwordError) return Response.json({ error: 'The new password could not be saved. Try again.' }, { status: 400 });

    if (profile.password_change_required) {
      const { error: profileUpdateError } = await admin.from('profiles')
        .update({ password_change_required: false, password_change_required_at: null })
        .eq('id', authData.user.id);
      if (profileUpdateError) return Response.json({ error: 'The password was changed, but account activation needs an administrator retry.' }, { status: 500 });
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_profile_id: authData.user.id,
      action: profile.password_change_required ? 'initial_password_changed' : 'password_changed',
      entity: 'profiles',
      entity_id: authData.user.id,
      details: { role: profile.role },
    });
    if (auditError) {
      if (profile.password_change_required) {
        await admin.from('profiles').update({
          password_change_required: true,
          password_change_required_at: new Date().toISOString(),
        }).eq('id', authData.user.id);
      }
      await supabase.auth.signOut({ scope: 'global' });
      return Response.json({ error: 'The password was changed but its security event could not be recorded. Contact an administrator.' }, { status: 500 });
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' });
    if (signOutError) return Response.json({ error: 'Password changed. Sign out and sign in again to continue.' }, { status: 500 });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'The password could not be changed because secure account management is not configured.' }, { status: 503 });
  }
}
