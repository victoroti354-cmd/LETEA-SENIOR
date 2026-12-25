import { randomBytes } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return Response.json({ error: 'Sign in with an authorized school account.' }, { status: 401 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Choose a student or teacher account.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: 'Choose a student or teacher account.' }, { status: 400 });
  const profileId = typeof (input as Record<string, unknown>).profileId === 'string'
    ? (input as Record<string, string>).profileId
    : '';
  if (!uuidPattern.test(profileId)) return Response.json({ error: 'Choose a valid school account.' }, { status: 400 });

  const { data: actor, error: actorError } = await supabase.from('profiles')
    .select('id,role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (actorError || !actor || !actor.is_active || actor.account_status !== 'active' || actor.password_change_required
    || !['system_super_admin', 'admissions_admin'].includes(actor.role)) {
    return Response.json({ error: 'You are not authorized to reset this account.' }, { status: 403 });
  }

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return Response.json({ error: 'Secure password reset is not configured.' }, { status: 503 });
  }

  const { data: target, error: targetError } = await admin.from('profiles')
    .select('id,role,is_active,account_status,password_change_required,password_change_required_at')
    .eq('id', profileId)
    .maybeSingle();
  if (targetError || !target || !['student', 'teacher'].includes(target.role)) {
    return Response.json({ error: 'The selected student or teacher account could not be verified.' }, { status: 404 });
  }
  if (actor.role !== 'system_super_admin' && target.role !== 'student') {
    return Response.json({ error: 'Only the System Super Admin can reset teacher accounts.' }, { status: 403 });
  }
  if (!target.is_active || target.account_status !== 'active') {
    return Response.json({ error: 'This account is inactive. Reactivate it before resetting its password.' }, { status: 409 });
  }

  let temporaryPassword: string;
  let passwordMethod: 'admission_number' | 'admin_generated';
  if (target.role === 'student') {
    const { data: student, error: studentError } = await admin.from('students')
      .select('admission_number')
      .eq('profile_id', target.id)
      .maybeSingle();
    if (studentError || !student?.admission_number || student.admission_number.length < 6) {
      return Response.json({ error: 'The student account has no usable admission number. Contact technical support.' }, { status: 409 });
    }
    temporaryPassword = student.admission_number;
    passwordMethod = 'admission_number';
  } else {
    temporaryPassword = `T!${randomBytes(18).toString('hex')}`;
    passwordMethod = 'admin_generated';
  }

  const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(target.id);
  if (authUserError || !authUser.user) {
    return Response.json({ error: 'The selected account could not be verified with the sign-in service.' }, { status: 409 });
  }
  const { error: auditError } = await admin.from('audit_logs').insert({
    actor_profile_id: actor.id,
    action: 'school_account_password_reset_requested',
    entity: 'profiles',
    entity_id: target.id,
    details: { role: target.role, reset_method: passwordMethod },
  });
  if (auditError) return Response.json({ error: 'The password reset could not be audited, so no change was made.' }, { status: 503 });

  const changeRequiredAt = new Date().toISOString();
  const { error: profileError } = await admin.from('profiles')
    .update({ password_change_required: true, password_change_required_at: changeRequiredAt })
    .eq('id', target.id);
  if (profileError) return Response.json({ error: 'The account could not be prepared for a forced password change.' }, { status: 503 });

  const { error: authUpdateError } = await admin.auth.admin.updateUserById(target.id, {
    password: temporaryPassword,
    user_metadata: {
      ...authUser.user.user_metadata,
      initial_password_type: passwordMethod,
    },
  });
  if (authUpdateError) {
    console.error('[account-password-reset] Auth password update failed', {
      code: authUpdateError.code,
      status: authUpdateError.status,
    });
    const { error: rollbackError } = await admin.from('profiles')
      .update({
        password_change_required: target.password_change_required,
        password_change_required_at: target.password_change_required_at,
      })
      .eq('id', target.id);
    if (rollbackError) {
      console.error('[account-password-reset] Could not restore password-change state after reset failure', {
        code: rollbackError.code,
      });
    }
    return Response.json({ error: 'The temporary password could not be set. No password was issued.' }, { status: 503 });
  }

  return Response.json({
    temporaryPassword,
    passwordMethod,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
