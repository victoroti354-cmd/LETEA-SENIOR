import type { Metadata } from 'next';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import PublicLearningResourcesBrowser from '@/components/PublicLearningResourcesBrowser';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 60;

export const metadata: Metadata = publicMetadata({
  title: 'Free Learning Resources',
  description: 'Browse approved and published LETEA SENIOR SCHOOL learning resources.',
  path: '/learning-resources',
});

export default async function LearningResourcesPage() {
  const supabase = createPublicSupabaseServerClient();
  const { data, error } = await supabase.from('public_learning_resources')
    .select('id,title,description,resource_type,grade_level,subject_name,topic,file_name,file_size_bytes,published_at')
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false })
    .limit(500);
  if (error && !['PGRST205', '42P01'].includes(error.code)) {
    throw new Error(`Could not load public learning resources: ${error.message}`);
  }
  const resources = (data ?? []).filter((resource): resource is typeof resource & { published_at: string } =>
    typeof resource.published_at === 'string',
  );

  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Free resources · Open to everyone</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">Learning resources for every curious mind.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">Browse free learning notes, revision materials and educational guides. No registration or portal login required.</p>
          <Link href="/contact" className="mt-7 inline-flex rounded-full bg-gold px-5 py-3 text-sm font-bold text-navy">Ask the school a question</Link>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-14 md:py-20">
        <PublicLearningResourcesBrowser resources={resources} />
      </section>
      <section className="bg-mist py-12"><div className="mx-auto max-w-7xl px-5"><p className="text-sm text-slate-600">Learning resources are reviewed before public release. Teachers submit resources for school review; only approved and published items appear here.</p></div></section>
    </PageShell>
  );
}
