'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/Button';
import { CloseIcon } from '@/components/icons';
import { alerts as alertStore, useAlerts, useWatchlist, watchlist } from '@/components/stores';
import { changeColor, TONE_RULE } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { describeChanges } from '@/lib/watchlist';
import type { ApiErrorBody, WatchResponse } from '@/types';

type Load = { status: 'idle' | 'loading' } | { status: 'done'; data: WatchResponse; at: number } | { status: 'error'; message: string };

function sinceLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'your last look' : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Saved assets with live readings. The list and the "last seen" baselines live
 * only in this browser; the server sees nothing but asset keys. Refreshing is
 * manual (plus once on load) so a forgotten tab never burns API credits.
 */
export function Watchlist({ onPick }: { onPick: (query: string) => void }) {
  const { ready, entries, baselines } = useWatchlist();
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const keyList = useMemo(() => entries.map((e) => e.key).join(','), [entries]);

  const refresh = useCallback(async () => {
    if (!keyList) return;
    setLoad({ status: 'loading' });
    try {
      const res = await fetch(`/api/watch?keys=${encodeURIComponent(keyList)}`, { headers: { Accept: 'application/json' } });
      const body = (await res.json()) as WatchResponse | ApiErrorBody;
      if (!res.ok || 'error' in body) {
        setLoad({ status: 'error', message: 'error' in body ? body.error.message : 'The watchlist could not be refreshed.' });
        return;
      }
      setLoad({ status: 'done', data: body, at: Date.now() });
    } catch {
      setLoad({ status: 'error', message: 'The watchlist could not be refreshed. Check your connection and try again.' });
    }
  }, [keyList]);

  useEffect(() => {
    if (ready && keyList) void refresh();
  }, [ready, keyList, refresh]);

  const data = load.status === 'done' ? load.data : null;
  const changes = useMemo(() => (data ? describeChanges(data.readings, baselines) : []), [data, baselines]);
  const notable = changes.filter((c) => c.readingChanged || (c.priceChangePct !== null && Math.abs(c.priceChangePct) >= 0.5));
  const oldest = changes.reduce<string | null>((acc, c) => (acc === null || c.since < acc ? c.since : acc), null);

  return (
    <section id="watchlist" aria-labelledby="watchlist-title" className="no-print mx-auto max-w-shell px-5 py-16 sm:px-8 sm:py-24">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="over">Saved in this browser</p>
          <h2 id="watchlist-title" className="display mt-3 text-44 text-ink">
            Watchlist
          </h2>
        </div>
        {entries.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => void refresh()} loading={load.status === 'loading'} disabled={load.status === 'loading'}>
              Refresh
            </Button>
            {data && data.readings.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => watchlist.markSeen(data.readings)}>
                Mark all as seen
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!ready ? (
        <div className="skeleton mt-6 h-24" aria-label="Loading watchlist" />
      ) : entries.length === 0 ? (
        <p className="mt-6 max-w-[56ch] text-16 text-ink-2">
          Nothing saved yet. Open any coin&apos;s dossier and choose <span className="text-ink">Watch</span>. The list stays in this
          browser and is never sent to an account.
        </p>
      ) : (
        <>
          {data && changes.length > 0 ? (
            <div className="mt-6 border-b border-line pb-6" aria-live="polite">
              <p className="over">Since {oldest ? sinceLabel(oldest) : 'your last look'}</p>
              {notable.length === 0 ? (
                <p className="mt-3 text-14 text-ink-2">No reading changed and no price moved by half a percent or more.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
                  {notable.slice(0, 6).map((c) => (
                    <li key={c.key} className="text-14 text-ink-2">
                      <span className="num text-ink">{c.symbol}</span>{' '}
                      {c.priceChangePct !== null ? (
                        <span className={`num ${changeColor(c.priceChangePct)}`}>{formatPercent(c.priceChangePct)}</span>
                      ) : (
                        <span className="text-ink-3">price not reported</span>
                      )}
                      {c.readingChanged ? (
                        <span>
                          {' '}
                          · reading now <span className="text-ink">{c.toReading}</span>
                          {c.fromReading ? <span className="text-ink-3"> (was {c.fromReading})</span> : null}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {load.status === 'error' ? (
            <p className="mt-6 text-14 text-caution" role="alert">
              {load.message}
            </p>
          ) : null}

          <ul className="mt-2">
            {entries.map((entry) => {
              const r = data?.readings.find((x) => x.key === entry.key) ?? null;
              const unavailable = data?.unavailable.includes(entry.key) ?? false;
              return (
                <li key={entry.key} className="flex items-stretch border-b border-line">
                  <button
                    type="button"
                    onClick={() => onPick(entry.query)}
                    className="row-action grid min-h-[64px] flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-left sm:grid-cols-[160px_1fr_110px_90px_90px] sm:px-2"
                    aria-label={`Open the ${entry.symbol} dossier`}
                  >
                    <span className="min-w-0">
                      <span className="num block text-16 text-ink">{entry.symbol}</span>
                      <span className="block truncate text-13 text-ink-3">{entry.name}</span>
                    </span>
                    <span className="col-span-2 row-start-2 flex min-w-0 items-center gap-2 text-14 text-ink-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                      {r ? (
                        <>
                          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${TONE_RULE[r.reading.tone]}`} />
                          <span className="truncate">{r.reading.title}</span>
                        </>
                      ) : unavailable ? (
                        <span className="text-caution">Could not be refreshed</span>
                      ) : (
                        <span className="skeleton h-4 w-40" />
                      )}
                    </span>
                    <span className="num col-start-2 row-start-1 text-right text-16 text-ink sm:col-start-3">
                      {r ? formatPrice(r.price) : ''}
                    </span>
                    <span className={`num hidden text-right text-14 sm:block ${changeColor(r?.change24h)}`}>
                      {r ? (r.change24h === null ? 'n/a' : formatPercent(r.change24h)) : ''}
                      {r ? <span className="block text-12 text-ink-3">24h</span> : null}
                    </span>
                    <span className={`num hidden text-right text-14 sm:block ${changeColor(r?.change7d)}`}>
                      {r ? (r.change7d === null ? 'n/a' : formatPercent(r.change7d)) : ''}
                      {r ? <span className="block text-12 text-ink-3">7d</span> : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => watchlist.remove(entry.key)}
                    className="ml-1 inline-flex w-11 shrink-0 items-center justify-center text-ink-3 transition-colors duration-state hover:text-ink"
                    aria-label={`Remove ${entry.symbol} from the watchlist`}
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          {data ? (
            <p className="mt-4 text-13 text-ink-3">
              Refreshed at {load.status === 'done' ? new Date(load.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}. CoinMarketCap
              aggregates; DEX tokens show their saved pool on DexScreener.
            </p>
          ) : null}
        </>
      )}
      <AlertList />
    </section>
  );
}

function AlertList() {
  const list = useAlerts();
  if (list.length === 0) return null;
  const waiting = list.filter((a) => a.triggeredAt === null);
  const done = list.filter((a) => a.triggeredAt !== null);
  const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="mt-12" aria-labelledby="alerts-title" role="group">
      <h3 id="alerts-title" className="text-16 font-medium text-ink">Price alerts</h3>
      <p className="mt-1 text-13 text-ink-3">Checked every minute while a MOVING tab is open in this browser. Close every tab and nothing is checked.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {[...waiting, ...done].map((a) => (
          <li key={a.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1 py-3">
              <p className="text-14 text-ink">
                {a.symbol} {a.direction === 'above' ? 'rises to' : 'falls to'} <span className="num">{formatPrice(a.level)}</span>
                <span className="ml-2 text-ink-3">{a.label.toLowerCase()}</span>
              </p>
              <p className="text-13 text-ink-3">
                {a.triggeredAt ? `Reached ${when(a.triggeredAt)} at ${formatPrice(a.triggeredPrice)}` : `Set ${when(a.createdAt)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => alertStore.remove(a.id)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-ink-3 transition-colors duration-state hover:text-ink"
              aria-label={`Remove the ${a.symbol} alert at ${formatPrice(a.level)}`}
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {done.length > 1 ? (
        <button type="button" onClick={() => alertStore.clearTriggered()} className="link mt-3 inline-flex min-h-[44px] items-center text-14">
          Clear reached alerts
        </button>
      ) : null}
    </div>
  );
}

