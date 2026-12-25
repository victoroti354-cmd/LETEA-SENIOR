import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageShell from '@/components/PageShell';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = createPublicSupabaseServerClient();
  const { data: resource } = await supabase
    .from('public_learning_resources')
    .select('title,description')
    .eq('id', id)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();

  if (!resource) {
    return { title: 'Learning Resource', robots: { index: false, follow: false } };
  }

  return publicMetadata({
    title: resource.title,
    description: resource.description || 'Approved learning resource from LETEA SENIOR SCHOOL.',
    path: `/learning-resources/${id}`,
  });
}

export default async function PublicLearningResourceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createPublicSupabaseServerClient();
  const { data: resource, error } = await supabase.from('public_learning_resources')
    .select('id,title,description,resource_type,grade_level,subject_name,topic,file_name,file_size_bytes,published_at')
    .eq('id', id)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (!resource || error) notFound();
  if (!resource.published_at) notFound();

  return (
    <PageShell>
      <section className="mx-auto max-w-4xl px-5 py-12 md:py-20">
        <Link href="/learning-resources" className="text-sm font-bold text-navy underline">All learning resources</Link>
        <article className="mt-5 rounded-3xl border border-slate-200 bg-white p-7 shadow-soft md:p-10">
          <p className="eyebrow text-amber-800">{resource.resource_type.replaceAll('_', ' ')}</p>
          <h1 className="mt-3 text-3xl font-extrabold text-navy md:text-4xl">{resource.title}</h1>
          <p className="mt-5 whitespace-pre-wrap text-base leading-8 text-slate-700">{resource.description || 'Free learning material published by LETEA Senior School.'}</p>
          <dl className="mt-7 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
            <div><dt className="text-xs font-bold uppercase text-slate-500">Grade</dt><dd className="mt-1 font-semibold text-slate-800">{resource.grade_level}</dd></div>
            <div><dt className="text-xs font-bold uppercase text-slate-500">Subject</dt><dd className="mt-1 font-semibold text-slate-800">{resource.subject_name}</dd></div>
            {resource.topic && <div><dt className="text-xs font-bold uppercase text-slate-500">Topic</dt><dd className="mt-1 font-semibold text-slate-800">{resource.topic}</dd></div>}
            <div><dt className="text-xs font-bold uppercase text-slate-500">File</dt><dd className="mt-1 font-semibold text-slate-800">{resource.file_name} · {Math.max(1, Math.round(resource.file_size_bytes / 1024))} KB</dd></div>
            <div><dt className="text-xs font-bold uppercase text-slate-500">Published</dt><dd className="mt-1 font-semibold text-slate-800">{new Date(resource.published_at).toLocaleDateString('en-KE')}</dd></div>
          </dl>
          <a href={`/api/public-learning-resources/${resource.id}/download`} className="mt-8 inline-flex rounded-lg bg-navy px-5 py-3 text-sm font-bold text-white">Download resource</a>
        </article>
      </section>
    </PageShell>
  );
}
