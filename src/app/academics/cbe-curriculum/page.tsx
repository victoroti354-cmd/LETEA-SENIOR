import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'CBE Curriculum', description: 'Competency-based learning information for LETEA SENIOR SCHOOL.', path: '/academics/cbe-curriculum' });

export default function CbeCurriculumPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Competency-based education</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">CBE curriculum</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">The school will publish the official strands, sub-strands, learning outcomes, core competencies, values and relevant contemporary issues only after verification against current Ministry of Education and KNEC guidance.</p>
      </section>
    </PageShell>
  );
}
