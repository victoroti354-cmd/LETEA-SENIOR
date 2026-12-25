import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Compass, Heart, Lightbulb, ShieldCheck, UsersRound } from 'lucide-react';
import PageShell from '@/components/PageShell';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

const values = [
  { icon: Lightbulb, name: 'Curiosity', text: 'We value thoughtful questions, discovery and a desire to keep learning.' },
  { icon: ShieldCheck, name: 'Integrity', text: 'We encourage honesty, responsibility and respect in how we learn and live.' },
  { icon: Heart, name: 'Community', text: 'We grow stronger when we include, support and care for one another.' },
  { icon: Compass, name: 'Purpose', text: 'We help young people recognise their strengths and use them meaningfully.' },
];

export const metadata: Metadata = publicMetadata({
  title: 'About LETEA SENIOR SCHOOL',
  description: 'Learn about LETEA SENIOR SCHOOL, its learning community, values and draft school profile information awaiting verification.',
  path: '/about',
});

export default function About() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Who we are</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">Learning with purpose. Growing together.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">LETEA SENIOR SCHOOL is a learning community committed to helping students develop academically, socially and personally.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-[.8fr_1.2fr] md:py-24">
        <div><p className="section-label">Our story</p><h2 className="display-heading mt-4 text-3xl font-extrabold text-navy">A community built around possibility.</h2></div>
        <div className="space-y-5 text-sm leading-7 text-slate-600">
          <p>LETEA SENIOR SCHOOL brings learners, families, teachers and the wider community together around a shared purpose: helping young people grow in knowledge, character and confidence.</p>
          <p>Every learner arrives with their own strengths and ambitions. A thoughtful school experience gives them room to ask questions, practise new skills, build friendships and take responsibility for what comes next.</p>
          <p>The school&apos;s founding story and milestones belong to its community. We will publish those details here once they have been reviewed and approved by school leadership.</p>
        </div>
      </section>
      <section className="bg-mist py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-5">
          <p className="section-label">What guides us</p>
          <h2 className="display-heading mt-4 text-3xl font-extrabold text-navy md:text-4xl">Our vision, mission & values</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">These draft statements describe the aspirations behind this website. The school&apos;s official wording should be confirmed before publication.</p>
          <div className="mt-9 grid gap-5 md:grid-cols-2">
            <article className="rounded-2xl bg-navy p-7 text-white"><h3 className="text-xl font-bold">A draft vision</h3><p className="mt-3 text-sm leading-7 text-slate-200">A school community where every learner is encouraged to discover their potential and contribute with purpose.</p><p className="mt-4 text-[11px] text-white/60">Draft wording · leadership approval pending</p></article>
            <article className="rounded-2xl bg-white p-7"><h3 className="text-xl font-bold text-navy">A draft mission</h3><p className="mt-3 text-sm leading-7 text-slate-600">To provide a supportive learning environment that nurtures knowledge, integrity, curiosity and service.</p><p className="mt-4 text-[11px] text-slate-500">Draft wording · leadership approval pending</p></article>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {values.map(({ icon: Icon, name, text }) => <article key={name} className="rounded-2xl border border-slate-200 bg-white p-6"><Icon className="text-amber-800" size={22} /><h3 className="mt-4 font-bold text-navy">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-[.8fr_1.2fr] md:py-24">
        <div><p className="section-label">School profile</p><h2 className="mt-4 text-3xl font-extrabold text-navy">The details families should be able to trust.</h2><p className="mt-3 text-sm leading-7 text-slate-600">We are keeping official facts clearly marked until they are verified, rather than publishing guesses.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {['School history & registration', 'Location & contact information', 'Leadership & governance', 'Enrolment & school calendar'].map((item) => <div key={item} className="content-card flex items-center gap-3 p-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-800"><UsersRound size={17} /></span><div><h3 className="text-sm font-bold text-navy">{item}</h3>{item === 'Location & contact information' ? <Link href="/contact" className="mt-1 inline-block text-xs font-semibold text-amber-900 underline underline-offset-2">View school contacts</Link> : <p className="mt-1 text-xs text-slate-500">To be verified by school leadership</p>}</div></div>)}
        </div>
      </section>
      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-16 md:flex-row md:items-center md:justify-between">
        <div><h2 className="text-2xl font-extrabold text-navy">Get to know the learning experience</h2><p className="mt-2 text-sm text-slate-600">Explore academics, student life and admissions.</p></div>
        <div className="flex flex-wrap gap-3"><Link href="/academics" className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-3 text-sm font-bold text-white">Academics <ArrowRight size={16} /></Link><Link href="/admissions" className="rounded-full border border-slate-300 px-5 py-3 text-sm font-bold text-navy">Admissions</Link></div>
      </section>
      <WebsiteContentFeed section="about" />
    </PageShell>
  );
}
