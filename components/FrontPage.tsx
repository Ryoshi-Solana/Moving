'use client';

import Link from 'next/link';
import { forwardRef } from 'react';

import { CoinLogo } from '@/components/CoinLogo';
import { CommandSearch } from '@/components/CommandSearch';
import { MoveField } from '@/components/MoveField';
import { Mood } from '@/components/Mood';
import { OwnMovers } from '@/components/OwnMovers';
import { Screens } from '@/components/Screens';
import { Stories } from '@/components/Stories';
import { changeColor, TileHead } from '@/components/ui';
import { useMarketContext, type MarketFeedsPayload } from '@/components/useMarketFeeds';
import { formatPercent, formatPrice } from '@/lib/format';
import { marketBreadth } from '@/lib/pulse';
import type { RecentQuery } from '@/lib/recent';

interface Props {
  input: string;
  onInput: (value: string) => void;
  onSubmit: (query: string) => void;
  loading: boolean;
  recent: RecentQuery[];
  onClearRecent: () => void;
  feeds: { status: 'loading' | 'ready' | 'error'; data: MarketFeedsPayload | null };
  onPick: (symbol: string) => void;
}

/**
 * The front page: the question, the search, and right under it the answer for
 * the day's largest moves. The market around them follows.
 */
export const FrontPage = forwardRef<HTMLInputElement, Props>(function FrontPage(
  { input, onInput, onSubmit, loading, recent, onClearRecent, feeds, onPick },
  inputRef
) {
  const field = feeds.data?.field ?? null;

  return (
    <div className="mx-auto max-w-shell space-y-3 px-4 sm:space-y-4 sm:px-8">
      <section aria-labelledby="hero-title" className="grid grid-cols-1 items-end gap-6 pb-4 pt-6 sm:pb-6 sm:pt-10 lg:grid-cols-12 lg:gap-8">
        <h1 id="hero-title" className="display text-44 text-ink min-[380px]:text-52 sm:text-76 lg:col-span-7">
          Why is this
          <br />
          coin moving?
        </h1>
        <div className="min-w-0 lg:col-span-5">
          <CommandSearch ref={inputRef} value={input} onChange={onInput} onSubmit={onSubmit} loading={loading} recent={recent} onClearRecent={onClearRecent} />
        </div>
      </section>

      <Stories onPick={onPick} />

      <Mood />

      <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3">
        <MarketToday feeds={feeds} />
        <MostActive feeds={feeds} onPick={onPick} />
        <OwnMovers onPick={onPick} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <section aria-labelledby="field-title" className="tile lg:col-span-7">
          <TileHead id="field-title" title="Price against volume" note="Every large coin today. A move with volume behind it means more." />
          <div className="mt-5">
            {feeds.status === 'loading' ? (
              <div className="skeleton aspect-[640/420] w-full" aria-label="Loading the move field" />
            ) : field && field.length > 0 ? (
              <MoveField points={field} asOf={feeds.data?.asOf ?? null} onPick={onPick} />
            ) : (
              <p className="flex aspect-[640/420] w-full items-center justify-center px-6 text-center text-16 text-ink-2">The market overview is unavailable right now. Search still works.</p>
            )}
          </div>
        </section>
        <section id="screens" aria-labelledby="screens-title" className="tile lg:col-span-5">
          <TileHead id="screens-title" title="Worth a closer look" note="Four fixed rules over the top 100. Each coin says why it qualified." />
          <div className="mt-5">
            <Screens boards={feeds.data?.boards ?? null} status={feeds.status} onPick={onPick} />
          </div>
        </section>
      </div>
    </div>
  );
});

/** How many coins rose, and the figures the whole market is judged by. */
function MarketToday({ feeds }: { feeds: Props['feeds'] }) {
  const context = useMarketContext();
  const breadth = marketBreadth(feeds.data?.field);
  const btc = context?.btc ?? null;
  const global = context?.global ?? null;
  const loading = feeds.status === 'loading' || context === null;

  const rows: Array<{ label: string; value: string; className?: string }> = [];
  if (breadth) rows.push({ label: 'Typical large coin', value: formatPercent(breadth.median), className: changeColor(breadth.median) });
  if (btc) rows.push({ label: `Bitcoin, ${formatPrice(btc.price)}`, value: formatPercent(btc.percentChange24h), className: changeColor(btc.percentChange24h) });
  if (global?.marketCapChange24h != null) rows.push({ label: 'Total market value', value: formatPercent(global.marketCapChange24h), className: changeColor(global.marketCapChange24h) });
  if (global?.btcDominance != null) rows.push({ label: 'Bitcoin’s share of it', value: `${global.btcDominance.toFixed(1)}%` });

  return (
    <section aria-labelledby="today-title" className="tile flex flex-col md:min-h-[420px] md:max-lg:col-span-2 md:max-lg:min-h-0">
      <TileHead id="today-title" title="The market today" />
      {loading ? (
        <div className="skeleton mt-5 min-h-[240px] flex-1" role="status" aria-label="Loading the market" />
      ) : rows.length === 0 ? (
        <p className="mt-5 text-16 text-ink-2">Market-wide figures are unavailable right now. Search still works.</p>
      ) : (
        <>
          {breadth ? (
            <div className="mt-6">
              <p className="display num text-60 text-ink">
                {breadth.up}
                <span className="ml-2 text-18 font-medium tracking-normal text-ink-2">of {breadth.total} coins are up</span>
              </p>
              <div className="mt-5 flex h-4 gap-1" aria-hidden="true">
                {breadth.up ? <span className="rounded-full bg-pos" style={{ flexGrow: breadth.up }} /> : null}
                {breadth.flat ? <span className="rounded-full bg-ink-3" style={{ flexGrow: breadth.flat }} /> : null}
                {breadth.down ? <span className="rounded-full bg-neg" style={{ flexGrow: breadth.down }} /> : null}
              </div>
            </div>
          ) : null}
          <dl className="mt-auto pt-6">
            {rows.map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-4 py-2">
                <dt className="text-16 text-ink-2">{r.label}</dt>
                <dd className={`num text-18 font-semibold ${r.className ?? 'text-ink'}`}>{r.value}</dd>
              </div>
            ))}
          </dl>
          <Link href="/market" className="link mt-3 inline-flex min-h-[44px] items-center self-start text-16 font-medium">
            See the whole market
          </Link>
        </>
      )}
    </section>
  );
}

const ACTIVE_ROWS = 6;

/** What is busiest right now, one tap from its dossier. */
function MostActive({ feeds, onPick }: { feeds: Props['feeds']; onPick: (symbol: string) => void }) {
  const list = feeds.data?.trending ?? null;
  return (
    <section aria-labelledby="active-title" className="tile flex flex-col md:min-h-[420px]">
      <TileHead id="active-title" title="Most active" note="By size of move and volume. Not a pick." />
      {feeds.status === 'loading' ? (
        <div className="skeleton mt-4 min-h-[336px] flex-1" role="status" aria-label="Loading most active" />
      ) : !list || list.length === 0 ? (
        <p className="mt-4 text-16 text-ink-2">This list is unavailable right now.</p>
      ) : (
        <ol className="-mx-3 mt-3">
          {list.slice(0, ACTIVE_ROWS).map((coin) => (
            <li key={coin.id}>
              <button
                type="button"
                onClick={() => onPick(coin.symbol)}
                className="row-action flex h-14 w-full items-center gap-3 rounded-[16px] px-3 text-left"
                aria-label={`${coin.name}, ${formatPercent(coin.percentChange24h)} in 24 hours. Open dossier.`}
              >
                <CoinLogo url={coin.logoUrl} symbol={coin.symbol} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-16 font-semibold leading-5 text-ink">{coin.symbol}</span>
                  <span className="num block truncate text-13 leading-4 text-ink-3">{formatPrice(coin.price)}</span>
                </span>
                <span className={`num text-18 font-semibold ${changeColor(coin.percentChange24h)}`}>{formatPercent(coin.percentChange24h)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
