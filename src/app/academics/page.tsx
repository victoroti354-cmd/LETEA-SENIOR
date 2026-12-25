import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, Brain, CheckCircle2, GraduationCap, UsersRound } from 'lucide-react';
import PageShell from '@/components/PageShell';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

const approach = [
  { icon: BookOpenCheck, title: 'Build strong foundations', text: 'Encouraging consistent study habits, clear understanding and confidence to ask questions.' },
  { icon: Brain, title: 'Think deeply', text: 'Learning should foster curiosity, problem-solving and the ability to apply new ideas.' },
  { icon: UsersRound, title: 'Learn together', text: 'Respectful collaboration helps students share perspectives and support one another.' },
];

export const metadata: Metadata = publicMetadata({
  title: 'Academics at LETEA SENIOR SCHOOL',
  description: 'Explore LETEA SENIOR SCHOOL’s learning approach and questions about curriculum and subject options.',
  path: '/academics',
});

export default function Academics() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Learning & teaching</p>
          <h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">Learning for a changing world.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">We believe every student should be supported to think, explore and make progress. Discover our learning approach and the academic information families need.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-20 md:py-24">
        <p className="section-label">How we learn</p>
        <h2 className="display-heading mt-4 max-w-2xl text-3xl font-extrabold text-navy md:text-4xl">A thoughtful, supportive approach to teaching.</h2>
        <div className="mt-9 grid gap-5 md:grid-cols-3">
          {approach.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 p-7 shadow-soft"><span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><Icon size={22} /></span><h3 className="mt-5 text-lg font-bold text-navy">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{text}</p></article>)}
        </div>
      </section>
      <section className="bg-mist py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-5">
          <div className="grid gap-10 lg:grid-cols-[.9fr_1.1fr]">
            <div><p className="section-label">Curriculum & pathways</p><h2 className="mt-4 text-3xl font-extrabold text-navy">A broad foundation for future choices.</h2><p className="mt-4 text-sm leading-7 text-slate-600">Kenyan secondary education continues to evolve. The exact curriculum, approved learning areas, subject combinations, pathways and examination arrangements for LETEA SENIOR SCHOOL must be confirmed by the school before families rely on them.</p><Link href="/contact" className="link-arrow mt-5 inline-flex items-center gap-2 text-sm font-bold text-navy">Ask an academic question <ArrowRight size={16} /></Link></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
              <h3 className="font-bold text-navy">What families can ask us</h3>
              <ul className="mt-5 space-y-4">{['Which curriculum and learning pathways are currently offered?', 'Which subjects and combinations are available at each level?', 'How are assessments, feedback and progress shared?', 'What academic support is available to learners?'].map((question) => <li key={question} className="flex items-start gap-3 text-sm leading-6 text-slate-600"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-amber-700" />{question}</li>)}</ul>
              <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">Subject lists, exam results and performance claims are not published until verified.</p>
            </div>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[['Knowledge & understanding', 'Build secure foundations and connect ideas across learning.'], ['Skills & application', 'Practise analysis, communication, problem-solving and creativity.'], ['Character & responsibility', 'Develop self-management, integrity and respect for others.']].map(([title, text]) => <article key={title} className="content-card p-6"><span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-800"><GraduationCap size={21} /></span><h3 className="mt-4 font-bold text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}
          </div>
          <div className="mt-10 rounded-2xl border border-amber-200 bg-white p-6 md:p-8">
            <p className="section-label">Illustrative learning areas</p>
            <h3 className="mt-3 text-xl font-bold text-navy">Examples only — not a confirmed LETEA subject list</h3>
            <div className="mt-5 flex flex-wrap gap-2">{['Languages & communication', 'Mathematics', 'Sciences', 'Humanities', 'Creative & practical learning', 'Physical education'].map((area) => <span key={area} className="rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700">{area}</span>)}</div>
            <p className="mt-4 text-xs leading-5 text-slate-500">Subject names, available combinations, grade levels and curriculum pathways require confirmation by school leadership and relevant Kenyan education guidance.</p>
          </div>
        </div>
      </section>
      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-16 md:flex-row md:items-center md:justify-between">
        <div><h2 className="text-2xl font-extrabold text-navy">Find out about joining our school</h2><p className="mt-2 text-sm text-slate-600">Our admissions page includes a local-only demo application.</p></div>
        <Link href="/admissions" className="inline-flex w-fit items-center gap-2 rounded-full bg-gold px-6 py-3 text-sm font-bold text-navy">Admissions information <ArrowRight size={16} /></Link>
      </section>
      <WebsiteContentFeed section="academics" />
    </PageShell>
  );
}
