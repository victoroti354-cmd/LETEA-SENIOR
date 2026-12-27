import { createClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

function noStore(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return noStore({ error: 'Request rejected.' }, 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStore({ error: 'Provide the current password and new email.' }, 400);
  }
  const data = input as Record<string, unknown>;
  const currentPassword = typeof data.currentPassword === 'string' ? data.currentPassword : '';
  const newEmail = typeof data.newEmail === 'string' ? data.newEmail.trim().toLowerCase() : '';
  if (!currentPassword || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail)) {
    return noStore({ error: 'Enter your current password and a valid new email address.' }, 400);
  }

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user?.email) return noStore({ error: 'Your session has expired. Sign in again.' }, 401);

  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError || !profile || profile.role !== 'system_super_admin' || !profile.is_active
    || profile.account_status !== 'active' || profile.password_change_required) {
    return noStore({ error: 'Only the active primary Super Admin account can change the primary email.' }, 403);
  }
  if (newEmail === authData.user.email.toLowerCase()) {
    return noStore({ error: 'Enter a different official email address.' }, 400);
  }

  try {
    const { url, key } = getPublicSupabaseConfig();
    const verifier = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: verified, error: verificationError } = await verifier.auth.signInWithPassword({
      email: authData.user.email,
      password: currentPassword,
    });
    if (verificationError || verified.user?.id !== authData.user.id) {
      return noStore({ error: 'Current password verification failed.' }, 401);
    }

    const { error: updateError } = await supabase.auth.updateUser({ email: newEmail });
    if (updateError) {
      return noStore({ error: 'The email update could not be started. The address may already be in use.' }, 400);
    }

    const admin = createSupabaseAdminClient();
    await admin.from('audit_logs').insert({
      actor_profile_id: authData.user.id,
      action: 'primary_super_admin_email_change_requested',
      entity: 'profiles',
      entity_id: authData.user.id,
      details: { previous_email_domain: authData.user.email.split('@')[1] ?? null, new_email_domain: newEmail.split('@')[1] ?? null },
    });

    return noStore({ ok: true, status: 'pending_verification', oldEmail: authData.user.email, newEmail });
  } catch {
    return noStore({ error: 'Primary email change is temporarily unavailable.' }, 503);
  }
}
