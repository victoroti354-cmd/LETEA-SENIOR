import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowRight, BookOpen, GraduationCap, HeartHandshake, MoveUpRight } from 'lucide-react';
import PageShell from '@/components/PageShell';
import PublicNewsFeed from '@/components/PublicNewsFeed';
import SchoolLogo from '@/components/SchoolLogo';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

const highlights = [
  { icon: BookOpen, title: 'Purposeful learning', text: 'A supportive environment where curiosity, effort and a love of learning can grow.' },
  { icon: HeartHandshake, title: 'Character matters', text: 'Encouraging respect, responsibility and care for one another in our community.' },
  { icon: GraduationCap, title: 'Ready for what’s next', text: 'Helping every learner build confidence, discover strengths and prepare for the future.' },
];

export const metadata: Metadata = publicMetadata({
  title: 'LETEA SENIOR SCHOOL',
  description: 'Learn about LETEA SENIOR SCHOOL, our learning approach, student life, facilities and admissions information.',
  path: '/',
});

export default function Home() {
  return (
    <PageShell>
      <section className="hero relative overflow-hidden bg-navy text-white">
        <div className="hero-photo absolute inset-0" aria-hidden="true" />
        <div className="hero-shade absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid min-h-[650px] max-w-7xl items-center gap-12 px-5 py-20 md:min-h-[710px] md:grid-cols-[1.05fr_.95fr] md:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow mb-6 inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-[.2em] text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" /> A place to learn and thrive
            </p>
            <h1 className="text-5xl font-extrabold leading-[1.06] tracking-tight md:text-7xl">Discover your potential. <span className="text-amber-300">Shape your future.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-slate-100 md:text-lg">Welcome to LETEA SENIOR SCHOOL — a community committed to learning, character and helping every student take their next step with confidence.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/admissions" className="button-gold inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-navy">Explore admissions <ArrowRight size={17} /></Link>
              <Link href="/about" className="inline-flex items-center gap-2 rounded-full border border-white/50 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">Discover our school</Link>
            </div>
            <a href="#welcome" className="mt-12 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-white/75 hover:text-white">Scroll to explore <ArrowDown size={15} /></a>
          </div>
          <div className="hidden md:block">
            <div className="ml-auto max-w-sm rounded-3xl border border-white/25 bg-white/10 p-6 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/20 pb-5">
                <span className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">Our promise</span>
                <MoveUpRight size={19} className="text-amber-200" />
              </div>
              <p className="mt-6 text-2xl font-semibold leading-9">Every learner deserves the chance to grow, contribute and succeed.</p>
              <p className="mt-5 text-sm leading-6 text-slate-200">We bring learning and character together in a welcoming school community.</p>
              <div className="mt-7 flex items-center gap-3">
                <SchoolLogo height={54} />
                <div><p className="text-sm font-bold">LETEA SENIOR SCHOOL</p><p className="text-xs text-white/70">With knowledge, we soar</p></div>
              </div>
            </div>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-white/10 to-transparent" />
      </section>

      <section id="welcome" className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-[.8fr_1.2fr] md:py-24">
        <div>
          <p className="eyebrow text-amber-800">Welcome to LETEA</p>
          <h2 className="display-heading mt-4 text-3xl font-extrabold leading-tight text-navy md:text-5xl">A strong foundation for tomorrow.</h2>
        </div>
        <div className="max-w-2xl self-end">
          <p className="text-base leading-8 text-slate-600">Choosing a school is an important decision. We invite families to discover our approach to education, learn about school life and get in touch with our team to find out more.</p>
          <Link href="/about" className="link-arrow mt-6 inline-flex items-center gap-2 text-sm font-bold text-navy">Get to know us <ArrowRight size={16} /></Link>
        </div>
      </section>

      <section className="bg-mist py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-5">
          <div className="max-w-2xl">
            <p className="eyebrow text-amber-800">Why learn at LETEA?</p>
            <h2 className="display-heading mt-4 text-3xl font-extrabold text-navy md:text-4xl">Room to learn. Space to become.</h2>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {highlights.map(({ icon: Icon, title, text }, index) => (
              <article key={title} className="feature-card group rounded-2xl border border-slate-200/80 bg-white p-7 shadow-soft">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-800"><Icon size={22} /></span>
                  <span className="text-xs font-bold tracking-widest text-slate-400">0{index + 1}</span>
                </div>
                <h3 className="mt-6 text-xl font-bold text-navy">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-20 md:grid-cols-2 md:py-24">
        <article className="rounded-3xl bg-navy p-8 text-white md:p-10">
          <p className="eyebrow text-amber-200">What guides us</p>
          <h2 className="mt-4 text-3xl font-extrabold">Our vision & mission</h2>
          <p className="mt-4 text-sm leading-7 text-slate-200">Our school is guided by a commitment to meaningful learning, personal growth and service to the community.</p>
          <p className="mt-4 text-xs leading-5 text-white/60">Official vision and mission statements should be confirmed by school leadership before publication.</p>
          <Link href="/about" className="link-arrow mt-7 inline-flex items-center gap-2 text-sm font-bold text-amber-200">About our school <ArrowRight size={16} /></Link>
        </article>
        <article className="rounded-3xl border border-slate-200 bg-white p-8 md:p-10">
          <p className="eyebrow text-amber-800">Learning at LETEA</p>
          <h2 className="mt-4 text-3xl font-extrabold text-navy">A curriculum for curious minds.</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">Explore our learning approach and find out how we support students in the classroom and beyond.</p>
          <Link href="/academics" className="link-arrow mt-7 inline-flex items-center gap-2 text-sm font-bold text-navy">Explore academics <ArrowRight size={16} /></Link>
        </article>
      </section>

      <section className="bg-mist py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"><div><p className="section-label">Discover school life</p><h2 className="mt-3 text-3xl font-extrabold text-navy">Learning reaches beyond the classroom.</h2></div><Link href="/student-life" className="text-sm font-bold text-navy underline underline-offset-4">Explore student life</Link></div>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {[['Academic life', 'Explore how a thoughtful learning approach can help young people build knowledge and confidence.', '/academics'], ['Student life', 'Discover the kinds of co-curricular experiences families can ask the school about.', '/student-life'], ['Learning spaces', 'Find information about campus facilities and arrange a visit through verified channels.', '/facilities']].map(([title, text, href]) => <Link key={title} href={href} className="content-card group p-6 transition hover:-translate-y-1 hover:shadow-soft"><h3 className="text-lg font-bold text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p><span className="mt-4 inline-flex text-xs font-bold text-amber-800 group-hover:underline">Learn more →</span></Link>)}
          </div>
        </div>
      </section>

      <PublicNewsFeed compact />

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-[1.15fr_.85fr] md:items-center md:py-24">
        <div>
          <p className="eyebrow text-amber-800">Your next chapter</p>
          <h2 className="display-heading mt-4 text-3xl font-extrabold text-navy md:text-4xl">Considering LETEA for your child?</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-slate-600">Learn about the admissions process and contact the school. Application submissions are stored for authorised school review; official school details are still being confirmed.</p>
        </div>
        <div className="flex flex-wrap gap-3 md:justify-end">
          <Link href="/admissions" className="button-gold inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-navy">Admissions information <ArrowRight size={16} /></Link>
          <Link href="/contact" className="rounded-full border border-slate-300 px-6 py-3.5 text-sm font-bold text-navy transition hover:border-navy">Contact us</Link>
        </div>
      </section>
      <WebsiteContentFeed section="home" />
    </PageShell>
  );
}
