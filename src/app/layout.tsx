import type { Metadata } from 'next';
import './globals.css';
import { schoolIdentity } from '@/lib/school-config';
import { canonicalBase, canonicalUrl } from '@/lib/seo';

const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(canonicalBase),
  title: {
    default: 'LETEA SENIOR SCHOOL | Learn. Lead. Succeed.',
    template: '%s | LETEA SENIOR SCHOOL',
  },
  description: 'Discover LETEA SENIOR SCHOOL, its learning approach, admissions information, facilities and student life.',
  keywords: ['LETEA SENIOR SCHOOL', 'secondary school Kenya', 'senior school Kenya', 'school admissions Kakuma', 'LET EA Senior School'],
  alternates: { canonical: canonicalBase },
  openGraph: {
    title: 'LETEA SENIOR SCHOOL | Learn. Lead. Succeed.',
    description: 'Discover LETEA SENIOR SCHOOL, its learning approach, admissions information, facilities and student life.',
    url: canonicalBase,
    siteName: 'LETEA SENIOR SCHOOL',
    locale: 'en_KE',
    type: 'website',
    images: [{ url: canonicalUrl('/letea-school-crest.webp'), width: 256, height: 256, alt: 'LETEA SENIOR SCHOOL crest' }],
  },
  twitter: {
    card: 'summary',
    title: 'LETEA SENIOR SCHOOL | Learn. Lead. Succeed.',
    description: 'Discover LETEA SENIOR SCHOOL, its learning approach, admissions information, facilities and student life.',
    images: [canonicalUrl('/letea-school-crest.webp')],
  },
  icons: {
    icon: [{ url: '/favicon.png', type: 'image/png', sizes: '64x64' }],
    apple: [{ url: '/favicon.png', type: 'image/png', sizes: '64x64' }],
  },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const schoolJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'School',
    name: schoolIdentity.name,
    url: canonicalBase,
    logo: canonicalUrl(schoolIdentity.crestPath),
    telephone: schoolIdentity.telephone,
    email: schoolIdentity.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: schoolIdentity.postalAddress,
      addressLocality: 'Kakuma',
      addressCountry: 'KE',
    },
  };

  return (
    <html lang="en-KE" data-scroll-behavior="smooth">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schoolJsonLd) }} />
        {children}
      </body>
    </html>
  );
}
