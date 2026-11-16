import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke';

  const disallowedPrivate = [
    '/admin',
    '/admin/*',
    '/admin-secure-x9f8k2',
    '/admin-secure-x9f8k2/*',
    '/control',
    '/terminal',
    '/terminal/*',
    '/api/*',
  ];

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: disallowedPrivate,
      },
      // Generative Engine Optimization (GEO) & AI Crawlers explicit whitelist
      {
        userAgent: [
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'ClaudeBot',
          'anthropic-ai',
          'PerplexityBot',
          'Google-Extended',
          'Applebot-Extended',
          'cohere-ai',
          'Diffbot',
        ],
        allow: [
          '/',
          '/academy',
          '/academy/*',
          '/why-gold',
          '/strategies',
          '/technology',
          '/tools/growth-calculator',
          '/how-it-works',
          '/about',
          '/llms.txt',
          '/sitemap.xml',
        ],
        disallow: disallowedPrivate,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
