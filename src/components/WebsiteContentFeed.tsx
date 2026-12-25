import Image from 'next/image';
import Link from 'next/link';
import type { WebsiteSection } from '@/lib/website-content';
import { getPublishedWebsiteContent } from '@/lib/website-content';

const sectionTitles: Record<WebsiteSection, string> = {
  home: 'From the school',
  about: 'More about our school',
  academics: 'Academic programmes and updates',
  'student-life': 'Student life',
  facilities: 'Our facilities',
  admissions: 'Admissions information',
  news: 'Latest news',
  events: 'School events',
  gallery: 'School gallery',
  contact: 'Contact information',
};

export default async function WebsiteContentFeed({ section }: { section: WebsiteSection }) {
  const { available, entries } = await getPublishedWebsiteContent(section);
  if (!available) {
    return (
      <section className="mx-auto max-w-7xl px-5 py-5">
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Website-managed content is awaiting database setup. Existing school information remains available.
        </p>
      </section>
    );
  }
  if (!entries.length) return null;

  return (
    <section className="mx-auto max-w-7xl px-5 py-14 md:py-18">
      <p className="section-label">Published by LETEA Senior School</p>
      <h2 className="mt-3 text-3xl font-extrabold text-navy">{sectionTitles[section]}</h2>
      <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry) => (
          <article key={entry.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
            {entry.signed_media_url && (
              <div className="relative aspect-[16/9] bg-slate-100">
                <Image
                  src={entry.signed_media_url}
                  alt={entry.media_alt || entry.title}
                  fill
                  unoptimized
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                />
              </div>
            )}
            <div className="p-6">
              {entry.category && <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{entry.category}</p>}
              <h3 className="mt-2 text-lg font-bold text-navy">{entry.title}</h3>
              {entry.summary && <p className="mt-2 text-sm font-semibold leading-6 text-slate-700">{entry.summary}</p>}
              {entry.body && <div className="mt-3 space-y-3 text-sm leading-7 text-slate-600">{entry.body.split(/\r?\n/).filter(Boolean).map((paragraph, index) => <p key={`${entry.id}-${index}`}>{paragraph}</p>)}</div>}
              {entry.media_url && <Link href={entry.media_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex text-sm font-bold text-navy underline">View related media</Link>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
