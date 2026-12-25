import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import PublicNewsFeed from '@/components/PublicNewsFeed';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 60;

export const metadata: Metadata = publicMetadata({
  title: 'News and Events',
  description: 'Browse published LETEA SENIOR SCHOOL announcements and school updates.',
  path: '/news',
});

export default function News() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Stay informed</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">News, notices & school events.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">A place for families and learners to find timely school updates and event information.</p>
        </div>
      </section>
      <PublicNewsFeed />
      <WebsiteContentFeed section="news" />
    </PageShell>
  );
}
