'use client';

import Link from 'next/link';
import { forwardRef } from 'react';

import { CommandSearch } from '@/components/CommandSearch';
import { ArrowRightIcon } from '@/components/icons';
import { MoveField } from '@/components/MoveField';
import { useMarketContext, type MarketFeedsPayload } from '@/components/useMarketFeeds';
import { changeColor, stagger } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { marketBreadth } from '@/lib/pulse';

interface Props {
  input: string;
  onInput: (value: string) => void;
  onSubmit: (query: string) => void;
  loading: boolean;
  recent: string[];
  onClearRecent: () => void;
  feeds: { status: 'loading' | 'ready' | 'error'; data: MarketFeedsPayload | null };
  onPick: (symbol: string) => void;
}

function dateline(asOf: string | null | undefined): { weekday: string; date: string; time: string } | null {
  if (!asOf) return null;
  const d = new Date(asOf);
  if (Number.isNaN(d.getTime())) return null;
  return {
    weekday: d.toLocaleDateString([], { weekday: 'long' }),
    date: d.toLocaleDateString([], { day: 'numeric', month: 'short' }),
    time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
}

/**
 * The front page: the question, the search, and the day's market laid out as
 * a lead story. Every figure on it comes from the cached top-100 pool or the
 * market-context endpoint, with its time shown.
 */
export const FrontPage = forwardRef<HTMLInputElement, Props>(function FrontPage(
  { input, onInput, onSubmit, loading, recent, onClearRecent, feeds, onPick },
  inputRef
) {
  const field = feeds.data?.field ?? null;
  const line = dateline(feeds.data?.asOf);

  return (
    <>
      <section aria-labelledby="hero-title" className="mx-auto max-w-shell px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-20">
        <p className="over min-h-[16px]">
          {line ? (
            // One line at every width: the weekday only shows where it fits.
            <>
              <span className="hidden sm:inline">{line.weekday}, </span>
              {line.date} · quotes as of {line.time}
            </>
          ) : (
            'Market briefing'
          )}
        </p>
        <h1 id="hero-title" className="display mt-6 max-w-[11ch] text-60 text-ink sm:text-88">
          Why is this coin <em className="italic text-ink-2">moving?</em>
        </h1>
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-8">
          <p className="min-w-0 max-w-[44ch] text-18 text-ink-2 lg:col-span-5">
            Search any coin or contract address. MOVING reads its price, volume and liquidity, says what the numbers show,
            and lists what they cannot.
          </p>
          <div className="enter min-w-0 lg:col-span-7" style={stagger(0)}>
            <CommandSearch
              ref={inputRef}
              value={input}
              onChange={onInput}
              onSubmit={onSubmit}
              loading={loading}
              recent={recent}
              onClearRecent={onClearRecent}
            />
          </div>
        </div>
      </section>

      <Pulse feeds={feeds} />

      <div className="border-b border-line">
        <Link href="/market" className="mx-auto flex min-h-[56px] max-w-shell items-center justify-between gap-4 px-5 text-14 text-ink-2 transition-colors duration-state hover:text-ink sm:px-8">
          <span>See where the market leans: bias for large coins and who changed side this week</span>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-accent" />
        </Link>
      </div>

      <section aria-labelledby="field-title" className="mx-auto max-w-shell px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-8">
            <p className="over">The day&apos;s market</p>
            <h2 id="field-title" className="display mt-3 text-32 text-ink sm:text-44">
              Price against volume, top 100
            </h2>
            <div className="mt-6">
              {feeds.status === 'loading' ? (
                <div aria-label="Loading the move field">
                  <p className="over pb-2" aria-hidden="true">
                    &nbsp;
                  </p>
                  <div className="skeleton aspect-[640/420] w-full" />
                </div>
              ) : field && field.length > 0 ? (
                <MoveField points={field} asOf={feeds.data?.asOf ?? null} onPick={onPick} />
              ) : (
                <p className="flex aspect-[640/420] w-full items-center justify-center border-y border-line px-6 text-center text-14 text-ink-2">
                  The market overview is unavailable right now. Search still works.
                </p>
              )}
            </div>
          </div>
          <MostActive feeds={feeds} onPick={onPick} />
        </div>
      </section>
    </>
  );
});

function Pulse({ feeds }: { feeds: Props['feeds'] }) {
  const context = useMarketContext();
  const breadth = marketBreadth(feeds.data?.field);
  const btc = context?.btc ?? null;
  const global = context?.global ?? null;

  const items: Array<{ label: string; value: string; className?: string; note: string }> = [];
  if (breadth) {
    items.push({ label: 'Advancing', value: `${breadth.up} of ${breadth.total}`, note: 'Top-100 assets up on the day' });
    items.push({ label: 'Median move', value: formatPercent(breadth.median), className: changeColor(breadth.median), note: '24h, same pool' });
  }
  if (btc) items.push({ label: 'Bitcoin', value: formatPercent(btc.percentChange24h), className: changeColor(btc.percentChange24h), note: `24h, ${formatPrice(btc.price)}` });
  if (global?.marketCapChange24h != null)
    items.push({ label: 'Total market cap', value: formatPercent(global.marketCapChange24h), className: changeColor(global.marketCapChange24h), note: '24h change' });
  if (global?.btcDominance != null) items.push({ label: 'BTC dominance', value: `${global.btcDominance.toFixed(1)}%`, note: 'Share of total market cap' });

  const loading = feeds.status === 'loading' || context === null;

  if (!loading && items.length === 0) {
    // Same height as the loaded strip, so an outage does not move the page.
    return (
      <section aria-label="Market pulse" className="border-y border-line">
        <div className="mx-auto flex min-h-[116px] max-w-shell items-center px-5 sm:px-8">
          <p className="text-14 text-ink-2">Market-wide figures are unavailable right now. Search still works.</p>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Market pulse" className="border-y border-line">
      <div className="scroller mx-auto max-w-shell">
        <dl className="flex min-w-max divide-x divide-line px-5 sm:px-8 lg:min-w-0 lg:justify-between">
          {loading && items.length === 0
            ? [0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="px-6 py-5 first:pl-0 last:pr-0 lg:flex-1" aria-hidden="true">
                  {/* Same type classes as the loaded cell, so nothing shifts when data lands. */}
                  <dt className="over">
                    <span className="skeleton inline-block h-3 w-20 align-middle" />
                  </dt>
                  <dd className="num mt-2 text-24">
                    <span className="skeleton inline-block h-6 w-24 align-middle" />
                  </dd>
                  <dd className="mt-1 text-13">
                    <span className="skeleton inline-block h-3 w-28 align-middle" />
                  </dd>
                </div>
              ))
            : items.map((item) => (
                <div key={item.label} className="px-6 py-5 first:pl-0 last:pr-0 lg:flex-1">
                  <dt className="over">{item.label}</dt>
                  <dd className={`num mt-2 text-24 ${item.className ?? 'text-ink'}`}>{item.value}</dd>
                  <dd className="mt-1 whitespace-nowrap text-13 text-ink-3">{item.note}</dd>
                </div>
              ))}
        </dl>
      </div>
    </section>
  );
}

function MostActive({ feeds, onPick }: { feeds: Props['feeds']; onPick: (symbol: string) => void }) {
  const list = feeds.data?.trending ?? null;
  return (
    <aside aria-labelledby="active-title" className="min-w-0 lg:col-span-4">
      <p className="over">Ranked by move plus turnover</p>
      <h2 id="active-title" className="display mt-3 text-32 text-ink sm:text-44">
        Most active
      </h2>
      {feeds.status === 'loading' ? (
        <div className="mt-6 space-y-2" aria-label="Loading most active">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton h-12" />
          ))}
        </div>
      ) : !list || list.length === 0 ? (
        <p className="mt-6 text-14 text-ink-2">This list is unavailable right now.</p>
      ) : (
        <ol className="mt-6 border-t border-line">
          {list.slice(0, 8).map((coin, i) => (
            <li key={coin.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onPick(coin.symbol)}
                className="row-action group grid min-h-[52px] w-full grid-cols-[28px_1fr_auto_auto] items-center gap-3 text-left sm:px-2"
                aria-label={`${coin.symbol}, ${formatPercent(coin.percentChange24h)} in 24 hours. Open dossier.`}
              >
                <span className="num text-13 text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                <span className="num truncate text-16 text-ink transition-colors duration-state group-hover:text-accent">{coin.symbol}</span>
                <span className="num text-14 text-ink-2">{formatPrice(coin.price)}</span>
                <span className={`num w-[72px] text-right text-14 ${changeColor(coin.percentChange24h)}`}>{formatPercent(coin.percentChange24h)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-13 text-ink-3">
        Score is the absolute 24h move in points plus volume ÷ market cap × 100. A description of activity, not a pick.
      </p>
    </aside>
  );
}
