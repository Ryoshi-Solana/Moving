import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // The share cards live under /api and link-preview crawlers must be able to fetch them.
      allow: ['/', '/api/card'],
      disallow: ['/api/']
    },
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
