import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'System Admin Sign In | LETEA SENIOR SCHOOL',
  robots: { index: false, follow: false },
};

export default function SystemAdminLoginPage() {
  redirect('/access/super-admin/login');
}