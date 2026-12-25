import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: {
    default: 'LETEA SENIOR SCHOOL | Learn. Lead. Succeed.',
    template: '%s | LETEA SENIOR SCHOOL',
  },
  description: 'Discover LETEA SENIOR SCHOOL, our learning approach, student life and admissions information.',
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
