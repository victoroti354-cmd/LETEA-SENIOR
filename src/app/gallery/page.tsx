import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import PublicGallery from '@/components/PublicGallery';
import { getPublishedWebsiteContent } from '@/lib/website-content';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

export const metadata: Metadata = publicMetadata({
  title: 'School Gallery',
  description: 'Browse published gallery content from LETEA SENIOR SCHOOL.',
  path: '/gallery',
});

export default async function Gallery() {
  const content = await getPublishedWebsiteContent('gallery');
  const images = content.entries
    .filter((entry) => entry.content_kind === 'gallery_item')
    .map((entry) => ({
      id: entry.id,
      title: entry.title,
      category: entry.category,
      signedMediaUrl: entry.signed_media_url,
      mediaUrl: entry.media_url,
      alt: entry.media_alt,
    }));
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Our community</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">A glimpse of school life.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">Explore visual stories from learning, creativity and student life at LETEA SENIOR SCHOOL.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-16 md:py-20">
        <p className="mb-7 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950"><strong>Publishing rule:</strong> only school-approved media may be displayed. Obtain the necessary consent before publishing identifiable learner photographs.</p>
        <PublicGallery images={images} />
      </section>
    </PageShell>
  );
}
