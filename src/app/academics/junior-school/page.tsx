import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Junior School', description: 'Junior School pathways and learning information for Grades 7, 8 and 9 at LETEA SENIOR SCHOOL.', path: '/academics/junior-school' });

export default function JuniorSchoolPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Grades 7–9</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Junior School</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">This section is ready for the school-approved Junior School curriculum structure, learning areas and academic support services.</p>
      </section>
    </PageShell>
  );
}
