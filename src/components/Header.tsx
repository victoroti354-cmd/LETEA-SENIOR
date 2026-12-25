import PublicHeaderClient from '@/components/PublicHeaderClient';
import { getPublicWebsiteSettings } from '@/lib/website-content';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';

export default async function Header() {
  const settings = await getPublicWebsiteSettings();
  let logoSrc: string | undefined;
  if (settings?.logo_path) {
    const supabase = createPublicSupabaseServerClient();
    const { data, error } = await supabase.storage
      .from('website-content-media')
      .createSignedUrl(settings.logo_path, 3600);
    if (error) throw new Error(`Could not load the website logo: ${error.message}`);
    logoSrc = data.signedUrl;
  }
  return <PublicHeaderClient navigationVisibility={settings?.navigation_visibility ?? {}} logoSrc={logoSrc} />;
}
