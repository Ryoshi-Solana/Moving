'use client';

import { forwardRef } from 'react';

import { CommandSearch } from '@/components/CommandSearch';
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

function dateline(asOf: string | null | undefined): string | null {
  if (!asOf) return null;
  const d = new Date(asOf);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${date} · quotes as of ${time}`;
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
        <p className="over enter min-h-[16px]" style={stagger(0)}>
          {line ?? 'Market briefing'}
        </p>
        <h1 id="hero-title" className="display enter mt-6 max-w-[11ch] text-60 text-ink sm:text-88" style={stagger(1)}>
          Why is this coin <em className="italic text-ink-2">moving?</em>
        </h1>
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-8">
          <p className="enter min-w-0 max-w-[44ch] text-18 text-ink-2 lg:col-span-5" style={stagger(2)}>
            Search any coin or contract address. MOVING reads its price, volume and liquidity, says what the numbers show,
            and lists what they cannot.
          </p>
          <div className="enter min-w-0 lg:col-span-7" style={stagger(3)}>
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

      <section aria-labelledby="field-title" className="mx-auto max-w-shell px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-8">
            <p className="over">The day&apos;s market</p>
            <h2 id="field-title" className="display mt-3 text-32 text-ink sm:text-44">
              Price against volume, top 100
            </h2>
            <div className="mt-6">
              {feeds.status === 'loading' ? (
                <div className="skeleton aspect-[640/420] w-full" aria-label="Loading the move field" />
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
  if (!loading && items.length === 0) return null;

  return (
    <section aria-label="Market pulse" className="border-y border-line">
      <div className="scroller mx-auto max-w-shell">
        <dl className="flex min-w-max divide-x divide-line px-5 sm:px-8 lg:min-w-0 lg:justify-between">
          {loading && items.length === 0
            ? [0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="px-6 py-5 first:pl-0">
                  <div className="skeleton h-3 w-20" />
                  <div className="skeleton mt-3 h-6 w-24" />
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
