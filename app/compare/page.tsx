import type { Metadata } from 'next';

import { Footer } from '@/components/Chrome';
import { Compare } from '@/components/Compare';
import { Masthead } from '@/components/Masthead';
import { compareQueries } from '@/lib/compare';
import { pageMeta } from '@/lib/site';

export const metadata: Metadata = pageMeta({
  title: 'Compare coins · MOVING',
  description: 'Up to four coins side by side: the same figures, the same rules, and the differences in how each was measured.',
  path: '/compare'
});

export default async function ComparePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.set(name, value);
  }
  const initial = compareQueries(params);
  return (
    <>
      <Masthead />
      <main id="main" className="min-h-[calc(100svh-64px)]">
        {/* Keyed so a link to another comparison starts fresh. */}
        <Compare key={initial.join('|')} initial={initial} />
      </main>
      <Footer />
    </>
  );
}
