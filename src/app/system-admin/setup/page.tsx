import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'System Setup | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default function FirstSuperAdminSetupPage() {
  redirect('/access/super-admin/login');
}
