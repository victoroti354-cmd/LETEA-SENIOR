import { revalidatePath } from 'next/cache';
import { isSchoolRole } from '@/lib/school-domain';
import { isSameOriginJsonPost } from '@/lib/supabase/route-security';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

const allowedAudiences = ['all', 'students', 'parents', 'teachers', 'staff'] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AnnouncementOperation = 'create' | 'publish' | 'delete';

type SupabaseError = {
  code: string;
  message: string;
};

function logAnnouncementFailure(operation: AnnouncementOperation, error: SupabaseError) {
  console.error('School announcement operation failed.', {
    operation,
    code: error.code,
    message: error.message,
  });
}

function revalidateAnnouncementPages() {
  revalidatePath('/system-admin/announcements');
  revalidatePath('/news');
  revalidatePath('/');
}

export async function POST(request: Request) {
  if (!isSameOriginJsonPost(request)) {
    return Response.json({ error: 'Request rejected.' }, { status: 403 });
  }

  const supabase = await createSupabaseRouteClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: 'Sign in to manage school announcements.' }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('id,role,is_active,account_status,password_change_required')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error('Could not verify school announcement access.', {
      code: profileError.code,
      message: profileError.message,
    });
    return Response.json({ error: 'Your school account could not be verified.' }, { status: 500 });
  }
  if (!profile || !isSchoolRole(profile.role) || !['principal_admin', 'system_super_admin'].includes(profile.role)
    || !profile.is_active || profile.account_status !== 'active' || profile.password_change_required) {
    return Response.json({ error: 'An active Principal or System Super Admin account is required.' }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Provide valid announcement details.' }, { status: 400 });
  }
  if (typeof input !== 'object' || input === null) {
    return Response.json({ error: 'Provide valid announcement details.' }, { status: 400 });
  }
  const data = input as Record<string, unknown>;

  if (data.operation === 'create') {
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    const audience = data.audience;
    if (title.length < 3 || title.length > 160) {
      return Response.json({ error: 'The title must contain 3 to 160 characters.' }, { status: 400 });
    }
    if (body.length < 5 || body.length > 5000) {
      return Response.json({ error: 'The message must contain 5 to 5,000 characters.' }, { status: 400 });
    }
    if (typeof audience !== 'string' || !allowedAudiences.includes(audience as (typeof allowedAudiences)[number])) {
      return Response.json({ error: 'Choose a valid announcement audience.' }, { status: 400 });
    }

    const { data: announcement, error } = await supabase.from('announcements').insert({
      title,
      body,
      audience,
      published_at: data.publish === true ? new Date().toISOString() : null,
      created_by: profile.id,
    }).select('id,title,body,audience,published_at,created_at').single();
    if (error) {
      logAnnouncementFailure('create', error);
      return Response.json({ error: 'Announcement could not be saved. Check your access and try again.' }, { status: 500 });
    }
    revalidateAnnouncementPages();
    return Response.json({ announcement }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (data.operation !== 'publish' && data.operation !== 'delete') {
    return Response.json({ error: 'Choose a valid announcement action.' }, { status: 400 });
  }
  const operation = data.operation;
  const id = typeof data.id === 'string' ? data.id : '';
  if (!uuidPattern.test(id)) {
    return Response.json({ error: 'Choose a valid announcement.' }, { status: 400 });
  }

  if (operation === 'publish') {
    if (typeof data.published !== 'boolean') {
      return Response.json({ error: 'Choose whether to publish or unpublish this announcement.' }, { status: 400 });
    }
    const { data: announcement, error } = await supabase.from('announcements')
      .update({ published_at: data.published ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id,title,body,audience,published_at,created_at')
      .single();
    if (error) {
      logAnnouncementFailure('publish', error);
      return Response.json({ error: 'Announcement status could not be updated. Check your access and try again.' }, { status: 500 });
    }
    revalidateAnnouncementPages();
    return Response.json({ announcement }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const { error } = await supabase.from('announcements').delete().eq('id', id);
  if (error) {
    logAnnouncementFailure('delete', error);
    return Response.json({ error: 'Announcement could not be deleted. Check your access and try again.' }, { status: 500 });
  }
  revalidateAnnouncementPages();
  return Response.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
}
