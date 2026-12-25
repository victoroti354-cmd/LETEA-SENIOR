import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookHeart, Dumbbell, HandHeart, Music2, ShieldCheck, UsersRound } from 'lucide-react';
import PageShell from '@/components/PageShell';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

const opportunities = [
  { icon: UsersRound, title: 'Clubs & societies', text: 'Spaces for learners to explore interests, share ideas and develop new skills together.' },
  { icon: Dumbbell, title: 'Sport & recreation', text: 'Opportunities to build teamwork, resilience and healthy habits through physical activity.' },
  { icon: Music2, title: 'Arts & culture', text: 'Room for creative expression, performance and appreciation of diverse perspectives.' },
  { icon: HandHeart, title: 'Leadership & service', text: 'Encouraging learners to take responsibility and make a positive contribution.' },
];

export const metadata: Metadata = publicMetadata({
  title: 'Student Life',
  description: 'Explore student wellbeing and co-curricular opportunities at LETEA SENIOR SCHOOL.',
  path: '/student-life',
});

export default function StudentLife() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Beyond the classroom</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">A place to find your people and your passions.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">Learning happens in many ways. A supportive school community gives young people opportunities to connect, contribute and discover what they enjoy.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
        <p className="eyebrow text-amber-800">Student experience</p>
        <h2 className="display-heading mt-4 max-w-2xl text-3xl font-extrabold text-navy md:text-4xl">Grow through participation.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">Clubs, sports and student leadership can help learners practise skills that complement classroom learning. The examples below are possibilities to discuss with the school, not a confirmed activity timetable.</p>
        <div className="mt-9 grid gap-5 sm:grid-cols-2">
          {opportunities.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 p-7"><span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><Icon size={22} /></span><h3 className="mt-5 text-lg font-bold text-navy">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{text}</p></article>)}
        </div>
        <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950">Possible activities such as debate, reading, science, arts, team sports and community service are illustrative. Ask the school which clubs, coaches and facilities are currently available.</p>
      </section>
      <section className="bg-mist py-16">
        <div className="mx-auto max-w-7xl px-5">
          <p className="section-label">Wellbeing & belonging</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-extrabold text-navy">Every student deserves to feel safe, known and supported.</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[{ icon: ShieldCheck, title: 'A respectful community', text: 'Clear expectations, inclusion and care help learners feel that they belong.' }, { icon: BookHeart, title: 'Support for learning', text: 'Encouragement and constructive guidance help students keep making progress.' }, { icon: HandHeart, title: 'A trusted conversation', text: 'Families should know how to raise a welfare concern through the school’s verified channels.' }].map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-6"><Icon size={22} className="text-amber-800" /><h3 className="mt-4 font-bold text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}
          </div>
          <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-950">The activities, welfare procedures and support contacts shown here are general guidance, not a confirmed inventory of school programmes. Please contact the school for current details.</p>
        </div>
      </section>
      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-16 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-2xl font-extrabold text-navy">Explore school life</h2><p className="mt-2 text-sm text-slate-600">Take a look at our facilities and community gallery.</p></div>
        <div className="flex flex-wrap gap-3"><Link href="/facilities" className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-3 text-sm font-bold text-white">Our facilities <ArrowRight size={16} /></Link><Link href="/gallery" className="rounded-full border border-slate-300 px-5 py-3 text-sm font-bold text-navy">School gallery</Link></div>
      </section>
      <WebsiteContentFeed section="student-life" />
    </PageShell>
  );
}
