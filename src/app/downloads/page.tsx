import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Downloads', description: 'Approved LETEA SENIOR SCHOOL documents and public downloads.', path: '/downloads' });

export default function DownloadsPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Documents</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Downloads</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">No public documents are published until they are approved and uploaded through Supabase Storage.</p>
      </section>
    </PageShell>
  );
}
