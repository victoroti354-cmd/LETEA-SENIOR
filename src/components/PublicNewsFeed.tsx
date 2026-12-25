import Link from 'next/link';
import { CalendarDays, Megaphone } from 'lucide-react';
import { createPublicSupabaseServerClient } from '@/lib/supabase/public';

function formatEventDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
}

export default async function PublicNewsFeed({ compact = false }: { compact?: boolean }) {
  const supabase = createPublicSupabaseServerClient();
  const now = new Date().toISOString();
  const [announcementResult, eventResult] = await Promise.all([
    supabase
      .from('announcements')
      .select('id,title,body,published_at')
      .not('published_at', 'is', null)
      .eq('audience', 'all')
      .order('published_at', { ascending: false })
      .limit(12),
    supabase
      .from('events')
      .select('id,title,body,location,starts_at')
      .not('published_at', 'is', null)
      .gte('starts_at', now)
      .order('starts_at', { ascending: true })
      .limit(12),
  ]);
  const announcements = announcementResult.error ? [] : announcementResult.data ?? [];
  const events = eventResult.error ? [] : eventResult.data ?? [];

  if (compact) {
    const items = [
      ...announcements.map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.body,
        type: 'Announcement',
      })),
      ...events.map((item) => ({
        id: item.id,
        title: item.title,
        detail: formatEventDate(item.starts_at),
        type: 'Upcoming event',
      })),
    ].slice(0, 3);

    return (
      <section className="bg-amber-50/70 py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 md:grid-cols-[.8fr_1.2fr] md:items-center">
          <div>
            <p className="section-label">From our school community</p>
            <h2 className="mt-3 text-3xl font-extrabold text-navy">News & upcoming events</h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">Published notices and public events from the live school database.</p>
            <Link href="/news" className="mt-5 inline-flex font-bold text-navy underline underline-offset-4">Visit news & events</Link>
          </div>
          <div className="space-y-3">
            {items.length ? items.map((item) => (
              <article key={`${item.type}-${item.id}`} className="rounded-xl border border-amber-200/80 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">{item.type}</p>
                <h3 className="mt-1 font-bold text-navy">{item.title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">{item.detail}</p>
              </article>
            )) : (
              <div className="rounded-xl border border-amber-200 bg-white p-5">
                <p className="font-bold text-navy">No public updates are published.</p>
                <p className="mt-1 text-sm text-slate-600">New school notices will appear here after publication.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
      <div className="grid gap-5 md:grid-cols-2">
        <article className="content-card p-7">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><Megaphone size={22} /></span>
          <h2 className="mt-5 text-xl font-bold text-navy">School announcements</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Published notices intended for the wider school community.</p>
          <div className="mt-4 divide-y divide-slate-100">
            {announcements.length ? announcements.map((item) => (
              <article key={item.id} className="py-3">
                <h3 className="text-sm font-bold text-navy">{item.title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">{item.body}</p>
              </article>
            )) : <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">No public announcements are currently published.</p>}
          </div>
        </article>
        <article className="content-card p-7">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><CalendarDays size={22} /></span>
          <h2 className="mt-5 text-xl font-bold text-navy">Upcoming events</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Published event information from the school calendar.</p>
          <div className="mt-4 divide-y divide-slate-100">
            {events.length ? events.map((item) => (
              <article key={item.id} className="py-3">
                <h3 className="text-sm font-bold text-navy">{item.title}</h3>
                <p className="mt-1 text-xs font-semibold text-slate-700">{formatEventDate(item.starts_at)}</p>
                {item.location && <p className="mt-1 text-xs text-slate-600">{item.location}</p>}
                {item.body && <p className="mt-1 text-sm leading-6 text-slate-600">{item.body}</p>}
              </article>
            )) : <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">No upcoming public events are currently published.</p>}
          </div>
        </article>
      </div>
      <div className="mt-7 text-center">
        <Link href="/contact" className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800">Contact the school</Link>
      </div>
    </section>
  );
}
