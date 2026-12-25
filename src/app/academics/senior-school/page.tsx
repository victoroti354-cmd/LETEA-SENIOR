import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Senior School', description: 'Senior School pathways for Grades 10, 11 and 12 at LETEA SENIOR SCHOOL.', path: '/academics/senior-school' });

export default function SeniorSchoolPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Grades 10–12</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Senior School</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">Official pathways, learning areas, subject combinations and progression guidance must be supplied and approved before publication.</p>
      </section>
    </PageShell>
  );
}
