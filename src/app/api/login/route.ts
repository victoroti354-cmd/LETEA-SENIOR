import { createHash } from 'node:crypto';
import { portalForRole, rolesForPortal, type SchoolRole } from '@/lib/school-domain';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseRouteClient } from '@/lib/supabase/server';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { resolveRateLimitAddress } from '@/lib/security/client-ip';

const genericLoginError = 'Sign-in failed. Check your username or email and password, or contact the school administrator.';
const allowedRoles: SchoolRole[] = ['system_super_admin', 'teacher', 'student'];

function logLoginFailure(operation: string, reason: string, error?: unknown) {
  const record = typeof error === 'object' && error !== null
    ? error as { code?: unknown; message?: unknown }
    : null;
  console.error('[school-login]', {
    operation,
    reason,
    errorCode: typeof record?.code === 'string' ? record.code.slice(0, 64) : undefined,
    errorMessage: typeof record?.message === 'string' ? record.message.slice(0, 300) : undefined,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: genericLoginError }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: genericLoginError }, { status: 400 });

  const data = input as Record<string, unknown>;
  const role = data.role;
  const identifier = typeof data.identifier === 'string' ? data.identifier.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  if (!allowedRoles.includes(role as SchoolRole) || identifier.length < 1 || identifier.length > 254 || password.length < 1 || password.length > 256) {
    return Response.json({ error: genericLoginError }, { status: 400 });
  }
  const requestedRole = role as SchoolRole;
  const isStudent = requestedRole === 'student';
  const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(identifier);
  const isUsername = /^[A-Za-z0-9._/-]{3,64}$/.test(identifier);
  if (isStudent ? !isUsername : (!isEmail && !isUsername)) {
    return Response.json({ error: genericLoginError }, { status: 400 });
  }
  const portalRoles = rolesForPortal(requestedRole);
  let operation = 'initialize_login';

  try {
    const admin = createSupabaseAdminClient();
    const ipAddress = resolveRateLimitAddress(request.headers);
    const identifierBucket = createHash('sha256')
      .update(`identifier\n${requestedRole}\n${identifier.toLowerCase()}`)
      .digest('hex');
    const ipBucket = createHash('sha256').update(`ip\n${ipAddress}`).digest('hex');
    operation = 'consume_login_rate_limit';
    const [identifierLimit, ipLimit] = await Promise.all([
      admin.rpc('consume_school_login_attempt', {
        attempt_bucket_key: identifierBucket,
        attempt_limit: 12,
        window_seconds: 900,
      }),
      admin.rpc('consume_school_login_attempt', {
        attempt_bucket_key: ipBucket,
        attempt_limit: 80,
        window_seconds: 900,
      }),
    ]);
    const identifierAllowed = identifierLimit.data;
    const identifierLimitError = identifierLimit.error;
    const ipAllowed = ipLimit.data;
    const ipLimitError = ipLimit.error;
    if (identifierLimitError || ipLimitError) {
      logLoginFailure(operation, 'rate_limit_rpc_failed', identifierLimitError ?? ipLimitError);
      return Response.json({ error: genericLoginError }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    if (!identifierAllowed || !ipAllowed) {
      logLoginFailure(operation, 'rate_limited');
      return Response.json({ error: genericLoginError }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }

    const supabase = await createSupabaseRouteClient();
    let signInEmail = identifier.toLowerCase();
    if (!isEmail) {
      let aliasProfileId: string | null = null;
      if (isStudent) {
        operation = 'resolve_student_username';
        const { data: alias, error: aliasError } = await admin
          .from('profile_login_aliases')
          .select('profile_id')
          .eq('role', 'student')
          .eq('username', identifier.toLowerCase())
          .maybeSingle();
        if (aliasError) {
          logLoginFailure(operation, 'alias_lookup_failed', aliasError);
          return Response.json({ error: genericLoginError }, { status: 401 });
        }
        aliasProfileId = alias?.profile_id ?? null;
      }
      operation = 'resolve_profile_username';
      const profileQuery = admin
        .from('profiles')
        .select('id, role, is_active, account_status, password_change_required')
        .in('role', [...portalRoles]);
      const { data: profile, error: profileError } = aliasProfileId
        ? await profileQuery.eq('id', aliasProfileId).maybeSingle()
        : await profileQuery.eq('username', identifier.toLowerCase()).maybeSingle();
      if (profileError || !profile || !profile.is_active || profile.account_status !== 'active') {
        logLoginFailure(operation, 'profile_unavailable', profileError);
        return Response.json({ error: genericLoginError }, { status: 401 });
      }
      operation = 'resolve_auth_email';
      const { data: authUser, error: userError } = await admin.auth.admin.getUserById(profile.id);
      if (userError || !authUser.user?.email) {
        logLoginFailure(operation, 'auth_user_unavailable', userError);
        return Response.json({ error: genericLoginError }, { status: 401 });
      }
      signInEmail = authUser.user.email;
    }

    operation = 'authenticate_credentials';
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email: signInEmail, password });
    if (authError || !authData.user) {
      logLoginFailure(operation, 'credentials_rejected', authError);
      await admin.from('audit_logs').insert({
        actor_profile_id: null,
        action: 'administrator_login_failed',
        entity: 'auth',
        entity_id: null,
        details: { requested_role: requestedRole, reason: 'credentials_rejected' },
      });
      return Response.json({ error: genericLoginError }, { status: 401 });
    }

    operation = 'verify_school_profile';
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, is_active, account_status, password_change_required')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (profileError || !profile || !portalRoles.includes(profile.role as SchoolRole) || !profile.is_active || profile.account_status !== 'active') {
      logLoginFailure(operation, 'role_or_account_state_mismatch', profileError);
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) logLoginFailure('clear_unmatched_session', 'sign_out_failed', signOutError);
      return Response.json({ error: genericLoginError }, { status: 401 });
    }

    await admin.from('audit_logs').insert({
      actor_profile_id: authData.user.id,
      action: 'school_login_succeeded',
      entity: 'profiles',
      entity_id: authData.user.id,
      details: { role: profile.role },
    });

    return Response.json({
      destination: profile.password_change_required ? '/change-password' : portalForRole[profile.role],
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logLoginFailure(operation, 'unexpected_server_error', error);
    return Response.json({ error: genericLoginError }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
