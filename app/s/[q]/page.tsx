import type { Metadata } from 'next';

import { OpenDossier } from './OpenDossier';
import { sanitizeQuery } from '@/lib/asset-input';
import { pageMeta } from '@/lib/site';

/**
 * /s/SOL — the link people share. Crawlers read the preview card from the head;
 * people are sent straight on to the dossier at /?q=SOL.
 */

function clean(raw: string): string {
  try {
    return sanitizeQuery(decodeURIComponent(raw));
  } catch {
    return '';
  }
}

export async function generateMetadata({ params }: { params: Promise<{ q: string }> }): Promise<Metadata> {
  const q = clean((await params).q);
  const label = q.length > 12 && !q.includes(' ') ? `${q.slice(0, 6)}…${q.slice(-4)}` : q;
  const title = q ? `Why is ${label} moving? | MOVING` : 'MOVING';
  const description = 'The price, the reading, the trend, how calm the coin is and the evidence behind it, with every number traced to its source and time.';
  const image = `/api/card?q=${encodeURIComponent(q)}`;
  return {
    ...pageMeta({ title, description, path: `/s/${encodeURIComponent(q)}`, image: { url: image, width: 1200, height: 630, alt: title } }),
    robots: { index: false, follow: true }
  };
}

export default async function SharePage({ params }: { params: Promise<{ q: string }> }) {
  const q = clean((await params).q);
  return <OpenDossier query={q} />;
}
