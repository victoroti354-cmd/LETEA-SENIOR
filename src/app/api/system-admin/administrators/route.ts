import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { SchoolRole } from '@/lib/school-domain';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const administratorRoles: SchoolRole[] = ['principal_admin', 'deputy_principal', 'director_of_studies'];
const completeRoles: SchoolRole[] = ['system_super_admin', ...administratorRoles];

async function requirePrimaryOwner() {
  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { error: Response.json({ error: 'Sign in as the primary Super Admin.' }, { status: 401 }) };
  const { data: actor, error: actorError } = await supabase.from('profiles')
    .select('id,role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (actorError || !actor || actor.role !== 'system_super_admin' || !actor.is_active
    || actor.account_status !== 'active' || actor.password_change_required) {
    return { error: Response.json({ error: 'Only the active primary Super Admin can manage administrator accounts.' }, { status: 403 }) };
  }
  return { actor };
}

function noStore(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

export async function GET(request: Request) {
  if (!isSameOriginJsonPost(request) && request.headers.get('sec-fetch-site') !== 'same-origin') {
    return noStore({ error: 'Request rejected.' }, 403);
  }
  const owner = await requirePrimaryOwner();
  if ('error' in owner) return owner.error;

  try {
    const admin = createSupabaseAdminClient();
    const { data: profiles, error: profileError } = await admin.from('profiles')
      .select('id,full_name,phone,role,username,is_active,account_status,password_change_required,created_at,updated_at')
      .in('role', completeRoles);
    if (profileError) return noStore({ error: 'Administrator accounts could not be loaded.' }, 500);

    const listedUsers = new Map<string, { email: string | null; lastSignInAt: string | null }>();
    for (let page = 1; page <= 50; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return noStore({ error: 'Administrator sign-in details could not be loaded.' }, 500);
      for (const authUser of data.users) {
        listedUsers.set(authUser.id, {
          email: authUser.email ?? null,
          lastSignInAt: authUser.last_sign_in_at ?? null,
        });
      }
      if (data.users.length < 1000) break;
    }

    const activities = await admin.from('audit_logs')
      .select('id,actor_profile_id,action,entity,entity_id,details,created_at')
      .eq('entity', 'profiles')
      .in('entity_id', (profiles ?? []).map((profile) => profile.id))
      .order('created_at', { ascending: false })
      .limit(500);

    return noStore({
      accounts: (profiles ?? []).map((profile) => ({
        ...profile,
        email: listedUsers.get(profile.id)?.email ?? null,
        lastSignInAt: listedUsers.get(profile.id)?.lastSignInAt ?? null,
      })),
      activities: activities.error ? [] : activities.data ?? [],
    });
  } catch {
    return noStore({ error: 'School administrator data is temporarily unavailable.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return noStore({ error: 'Request rejected.' }, 403);
  const owner = await requirePrimaryOwner();
  if ('error' in owner) return owner.error;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStore({ error: 'Provide administrator details.' }, 400);
  }
  const data = input as Record<string, unknown>;
  const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const position = typeof data.position === 'string' ? data.position : '';
  const role: SchoolRole | '' = position === 'principal' ? 'principal_admin'
    : position === 'deputy_principal' ? 'deputy_principal'
      : position === 'director_of_studies' ? 'director_of_studies'
        : '';
  if (fullName.length < 2 || fullName.length > 160 || phone.length > 30
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
    || !administratorRoles.includes(role as SchoolRole)
    || password.length < 12 || password.length > 128
    || !/[a-z]/.test(password) || !/[A-Z]/.test(password)
    || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return noStore({ error: 'Complete valid administrator details and use a strong initial password.' }, 400);
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, administrator_position: position },
    });
    if (createError || !created.user) return noStore({ error: 'The administrator account could not be created. Check whether the email is already in use.' }, 400);

    const { error: profileError } = await admin.from('profiles').update({
      full_name: fullName,
      phone: phone || null,
      role: role as SchoolRole,
      is_active: true,
      account_status: 'active',
      password_change_required: true,
      password_change_required_at: new Date().toISOString(),
    }).eq('id', created.user.id);
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return noStore({ error: 'The administrator profile could not be configured. The incomplete account was removed.' }, 500);
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_profile_id: owner.actor.id,
      action: 'administrator_account_created',
      entity: 'profiles',
      entity_id: created.user.id,
      details: { full_name: fullName, position, role },
    });
    if (auditError) {
      await admin.auth.admin.deleteUser(created.user.id);
      await admin.from('profiles').update({ is_active: false, account_status: 'disabled' }).eq('id', created.user.id);
      return noStore({ error: 'Administrator creation was rolled back because the audit event could not be recorded.' }, 500);
    }

    return noStore({ ok: true, account: { id: created.user.id, full_name: fullName, email, phone: phone || null, role, position } }, 201);
  } catch {
    return noStore({ error: 'Administrator account creation is temporarily unavailable.' }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!isSameOriginJsonPost(request)) return noStore({ error: 'Request rejected.' }, 403);
  const owner = await requirePrimaryOwner();
  if ('error' in owner) return owner.error;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStore({ error: 'Provide administrator update details.' }, 400);
  }
  const data = input as Record<string, unknown>;
  const profileId = typeof data.profileId === 'string' ? data.profileId : '';
  const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const position = typeof data.position === 'string' ? data.position : '';
  const status: '' | 'active' | 'suspended' | 'disabled' =
    data.status === 'active' || data.status === 'suspended' || data.status === 'disabled' ? data.status : '';
  const role: SchoolRole | '' = position === 'principal' ? 'principal_admin'
    : position === 'deputy_principal' ? 'deputy_principal'
      : position === 'director_of_studies' ? 'director_of_studies'
        : '';

  if (!uuidPattern.test(profileId) || fullName.length < 2 || fullName.length > 160 || phone.length > 30
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
    || !administratorRoles.includes(role as SchoolRole)
    || (status && !['active', 'suspended', 'disabled'].includes(status))) {
    return noStore({ error: 'Provide valid administrator details and status.' }, 400);
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: target, error: targetError } = await admin.from('profiles')
      .select('id,role,full_name,phone,is_active,account_status')
      .eq('id', profileId)
      .maybeSingle();
    if (targetError || !target || !administratorRoles.includes(target.role as SchoolRole)) {
      return noStore({ error: 'The administrator account could not be verified.' }, 404);
    }

    if (status && status !== 'active') {
      const { data: remaining } = await admin.from('profiles')
        .select('id')
        .in('role', completeRoles)
        .eq('is_active', true)
        .eq('account_status', 'active')
        .neq('id', profileId);
      if (!remaining?.length) return noStore({ error: 'At least one active school administrator must remain.' }, 409);
    }

    const { data: authUser } = await admin.auth.admin.getUserById(profileId);
    if (authUser?.user?.email?.toLowerCase() !== email) {
      const { error: emailError } = await admin.auth.admin.updateUserById(profileId, { email, email_confirm: false });
      if (emailError) return noStore({ error: 'The administrator email could not be updated.' }, 400);
    }

    const { error: profileError } = await admin.from('profiles').update({
      full_name: fullName,
      phone: phone || null,
      role: role as SchoolRole,
      ...(status ? { is_active: status === 'active', account_status: status as 'active' | 'suspended' | 'disabled' } : {}),
      updated_at: new Date().toISOString(),
    }).eq('id', profileId);
    if (profileError) return noStore({ error: 'The administrator profile could not be updated.' }, 500);

    if (status && status !== 'active') {
      await admin.auth.admin.signOut(profileId);
    }

    await admin.from('audit_logs').insert({
      actor_profile_id: owner.actor.id,
      action: 'administrator_account_updated',
      entity: 'profiles',
      entity_id: profileId,
      details: { previousRole: target.role, newRole: role, status: status || 'unchanged', emailUpdated: authUser?.user?.email?.toLowerCase() !== email },
    });

    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Administrator update is temporarily unavailable.' }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginJsonPost(request)) return noStore({ error: 'Request rejected.' }, 403);
  const owner = await requirePrimaryOwner();
  if ('error' in owner) return owner.error;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStore({ error: 'Provide permanent-removal confirmation.' }, 400);
  }
  const data = input as Record<string, unknown>;
  const profileId = typeof data.profileId === 'string' ? data.profileId : '';
  const confirmation = typeof data.confirmation === 'string' ? data.confirmation : '';
  if (!uuidPattern.test(profileId) || confirmation !== 'DELETE ADMINISTRATOR') {
    return noStore({ error: 'Type DELETE ADMINISTRATOR to confirm permanent removal.' }, 400);
  }
  if (profileId === owner.actor.id) return noStore({ error: 'The primary Super Admin account cannot remove itself.' }, 409);

  try {
    const admin = createSupabaseAdminClient();
    const { data: target, error: targetError } = await admin.from('profiles')
      .select('id,full_name,role,username')
      .eq('id', profileId)
      .maybeSingle();
    if (targetError || !target || !administratorRoles.includes(target.role as SchoolRole)) {
      return noStore({ error: 'The administrator account could not be verified.' }, 404);
    }

    const { data: remaining } = await admin.from('profiles')
      .select('id')
      .in('role', completeRoles)
      .eq('is_active', true)
      .eq('account_status', 'active')
      .neq('id', profileId);
    if (!remaining?.length) return noStore({ error: 'At least one active school administrator must remain.' }, 409);

    await admin.auth.admin.signOut(profileId);
    await admin.from('audit_logs').insert({
      actor_profile_id: owner.actor.id,
      action: 'administrator_account_removal_requested',
      entity: 'profiles',
      entity_id: profileId,
      details: { full_name: target.full_name, role: target.role },
    });

    const { error: authDeleteError } = await admin.auth.admin.deleteUser(profileId);
    if (authDeleteError) return noStore({ error: 'The administrator sign-in account could not be removed.' }, 500);

    await admin.from('audit_logs').insert({
      actor_profile_id: owner.actor.id,
      action: 'administrator_account_removed',
      entity: 'profiles',
      entity_id: profileId,
      details: { role: target.role },
    });

    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Administrator removal is temporarily unavailable.' }, 503);
  }
}
