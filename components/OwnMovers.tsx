'use client';

import { useMemo } from 'react';

import { useResilience } from '@/components/useReadings';
import { changeColor } from '@/components/ui';
import { formatPercent } from '@/lib/format';
import { ownMovers, type OwnMover } from '@/lib/market-link';

/** The list itself, shared by the front page and the market page. */
export function OwnMoverList({ movers, onPick }: { movers: OwnMover[]; onPick?: (symbol: string) => void }) {
  if (movers.length === 0) return <p className="mt-6 max-w-prose text-16 text-ink-2">None right now. Every large coin is moving about as much as the market would have it move.</p>;
  return (
    <ol className="mt-6 grid grid-cols-1 border-t border-line sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
      {movers.map((m) => {
        const body = (
          <>
            <span className="num w-[76px] shrink-0 truncate text-16 text-ink group-hover:text-accent">{m.symbol}</span>
            <span className="min-w-0 flex-1">
              <span className={`num block text-16 ${changeColor(m.own)}`}>{formatPercent(m.own)} its own</span>
              <span className="num block truncate text-13 text-ink-3">
                of {formatPercent(m.change)}, {m.times.toFixed(1)}× normal
              </span>
            </span>
            <span className="text-13 text-ink-3 group-hover:text-accent">Why?</span>
          </>
        );
        const shape = 'row-action group flex min-h-[68px] w-full items-center gap-4 text-left';
        return (
          <li key={m.symbol} className="border-b border-line">
            {onPick ? (
              <button type="button" onClick={() => onPick(m.symbol)} className={shape}>
                {body}
              </button>
            ) : (
              <a href={`/?q=${encodeURIComponent(m.symbol)}`} className={shape}>
                {body}
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function OwnMovers({ onPick }: { onPick: (symbol: string) => void }) {
  const state = useResilience();
  const coins = state.status === 'done' ? state.board?.coins : null;
  const movers = useMemo(() => (coins ? ownMovers(coins) : null), [coins]);
  return (
    <section aria-labelledby="own-title" className="border-b border-line">
      <div className="mx-auto max-w-shell px-5 py-12 sm:px-8 sm:py-16">
        <h2 id="own-title" className="display text-32 text-ink sm:text-44">
          Moving on their own today
        </h2>
        <p className="mt-3 max-w-prose text-16 text-ink-2">Large coins whose day the market does not explain. &ldquo;Its own&rdquo; is what is left after taking out how each one usually follows the market, set against its normal day.</p>
        {state.status === 'loading' ? (
          <div className="skeleton mt-6 h-[414px] sm:h-[207px] lg:h-[138px]" role="status" aria-label="Loading coins moving on their own" />
        ) : movers ? (
          <OwnMoverList movers={movers} onPick={onPick} />
        ) : (
          <p className="mt-6 text-16 text-ink-2">This list is unavailable right now.</p>
        )}
      </div>
    </section>
  );
}
