import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';
import { isSchoolRole } from '@/lib/school-domain';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getActor() {
  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return Response.json({ error: 'Sign in to view notifications.' }, { status: 401 });
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id,role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error('Could not verify notification inbox access.', profileError);
    return Response.json({ error: 'Notifications could not be loaded.' }, { status: 500 });
  }
  if (!profile || !isSchoolRole(profile.role) || !profile.is_active || profile.account_status !== 'active' || profile.password_change_required) {
    return Response.json({ error: 'An active school account is required.' }, { status: 403 });
  }
  return { supabase, profileId: profile.id };
}

async function getInbox(profileId: string, supabase: Awaited<ReturnType<typeof createSupabaseRouteClient>>) {
  const [notificationsResult, unreadResult] = await Promise.all([
    supabase.from('notifications')
      .select('id,title,body,read_at,created_at')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(8),
    supabase.from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId)
      .is('read_at', null),
  ]);
  if (notificationsResult.error) throw notificationsResult.error;
  if (unreadResult.error) throw unreadResult.error;
  return {
    notifications: notificationsResult.data ?? [],
    unreadCount: unreadResult.count ?? 0,
  };
}

export async function GET() {
  try {
    const actor = await getActor();
    if (actor instanceof Response) return actor;
    const inbox = await getInbox(actor.profileId, actor.supabase);
    return Response.json(inbox, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Could not load the current user notification inbox.', error);
    return Response.json({ error: 'Notifications could not be loaded.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) {
    return Response.json({ error: 'Request rejected.' }, { status: 403 });
  }

  try {
    const actor = await getActor();
    if (actor instanceof Response) return actor;
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return Response.json({ error: 'Provide a notification action.' }, { status: 400 });
    }
    if (typeof input !== 'object' || input === null) {
      return Response.json({ error: 'Provide a notification action.' }, { status: 400 });
    }

    const data = input as Record<string, unknown>;
    if (data.markAll === true) {
      const { error } = await actor.supabase.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('profile_id', actor.profileId)
        .is('read_at', null);
      if (error) throw error;
    } else if (typeof data.notificationId === 'string' && uuidPattern.test(data.notificationId)) {
      const { error } = await actor.supabase.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', data.notificationId)
        .eq('profile_id', actor.profileId)
        .is('read_at', null);
      if (error) throw error;
    } else {
      return Response.json({ error: 'Choose a valid notification.' }, { status: 400 });
    }

    const inbox = await getInbox(actor.profileId, actor.supabase);
    return Response.json(inbox, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Could not update the current user notification inbox.', error);
    return Response.json({ error: 'Notifications could not be updated.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
