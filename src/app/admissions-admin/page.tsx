import type { Metadata } from 'next';
import AdmissionsOverview from '@/components/admissions/AdmissionsOverview';

export const metadata: Metadata = {
  title: 'Admissions dashboard',
  robots: { index: false, follow: false },
};

export default function AdmissionsAdminPage() {
  return <main className="min-h-screen bg-mist px-4 py-8 sm:px-6 lg:px-8"><div className="mx-auto max-w-7xl"><AdmissionsOverview /></div></main>;
}
