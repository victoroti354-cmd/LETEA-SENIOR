import 'server-only';
import { cache } from 'react';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';

export type WebsiteSection =
  | 'home'
  | 'about'
  | 'academics'
  | 'student-life'
  | 'facilities'
  | 'admissions'
  | 'news'
  | 'events'
  | 'gallery'
  | 'contact';

export type PublicWebsiteContentEntry = {
  id: string;
  section: WebsiteSection;
  content_kind: string;
  title: string;
  slug: string;
  summary: string | null;
  body: string;
  category: string | null;
  media_url: string | null;
  media_alt: string | null;
  scheduled_at: string | null;
  published_at: string | null;
  sort_order: number;
  signed_media_url: string | null;
};

export const getPublishedWebsiteContent = cache(async function getPublishedWebsiteContent(section: WebsiteSection) {
  const supabase = createPublicSupabaseServerClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase.from('website_content_entries')
    .select('id,section,content_kind,title,slug,summary,body,category,media_path,media_alt,media_url,scheduled_at,published_at,sort_order')
    .eq('section', section)
    .eq('status', 'published')
    .lte('published_at', now)
    .or(`scheduled_at.is.null,scheduled_at.lte.${now}`)
    .order('sort_order')
    .order('published_at', { ascending: false })
    .limit(100);

  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    return { available: false, entries: [] as PublicWebsiteContentEntry[] };
  }
  if (error) throw new Error(`Could not load published ${section} website content: ${error.message}`);

  const entries = await Promise.all((data ?? []).map(async (entry) => {
    let signedMediaUrl: string | null = null;
    if (entry.media_path) {
      const { data: signedFile, error: signedError } = await supabase.storage
        .from('website-content-media')
        .createSignedUrl(entry.media_path, 3600);
      if (signedError) throw new Error(`Could not prepare published website media: ${signedError.message}`);
      signedMediaUrl = signedFile.signedUrl;
    }
    return {
      ...entry,
      section: entry.section as WebsiteSection,
      signed_media_url: signedMediaUrl,
    };
  }));
  return { available: true, entries };
});

export const getPublicWebsiteSettings = cache(async function getPublicWebsiteSettings() {
  const supabase = createPublicSupabaseServerClient();
  const { data, error } = await supabase.from('website_settings')
    .select('id,school_name,website_title,website_description,physical_address,postal_address,telephone,alternate_telephone,email,alternate_email,office_hours,map_url,social_links,footer_text,logo_path,favicon_path,navigation_visibility,updated_by,updated_at')
    .eq('id', 1)
    .maybeSingle();

  if (error?.code === 'PGRST205' || error?.code === '42P01') return null;
  if (error) throw new Error(`Could not load public website settings: ${error.message}`);
  return data;
});

export function isWebsiteSection(value: string): value is WebsiteSection {
  return [
    'home',
    'about',
    'academics',
    'student-life',
    'facilities',
    'admissions',
    'news',
    'events',
    'gallery',
    'contact',
  ].includes(value);
}
