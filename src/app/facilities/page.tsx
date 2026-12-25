import type { Metadata } from 'next';
import Link from 'next/link';
import { Accessibility, BookOpen, FlaskConical, HeartPulse, Monitor, School, Trophy } from 'lucide-react';
import PageShell from '@/components/PageShell';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

const facilities = [
  { icon: School, title: 'Learning spaces', text: 'Classrooms designed to support focused learning, discussion and collaboration.' },
  { icon: FlaskConical, title: 'Practical learning', text: 'Laboratory facilities and equipment should be confirmed with the school.' },
  { icon: BookOpen, title: 'Library & reading', text: 'A welcoming place to read, research and build independent learning habits.' },
  { icon: Monitor, title: 'Digital learning', text: 'Technology supports learning when it is safe, accessible and purposeful.' },
  { icon: Trophy, title: 'Sport & recreation', text: 'Spaces for physical activity, teamwork and healthy competition.' },
  { icon: HeartPulse, title: 'Student wellbeing', text: 'Safe, clean and supportive spaces are an important part of a positive school day.' },
  { icon: Accessibility, title: 'Access & inclusion', text: 'Families can ask about accessibility arrangements and individual support needs.' },
];

export const metadata: Metadata = publicMetadata({
  title: 'School Facilities',
  description: 'Learn about the learning, wellbeing and recreational facilities at LETEA SENIOR SCHOOL.',
  path: '/facilities',
});

export default function Facilities() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Our school environment</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">Spaces that support learning and growth.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">The school environment plays an important part in everyday life. Explore the facilities information families often want to know.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
        <p className="section-label">Facilities overview</p>
        <h2 className="display-heading mt-4 max-w-2xl text-3xl font-extrabold text-navy md:text-4xl">Designed around the learner.</h2>
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {facilities.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 p-7 shadow-soft"><span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><Icon size={22} /></span><h3 className="mt-5 text-lg font-bold text-navy">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{text}</p></article>)}
        </div>
        <p className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950">The specific campus facilities, accessibility arrangements and available equipment must be confirmed by school leadership. Descriptions above are general and are not an inventory or guarantee.</p>
      </section>
      <section className="bg-mist py-16 md:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 md:grid-cols-[1fr_auto] md:items-center">
          <div><p className="section-label">Visit the campus</p><h2 className="mt-4 text-2xl font-extrabold text-navy">See the learning environment for yourself.</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">Arrange a visit through verified school channels before travelling. Staff can confirm access, available facilities and any arrangements needed for your visit.</p></div>
          <Link href="/contact" className="inline-flex w-fit items-center justify-center rounded-full bg-navy px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800">Contact the school</Link>
        </div>
      </section>
      <WebsiteContentFeed section="facilities" />
    </PageShell>
  );
}
