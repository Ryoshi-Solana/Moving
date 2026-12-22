import Link from 'next/link';

import { ResilienceStrip } from '@/components/ResilienceStrip';
import { RESILIENCE_STUDY } from '@/lib/resilience-study';
import { bandFor } from '@/lib/resilience';
import { getResilienceBoard } from '@/services/resilience-board';
import type { ResilienceBand } from '@/types';

const BAND_NOTE: Record<ResilienceBand, string> = { calm: 'calmest fifth', middle: '', wild: 'wildest fifth' };

/** The most traded coins from calm to wild, on the market page. */
export async function ResilienceRanking() {
  const board = await getResilienceBoard();
  const { checkedOn } = RESILIENCE_STUDY;
  return (
    <section id="resilience" className="mt-16 border-t border-line pt-12" aria-labelledby="calm-wild-title">
      <h2 id="calm-wild-title" className="display text-32 text-ink sm:text-44">
        Calm to wild
      </h2>
      <p className="mt-4 max-w-prose text-16 text-ink-2">
        The most traded coins by the size of a normal day. Since 2024 the calmest fifth beat the median coin over the next week in {checkedOn.calmBeats}% of cases, and
        the wildest fifth trailed it in {checkedOn.wildLags}%. Most of that comes from falling less when the market falls.{' '}
        <Link href="/methodology#resilience" className="link">
          See the full record
        </Link>
      </p>
      {board ? (
        <>
          <div className="mt-4">
            <ResilienceStrip board={board} />
          </div>
          <ol className="mt-8 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-5">
            {board.coins.map((c, i) => {
              const band = bandFor(i + 1, board.coins.length);
              return (
                <li key={c.symbol} className="border-b border-line">
                  <Link href={`/?q=${encodeURIComponent(c.symbol)}`} className="row-action group flex h-14 items-center gap-3">
                    <span className="num w-6 text-12 text-ink-3">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="num block truncate text-14 text-ink group-hover:text-accent">{c.symbol}</span>
                      {BAND_NOTE[band] ? <span className="block truncate text-12 text-ink-3">{BAND_NOTE[band]}</span> : null}
                    </span>
                    <span className="num text-13 text-ink-2">±{(c.volatility * 100).toFixed(1)}%</span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <p className="mt-6 max-w-prose text-13 text-ink-3">
            One standard deviation of the last 30 closed daily returns on Coinbase Exchange. Stablecoins and wrapped tokens are left out. Read at{' '}
            {new Date(board.fetchedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC.
          </p>
        </>
      ) : (
        <p className="mt-6 text-14 text-ink-2">The ranking could not be built just now. Try again in a few minutes.</p>
      )}
    </section>
  );
}
