'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isWebsiteSection } from '@/lib/website-content';
import { requireSchoolRole } from '@/lib/supabase/auth';

const imageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function textValue(formData: FormData, key: string, maximum: number) {
  const value = String(formData.get(key) ?? '').trim();
  if (value.length > maximum) throw new Error(`${key.replaceAll('_', ' ')} is too long.`);
  return value;
}

function slugify(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 170);
}

function contentReturnPath(section: string, notice: string) {
  return `/system-admin/website-${section}?notice=${encodeURIComponent(notice)}`;
}

function revalidateWebsite(section?: string) {
  revalidatePath('/');
  revalidatePath('/about');
  revalidatePath('/academics');
  revalidatePath('/student-life');
  revalidatePath('/facilities');
  revalidatePath('/admissions');
  revalidatePath('/news');
  revalidatePath('/gallery');
  revalidatePath('/contact');
  revalidatePath('/learning-resources');
  revalidatePath('/system-admin/website');
  if (section) revalidatePath(`/system-admin/website-${section}`);
}

async function uploadWebsiteImage(
  supabase: Awaited<ReturnType<typeof requireSchoolRole>>['supabase'],
  file: File,
  folder: string,
) {
  if (!file.size) return null;
  if (file.size > 10 * 1024 * 1024) throw new Error('Website images must be 10 MB or smaller.');
  if (!imageMimeTypes.has(file.type)) throw new Error('Upload a JPG, PNG or WebP image.');
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'image';
  const path = `${folder}/${randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('website-content-media').upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error(`Could not upload website image: ${error.message}`);
  return path;
}

export async function saveWebsiteContent(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['system_super_admin']);
  const section = textValue(formData, 'section', 30);
  if (!isWebsiteSection(section)) throw new Error('Choose a valid public website section.');
  const id = textValue(formData, 'id', 36);
  const title = textValue(formData, 'title', 180);
  const summary = textValue(formData, 'summary', 1000);
  const body = textValue(formData, 'body', 12000);
  const category = textValue(formData, 'category', 100);
  const contentKind = textValue(formData, 'content_kind', 30);
  const status = textValue(formData, 'status', 20);
  const mediaAlt = textValue(formData, 'media_alt', 300);
  const mediaUrlInput = textValue(formData, 'media_url', 1000);
  const sortOrder = Number(formData.get('sort_order') ?? 0);
  const scheduledValue = textValue(formData, 'scheduled_at', 40);
  const file = formData.get('media_file');

  if (title.length < 2) throw new Error('Enter a content title.');
  if (!['page_section', 'hero', 'news', 'event', 'gallery_item', 'document'].includes(contentKind)) {
    throw new Error('Choose a supported content type.');
  }
  if (!['draft', 'published', 'unpublished'].includes(status)) throw new Error('Choose a valid publication status.');
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) throw new Error('Choose a valid display order.');
  const scheduledAt = scheduledValue ? new Date(scheduledValue).toISOString() : null;
  const mediaUrl = mediaUrlInput || null;
  if (mediaUrl && (!mediaUrl.startsWith('https://') || section !== 'gallery')) {
    throw new Error('Video links must use HTTPS and can only be added to Gallery items.');
  }

  const current = id
    ? await supabase.from('website_content_entries').select('media_path').eq('id', id).single()
    : { data: null, error: null };
  if (current.error) throw new Error(`Could not load the website content record: ${current.error.message}`);

  let uploadedPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    uploadedPath = await uploadWebsiteImage(supabase, file, section);
  }
  if (!uploadedPath) {
    const existingMediaPath = textValue(formData, 'existing_media_path', 1000);
    if (existingMediaPath) uploadedPath = existingMediaPath;
  }
  const publishedAt = status === 'published' ? new Date().toISOString() : (id ? undefined : null);
  const row = {
    section,
    content_kind: contentKind,
    title,
    slug: slugify(textValue(formData, 'slug', 180) || title) || randomUUID(),
    summary: summary || null,
    body,
    category: category || null,
    media_path: uploadedPath ?? current.data?.media_path ?? null,
    media_alt: mediaAlt || null,
    media_url: mediaUrl,
    scheduled_at: scheduledAt,
    sort_order: sortOrder,
    status,
    published_at: publishedAt,
    updated_by: profile.id,
  };
  const saveResult = id
    ? await supabase.from('website_content_entries').update(row).eq('id', id)
    : await supabase.from('website_content_entries').insert({ ...row, created_by: profile.id });
  if (saveResult.error) {
    if (uploadedPath) {
      const { error: cleanupError } = await supabase.storage.from('website-content-media').remove([uploadedPath]);
      if (cleanupError) console.error('Could not clean up an unused website image after saving content failed.', cleanupError);
    }
    throw new Error(`Could not save website content: ${saveResult.error.message}`);
  }
  revalidateWebsite(section);
  redirect(contentReturnPath(section, id ? 'Content updated.' : 'Content created.'));
}

export async function deleteWebsiteContent(formData: FormData) {
  const { supabase } = await requireSchoolRole(['system_super_admin']);
  const id = textValue(formData, 'id', 36);
  const section = textValue(formData, 'section', 30);
  if (!isWebsiteSection(section)) throw new Error('Choose a valid public website section.');
  const { error } = await supabase.from('website_content_entries').delete().eq('id', id);
  if (error) throw new Error(`Could not delete website content: ${error.message}`);
  revalidateWebsite(section);
  redirect(contentReturnPath(section, 'Content removed.'));
}

export async function updateWebsiteSettings(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['system_super_admin']);
  const settingsResult = await supabase.from('website_settings')
    .select('logo_path,favicon_path')
    .eq('id', 1)
    .single();
  if (settingsResult.error) throw new Error(`Could not load current website settings: ${settingsResult.error.message}`);

  const navigationKeys = ['about', 'academics', 'student-life', 'facilities', 'admissions', 'news', 'gallery', 'contact', 'learning-resources'];
  const navigationVisibility = Object.fromEntries(navigationKeys.map((key) => [key, formData.get(`nav_${key}`) === 'on']));
  const socialLinks = {
    facebook: textValue(formData, 'facebook', 500),
    instagram: textValue(formData, 'instagram', 500),
    youtube: textValue(formData, 'youtube', 500),
    tiktok: textValue(formData, 'tiktok', 500),
  };
  for (const [platform, url] of Object.entries(socialLinks)) {
    if (url && !url.startsWith('https://')) throw new Error(`${platform} links must use HTTPS.`);
  }

  const logoFile = formData.get('logo_file');
  const faviconFile = formData.get('favicon_file');
  const logoPath = logoFile instanceof File && logoFile.size ? await uploadWebsiteImage(supabase, logoFile, 'settings') : settingsResult.data.logo_path;
  const faviconPath = faviconFile instanceof File && faviconFile.size ? await uploadWebsiteImage(supabase, faviconFile, 'settings') : settingsResult.data.favicon_path;
  const { error } = await supabase.from('website_settings').update({
    school_name: textValue(formData, 'school_name', 180),
    website_title: textValue(formData, 'website_title', 180),
    website_description: textValue(formData, 'website_description', 1000),
    physical_address: textValue(formData, 'physical_address', 500),
    postal_address: textValue(formData, 'postal_address', 250),
    telephone: textValue(formData, 'telephone', 60),
    alternate_telephone: textValue(formData, 'alternate_telephone', 60) || null,
    email: textValue(formData, 'email', 254),
    alternate_email: textValue(formData, 'alternate_email', 254) || null,
    office_hours: textValue(formData, 'office_hours', 500),
    map_url: textValue(formData, 'map_url', 1000) || null,
    social_links: socialLinks,
    footer_text: textValue(formData, 'footer_text', 1000),
    navigation_visibility: navigationVisibility,
    logo_path: logoPath,
    favicon_path: faviconPath,
    updated_by: profile.id,
  }).eq('id', 1);
  if (error) throw new Error(`Could not update website settings: ${error.message}`);
  revalidateWebsite();
  redirect('/system-admin/website-settings?notice=Website%20settings%20saved.');
}

export async function reviewPublicLearningResource(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['system_super_admin']);
  const id = textValue(formData, 'resource_id', 36);
  const operation = textValue(formData, 'operation', 20);
  const currentResult = await supabase.from('public_learning_resources')
    .select('id,status,storage_path')
    .eq('id', id)
    .single();
  if (currentResult.error) throw new Error(`Could not load the resource for review: ${currentResult.error.message}`);
  const current = currentResult.data;
  let change: Partial<{
    status: string;
    reviewed_by: string;
    reviewed_at: string;
    rejection_reason: string | null;
    published_by: string;
    published_at: string;
    title: string;
    description: string;
    topic: string | null;
    keywords: string[];
  }>;

  if (operation === 'approve' && current.status === 'pending_approval') {
    change = { status: 'approved', reviewed_by: profile.id, reviewed_at: new Date().toISOString(), rejection_reason: null };
  } else if (operation === 'reject' && current.status === 'pending_approval') {
    const reason = textValue(formData, 'rejection_reason', 1000);
    if (reason.length < 3) throw new Error('Provide a reason when rejecting a learning resource.');
    change = { status: 'rejected', reviewed_by: profile.id, reviewed_at: new Date().toISOString(), rejection_reason: reason };
  } else if (operation === 'publish' && ['approved', 'unpublished'].includes(current.status)) {
    change = { status: 'published', published_by: profile.id, published_at: new Date().toISOString() };
  } else if (operation === 'unpublish' && current.status === 'published') {
    change = { status: 'unpublished' };
  } else if (operation === 'edit') {
    change = {
      title: textValue(formData, 'title', 180),
      description: textValue(formData, 'description', 2000),
      topic: textValue(formData, 'topic', 150) || null,
      keywords: textValue(formData, 'keywords', 500).split(',').map((word) => word.trim()).filter(Boolean).slice(0, 20),
    };
  } else if (operation === 'delete') {
    const { error: fileError } = await supabase.storage.from('public-learning-resources').remove([current.storage_path]);
    if (fileError) throw new Error(`Could not remove the resource file: ${fileError.message}`);
    const { error } = await supabase.from('public_learning_resources').delete().eq('id', id);
    if (error) throw new Error(`Could not delete the learning resource: ${error.message}`);
    revalidatePath('/system-admin/website-resources');
    revalidatePath('/learning-resources');
    redirect('/system-admin/website-resources?notice=Resource%20deleted.');
  } else {
    throw new Error('That moderation action is not allowed for the resource’s current status.');
  }

  const { error } = await supabase.from('public_learning_resources').update(change).eq('id', id);
  if (error) throw new Error(`Could not update the learning resource: ${error.message}`);
  revalidatePath('/system-admin/website-resources');
  revalidatePath('/learning-resources');
  redirect('/system-admin/website-resources?notice=Resource%20status%20updated.');
}
