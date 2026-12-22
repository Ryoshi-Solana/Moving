import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { Footer } from '@/components/Chrome';
import { MarketBoard } from '@/components/MarketBoard';
import { Masthead } from '@/components/Masthead';
import { ResilienceRanking } from '@/components/ResilienceRanking';
import { pageMeta } from '@/lib/site';
import { STUDY_VERDICT } from '@/lib/study-verdict';
import { getBoard } from '@/services/board';

export const metadata: Metadata = pageMeta({
  title: 'Crypto market trend and resilience · MOVING',
  description: 'Where large coins lean, which changed side this week, and how calm or wild the 30 most traded coins are.',
  path: '/market'
});

/** Served ready-made and rebuilt in the background, so no visitor waits on the venue. */
export const revalidate = 300;

export default async function MarketPage() {
  const board = await getBoard();
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto min-h-[calc(100svh-64px)] max-w-shell px-5 py-12 sm:px-8 sm:py-16">
        <p className="over">Market</p>
        <h1 className="display mt-4 text-44 text-ink sm:text-60">Which way the market is going</h1>
        <p className="mt-6 max-w-prose text-16 text-ink-2">
          The same rule as every dossier, run on large coins. It describes the trend the daily candles show now. It is not a forecast:{' '}
          {STUDY_VERDICT}.{' '}
          <Link href="/methodology#record" className="link">
            See how it has scored
          </Link>
          .
        </p>
        <MarketBoard board={board} />
        <Suspense fallback={<div className="skeleton mt-16 h-[640px]" role="status" aria-label="Loading resilience" />}>
          <ResilienceRanking />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
