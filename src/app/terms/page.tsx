import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Terms and Conditions', description: 'Website terms for LETEA SENIOR SCHOOL.', path: '/terms' });

export default function TermsPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Legal</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Terms and conditions</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">Website terms and school portal acceptable-use terms require legal and school approval before publication.</p>
      </section>
    </PageShell>
  );
}
