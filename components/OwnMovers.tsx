'use client';

import { useMemo } from 'react';

import { useResilience } from '@/components/useReadings';
import { changeColor, TileHead } from '@/components/ui';
import { formatPercent } from '@/lib/format';
import { ownMovers, type OwnMover } from '@/lib/market-link';

/** The list itself, shared by the front page and the market page. */
export function OwnMoverList({ movers, onPick }: { movers: OwnMover[]; onPick?: (symbol: string) => void }) {
  if (movers.length === 0) return <p className="mt-5 max-w-prose text-16 text-ink-2">None right now. Every large coin is moving about as much as the market would have it move.</p>;
  return (
    <ol className={`-mx-3 mt-3 grid grid-cols-1 ${onPick ? '' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {movers.map((m) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-16 font-semibold leading-5 text-ink">{m.symbol}</span>
              <span className="num block truncate text-13 leading-4 text-ink-3">
                {formatPercent(m.change)} in all, {m.times.toFixed(1)}× a normal day
              </span>
            </span>
            <span className={`num text-18 font-semibold ${changeColor(m.own)}`}>
              {formatPercent(m.own)}
              <span className="sr-only"> its own</span>
            </span>
          </>
        );
        const shape = 'row-action flex h-14 w-full items-center gap-4 rounded-[16px] px-3 text-left';
        return (
          <li key={m.symbol}>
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
    <section aria-labelledby="own-title" className="tile flex flex-col md:min-h-[420px]">
      <TileHead id="own-title" title="Moving on their own" note="What is left of each move after the market's part." />
      {state.status === 'loading' ? (
        <div className="skeleton mt-4 min-h-[336px] flex-1" role="status" aria-label="Loading coins moving on their own" />
      ) : movers ? (
        <>
          <OwnMoverList movers={movers} onPick={onPick} />
          {movers.length > 0 && movers.length < 5 ? <p className="mt-auto pt-6 text-16 text-ink-2">Every other large coin is moving about as much as the market would have it move.</p> : null}
        </>
      ) : (
        <p className="mt-4 text-16 text-ink-2">This list is unavailable right now.</p>
      )}
    </section>
  );
}
