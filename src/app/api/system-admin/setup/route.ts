import { createHash, timingSafeEqual } from 'node:crypto';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) return Response.json({ error: 'Request rejected.' }, { status: 403 });

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Complete all required fields.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) return Response.json({ error: 'Complete all required fields.' }, { status: 400 });

  const data = input as Record<string, unknown>;
  const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
  const setupSecret = typeof data.setupSecret === 'string' ? data.setupSecret : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const confirmation = typeof data.confirmation === 'string' ? data.confirmation : '';
  if (fullName.length < 2 || fullName.length > 160
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
    || !/^[A-Za-z0-9._/-]{3,64}$/.test(username)) {
    return Response.json({ error: 'Check the name, email, and username fields.' }, { status: 400 });
  }
  if (password.length < 12 || password !== confirmation
    || !/[a-z]/.test(password) || !/[A-Z]/.test(password)
    || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return Response.json({ error: 'Use a matching password of 12 or more characters with uppercase, lowercase, a number, and a symbol.' }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-real-ip')
      || 'unknown';
    const attemptKey = createHash('sha256').update(`super-admin-setup\n${ipAddress}`).digest('hex');
    const { data: allowed, error: limitError } = await admin.rpc('consume_school_login_attempt', {
      attempt_bucket_key: attemptKey,
      attempt_limit: 5,
      window_seconds: 3600,
    });
    if (limitError || !allowed) return Response.json({ error: 'Setup is temporarily unavailable. Try again later.' }, { status: 429 });

    const expectedSetupSecret = process.env.SYSTEM_ADMIN_SETUP_SECRET;
    if (!expectedSetupSecret || !setupSecret
      || !timingSafeEqual(createHash('sha256').update(setupSecret).digest(), createHash('sha256').update(expectedSetupSecret).digest())) {
      return Response.json({ error: 'The one-time system setup code is invalid.' }, { status: 401 });
    }

    const { count, error: countError } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'system_super_admin');
    if (countError || count !== 0) {
      return Response.json({ error: 'First-time setup is closed. Sign in through the System Super Admin portal.' }, { status: 409 });
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) {
      return Response.json({ error: 'The account could not be created. Check whether the email address is already in use.' }, { status: 400 });
    }

    const { error: claimError } = await admin.rpc('claim_first_system_super_admin', {
      target_profile_id: created.user.id,
      target_username: username,
    });
    if (claimError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return Response.json({ error: 'First-time setup was claimed by another administrator or the account could not be linked. Retry only if setup remains open.' }, { status: 409 });
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_profile_id: created.user.id,
      action: 'first_system_super_admin_created',
      entity: 'profiles',
      entity_id: created.user.id,
      details: { username },
    });
    if (auditError) {
      const { error: deleteError } = await admin.auth.admin.deleteUser(created.user.id);
      if (deleteError) {
        await admin.from('profiles').update({ is_active: false, account_status: 'disabled' }).eq('id', created.user.id);
      }
      return Response.json({ error: 'The security event could not be recorded. The account was removed or disabled; inspect setup before retrying.' }, { status: 500 });
    }
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Secure setup is unavailable. Check server configuration and migrations.' }, { status: 503 });
  }
}
