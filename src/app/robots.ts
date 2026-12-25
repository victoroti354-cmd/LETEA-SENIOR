import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/login',
        '/auth',
        '/change-password',
        '/profile',
        '/notifications',
        '/invite',
        '/verify-report',
        '/system-admin',
        '/admin',
        '/academics-admin',
        '/admissions-admin',
        '/deputy-principal',
        '/finance-admin',
        '/hod',
        '/ict-admin',
        '/teacher',
        '/student',
        '/parent',
        '/api/',
      ],
    },
    sitemap: 'https://www.leteaseniorschool.co.ke/sitemap.xml',
  };
}
