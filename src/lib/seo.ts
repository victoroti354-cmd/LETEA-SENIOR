import type { Metadata } from 'next';

export const canonicalBase = 'https://www.leteaseniorschool.co.ke';

export function canonicalUrl(path = '') {
  return path ? `${canonicalBase}${path}` : canonicalBase;
}

export function publicMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const url = canonicalUrl(path);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: 'LETEA SENIOR SCHOOL',
      locale: 'en_KE',
      type: 'website',
      images: [{ url: canonicalUrl('/letea-school-crest.webp'), width: 256, height: 256, alt: 'LETEA SENIOR SCHOOL crest' }],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: [canonicalUrl('/letea-school-crest.webp')],
    },
  };
}

export const privatePageMetadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};
