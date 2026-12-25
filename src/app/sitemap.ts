import type { MetadataRoute } from 'next';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';

export const revalidate = 3600;

const publicRoutes = [
  '',
  '/about',
  '/about/history',
  '/about/leadership',
  '/academics',
  '/academics/junior-school',
  '/academics/senior-school',
  '/academics/cbe-curriculum',
  '/admissions',
  '/admissions/requirements',
  '/student-life',
  '/student-life/activities',
  '/facilities',
  '/gallery',
  '/news',
  '/learning-resources',
  '/contact',
  '/downloads',
  '/faq',
  '/privacy-policy',
  '/terms',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = publicRoutes.map((path) => ({
    url: `https://www.leteaseniorschool.co.ke${path}`,
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : path === '/learning-resources' ? 0.8 : 0.7,
  }));

  try {
    const supabase = createPublicSupabaseServerClient();
    const { data, error } = await supabase
      .from('public_learning_resources')
      .select('id,updated_at,published_at')
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString());

    if (!error) {
      for (const resource of data ?? []) {
        routes.push({
          url: `https://www.leteaseniorschool.co.ke/learning-resources/${resource.id}`,
          lastModified: resource.updated_at || resource.published_at || undefined,
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      }
    }
  } catch {
    // Public routes remain available even if Supabase configuration is unavailable.
  }

  return routes;
}
