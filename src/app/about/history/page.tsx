import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'School History', description: 'School history information for LETEA SENIOR SCHOOL, awaiting leadership verification.', path: '/about/history' });

export default function SchoolHistoryPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">About us</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">School history</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">The official founding story, milestones and school history have not been provided. This page will publish only leadership-approved facts and dates.</p>
      </section>
    </PageShell>
  );
}
