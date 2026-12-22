'use client';

import Link from 'next/link';
import { forwardRef } from 'react';

import { CoinLogo } from '@/components/CoinLogo';
import { CommandSearch } from '@/components/CommandSearch';
import { OwnMovers } from '@/components/OwnMovers';
import { MoveField } from '@/components/MoveField';
import { useMarketContext, type MarketFeedsPayload } from '@/components/useMarketFeeds';
import { useResilience } from '@/components/useReadings';
import { changeColor, stagger } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { RESILIENCE_STUDY } from '@/lib/resilience-study';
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
      <section aria-labelledby="hero-title" className="mx-auto max-w-shell px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-7">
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
            <h1 id="hero-title" className="display mt-5 max-w-[11ch] text-60 text-ink sm:text-88">
              Why is this coin <em className="italic text-accent">moving?</em>
            </h1>
            <p className="mt-6 max-w-[48ch] text-18 text-ink-2">
              Search any coin or contract address. MOVING reads its price, volume and liquidity, says what the numbers show, and lists what they
              cannot.
            </p>
            <div className="enter mt-8 min-w-0" style={stagger(0)}>
              <CommandSearch ref={inputRef} value={input} onChange={onInput} onSubmit={onSubmit} loading={loading} recent={recent} onClearRecent={onClearRecent} />
            </div>
          </div>
          <MostActive feeds={feeds} onPick={onPick} />
        </div>
      </section>

      <Pulse feeds={feeds} />
      <OwnMovers onPick={onPick} />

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
          <CalmAndWild onPick={onPick} />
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

const ACTIVE_ROWS = 6;

/** The lead: what is busiest right now, one tap from its dossier. */
function MostActive({ feeds, onPick }: { feeds: Props['feeds']; onPick: (symbol: string) => void }) {
  const list = feeds.data?.trending ?? null;
  return (
    <aside aria-labelledby="active-title" className="panel min-w-0 self-end p-5 sm:p-6 lg:col-span-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="active-title" className="display text-32 text-ink">
          Most active
        </h2>
        <span className="over">24h</span>
      </div>
      {feeds.status === 'loading' ? (
        <div className="mt-4 border-t border-line" aria-label="Loading most active">
          {Array.from({ length: ACTIVE_ROWS }, (_, i) => (
            <div key={i} className="flex h-[57px] items-center border-b border-line">
              <div className="skeleton h-8 w-full" />
            </div>
          ))}
        </div>
      ) : !list || list.length === 0 ? (
        <p className="mt-4 text-14 text-ink-2">This list is unavailable right now.</p>
      ) : (
        <ol className="mt-4 border-t border-line">
          {list.slice(0, ACTIVE_ROWS).map((coin) => (
            <li key={coin.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onPick(coin.symbol)}
                className="row-action group flex h-14 w-full items-center gap-3 text-left"
                aria-label={`${coin.name}, ${formatPercent(coin.percentChange24h)} in 24 hours. Open dossier.`}
              >
                <CoinLogo url={coin.logoUrl} symbol={coin.symbol} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="num block truncate text-14 text-ink transition-colors duration-state group-hover:text-accent">{coin.symbol}</span>
                  <span className="block truncate text-12 text-ink-3">{coin.name}</span>
                </span>
                <span className="num text-14 text-ink-2">{formatPrice(coin.price)}</span>
                <span className={`num w-[76px] text-right text-14 ${changeColor(coin.percentChange24h)}`}>{formatPercent(coin.percentChange24h)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-13 text-ink-3">Ranked by the size of the move plus volume as a share of market cap. Activity, not a pick.</p>
    </aside>
  );
}

/** The two ends of the resilience ranking, next to the day's scatter. */
function CalmAndWild({ onPick }: { onPick: (symbol: string) => void }) {
  const group = useResilience();
  const coins = group.status === 'done' ? (group.board?.coins ?? null) : null;
  const ends = coins ? { calm: coins.slice(0, 5), wild: coins.slice(-5).reverse() } : null;
  return (
    <aside aria-labelledby="calm-title" className="min-w-0 lg:col-span-4">
      <p className="over">Resilience, {coins?.length ?? 30} most traded</p>
      <h2 id="calm-title" className="display mt-3 text-32 text-ink sm:text-44">
        Calm and wild
      </h2>
      {group.status === 'loading' ? (
        <div key="loading" className="skeleton mt-6 h-[254px]" role="status" aria-label="Loading resilience" />
      ) : ends ? (
        <div key="loaded" className="mt-6 grid grid-cols-2 gap-6">
          {(['calm', 'wild'] as const).map((side) => (
            <div key={side}>
              <h3 className="border-b border-line pb-2 text-14 font-medium text-ink">{side === 'calm' ? 'Calmest' : 'Wildest'}</h3>
              <ol>
                {ends[side].map((c) => (
                  <li key={c.symbol} className="border-b border-line">
                    <button
                      type="button"
                      onClick={() => onPick(c.symbol)}
                      className="row-action group flex h-11 w-full items-center justify-between gap-2 text-left"
                      aria-label={`${c.symbol}, a normal day is about ${(c.volatility * 100).toFixed(1)} percent. Open dossier.`}
                    >
                      <span className="num truncate text-14 text-ink group-hover:text-accent">{c.symbol}</span>
                      <span className="num text-13 text-ink-2">±{(c.volatility * 100).toFixed(1)}%</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-14 text-ink-2">The ranking is unavailable right now.</p>
      )}
      <p className="mt-4 text-13 text-ink-3">
        The size of a normal day, from 30 days of closes. Since 2024 the calmest fifth beat the median coin in {RESILIENCE_STUDY.checkedOn.calmBeats}% of cases over the
        next week, mostly by falling less.
      </p>
      <Link href="/market" className="link mt-2 inline-flex min-h-[44px] items-center text-14">
        See trend and resilience across the market
      </Link>
    </aside>
  );
}
