import type { Metadata } from 'next';
import PageShell from '@/components/PageShell';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({ title: 'Privacy Policy', description: 'Privacy and personal data information for LETEA SENIOR SCHOOL.', path: '/privacy-policy' });

export default function PrivacyPolicyPage() {
  return (
    <PageShell>
      <section className="page-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-20 md:py-28">
          <p className="eyebrow text-amber-200">Legal</p>
          <h1 className="display-heading mt-4 text-4xl font-extrabold md:text-6xl">Privacy policy</h1>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
        <p className="text-sm leading-7 text-slate-600">The final privacy notice must be approved by LETEA SENIOR SCHOOL and its authorised data protection representative. It should describe collection, purpose, lawful basis, retention, disclosure, learner and guardian rights, security measures and contact details.</p>
      </section>
    </PageShell>
  );
}
