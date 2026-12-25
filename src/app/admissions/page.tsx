import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import PageShell from '@/components/PageShell';
import WebsiteContentFeed from '@/components/WebsiteContentFeed';
import { publicMetadata } from '@/lib/seo';

export const revalidate = 300;

export const metadata: Metadata = publicMetadata({
  title: 'Admissions at LETEA SENIOR SCHOOL',
  description: 'Learn how placement reporting and in-person registration work at LETEA SENIOR SCHOOL.',
  path: '/admissions',
});

export default function Admissions() {
  return <PageShell>
    <section className="page-hero text-white"><div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
      <p className="eyebrow text-amber-200">Join our community</p><h1 className="display-heading mt-4 max-w-3xl text-4xl font-extrabold md:text-6xl">Admissions after placement.</h1>
      <p className="mt-6 max-w-2xl text-base leading-8 text-slate-200">Students receive government placement first, then report physically to the school. Our authorised Admissions staff will help complete registration in person.</p>
    </div></section>
    <section className="mx-auto max-w-5xl px-5 py-16">
      <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-soft md:p-10">
        <p className="section-label">In-person registration</p><h2 className="mt-3 text-2xl font-extrabold text-navy">What to bring</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">{['Government placement details', 'Student identification and date-of-birth details', 'Previous school information, if available', 'Guardian contact details'].map((item) => <li key={item} className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-amber-800" />{item}</li>)}</ul>
        <p className="mt-6 text-sm leading-7 text-slate-600">No online student application is accepted through this website. The school records student and guardian details when the student reports in person.</p>
        <Link href="/contact" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">Contact the school <ArrowRight size={16} /></Link>
      </div>
    </section>
    <WebsiteContentFeed section="admissions" />
  </PageShell>;
}
