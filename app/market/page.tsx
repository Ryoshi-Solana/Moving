import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { Footer } from '@/components/Chrome';
import { MarketBoard } from '@/components/MarketBoard';
import { Masthead } from '@/components/Masthead';
import { OwnMoverList } from '@/components/OwnMovers';
import { ResilienceRanking } from '@/components/ResilienceRanking';
import { ownMovers } from '@/lib/market-link';
import { pageMeta } from '@/lib/site';
import { STUDY_VERDICT } from '@/lib/study-verdict';
import { getBoard } from '@/services/board';
import { getResilienceBoard } from '@/services/resilience-board';

/** Coins the market's move does not account for, from the same shared group. */
async function OwnToday() {
  const board = await getResilienceBoard();
  return (
    <section id="own" className="mt-16 border-t border-line pt-12" aria-labelledby="own-title">
      <h2 id="own-title" className="display text-32 text-ink sm:text-44">
        Moving on their own today
      </h2>
      <p className="mt-4 max-w-prose text-16 text-ink-2">
        What is left of each coin&apos;s day after taking out how it usually follows the market, set against its normal day.{' '}
        <Link href="/methodology#split" className="link">
          How the split works
        </Link>
      </p>
      {board ? <OwnMoverList movers={ownMovers(board.coins, 9)} /> : <p className="mt-6 text-14 text-ink-2">This list could not be built just now. Try again in a few minutes.</p>}
    </section>
  );
}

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
        <Suspense fallback={<div className="skeleton mt-16 h-[300px]" role="status" aria-label="Loading coins moving on their own" />}>
          <OwnToday />
        </Suspense>
        <Suspense fallback={<div className="skeleton mt-16 h-[640px]" role="status" aria-label="Loading resilience" />}>
          <ResilienceRanking />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
