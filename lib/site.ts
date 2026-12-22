import type { Metadata } from 'next';

export const SITE_URL = 'https://www.whymoving.fun';

/**
 * The preview image for links to the site. Chat apps cache a preview by its
 * address, sometimes for good, so a new design needs a new file name.
 */
export const SHARE_IMAGE = { url: '/share/moving-2026-12.jpg', width: 1200, height: 630, alt: 'MOVING. Why is this coin moving?' };

/** Title, description, canonical address and link preview for one page, kept in step. */
export function pageMeta({ title, description, path, image = SHARE_IMAGE }: { title: string; description: string; path: string; image?: typeof SHARE_IMAGE }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, siteName: 'MOVING', url: path, type: 'website', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] }
  };
}
