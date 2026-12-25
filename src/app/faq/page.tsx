import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Frequently Asked Questions', description: 'Frequently asked questions about LETEA SENIOR SCHOOL.', path: '/faq' });

export default function FaqPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Information</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Frequently asked questions</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">Frequently asked questions will be maintained by the school admissions and communications teams. Contact the school for information that is not yet published.</p>
      </section>
    </PageShell>
  );
}
