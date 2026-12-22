// app/sitemap.ts
import { MetadataRoute } from 'next';
import { CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke';

  const staticPages = [
    '',
    '/academy',
    '/diagnostic',
    '/academy/hierarchy',
    '/academy/syllabus',
    '/academy/glossary',
    '/strategies',
    '/technology',
    '/connect',
    '/terminal',
    '/how-it-works',
    '/about',
    '/login',
    '/risk-and-performance',
    '/why-gold',
    '/tools/growth-calculator',
    '/legal/terms',
    '/legal/privacy',
    '/legal/risk-disclosure',
    '/legal/ib-disclosure',
    '/legal/complaints',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1.0 : route === '/academy' ? 0.9 : 0.8,
  }));

  const lessonPages = Array.from({ length: CURRICULUM_TOTAL_LESSONS }, (_, i) => ({
    url: `${baseUrl}/academy/lesson-${i + 1}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [...staticPages, ...lessonPages];
}
