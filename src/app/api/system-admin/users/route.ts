import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { SchoolRole } from '@/lib/school-domain';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

const provisionableRoles: SchoolRole[] = ['teacher'];

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return Response.json({ error: 'Sign in as the System Super Admin first.' }, { status: 401 });
  const { data: actor, error: actorError } = await supabase.from('profiles')
    .select('id, role, is_active, account_status, password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (actorError || !actor || actor.role !== 'system_super_admin' || !actor.is_active || actor.account_status !== 'active' || actor.password_change_required) {
    return Response.json({ error: 'Only an active System Super Admin can provision staff accounts.' }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Provide the school account details.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: 'Provide the school account details.' }, { status: 400 });
  const data = input as Record<string, unknown>;
  const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const role = data.role;
  if (fullName.length < 2 || fullName.length > 160) return Response.json({ error: 'Enter a name between 2 and 160 characters.' }, { status: 400 });
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: 'Enter a valid school email address.' }, { status: 400 });
  if (phone.length > 30) return Response.json({ error: 'Phone number must be 30 characters or fewer.' }, { status: 400 });
  if (password.length < 12 || password.length > 128) return Response.json({ error: 'Use an initial password with at least 12 characters.' }, { status: 400 });
  if (!provisionableRoles.includes(role as SchoolRole)) return Response.json({ error: 'Choose a permitted school role.' }, { status: 400 });
  const schoolRole = role as SchoolRole;

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return Response.json({ error: 'Secure account provisioning is not configured.' }, { status: 503 });
  }
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) return Response.json({ error: 'The school account could not be created. Check whether the email address is already in use.' }, { status: 400 });

  const { data: generatedNumber, error: numberError } = await admin.rpc('generate_school_role_number', { target_role: schoolRole });
  if (numberError || !generatedNumber) {
    await admin.auth.admin.deleteUser(created.user.id);
    return Response.json({ error: 'A role number could not be allocated. No school account was retained.' }, { status: 503 });
  }

  const profileResult = await admin.from('profiles').update({
    full_name: fullName,
    phone: phone || null,
    role: schoolRole,
    username: generatedNumber.toLowerCase(),
    is_active: true,
    account_status: 'active',
    password_change_required: true,
    password_change_required_at: new Date().toISOString(),
  }).eq('id', created.user.id);

  let linkError = profileResult.error;
  if (!linkError) {
    const { error } = await admin.from('staff').upsert({
      profile_id: created.user.id,
      staff_number: generatedNumber,
      employment_type: schoolRole === 'teacher' ? 'teaching' : 'non-teaching',
      department: null,
    }, { onConflict: 'profile_id' });
    linkError = error;
  }
  if (linkError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
    if (cleanupError) await admin.from('profiles').update({ is_active: false, account_status: 'disabled', password_change_required: true }).eq('id', created.user.id);
    return Response.json({ error: cleanupError ? 'Account linkage failed and cleanup failed. Contact technical support.' : 'Account linkage failed; the incomplete account was removed.' }, { status: 500 });
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    actor_profile_id: actor.id,
    action: 'school_account_provisioned',
    entity: 'profiles',
    entity_id: created.user.id,
    details: { role: schoolRole, username: generatedNumber },
  });
  if (auditError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
    if (cleanupError) await admin.from('profiles').update({ is_active: false, account_status: 'disabled', password_change_required: true }).eq('id', created.user.id);
    return Response.json({ error: 'The account audit record could not be saved; the account was rolled back or disabled.' }, { status: 500 });
  }

  return Response.json({
    account: {
      id: created.user.id,
      full_name: fullName,
      role: schoolRole,
      username: generatedNumber,
      is_active: true,
      account_status: 'active',
      password_change_required: true,
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
