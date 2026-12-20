'use client';

import { useEffect, useState } from 'react';

import { alerts, requestNotifications, useAlerts } from '@/components/stores';
import { SectionHead } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { historyQuery } from '@/lib/history';
import { describeBacktest } from '@/lib/signal';
import { watchKeyFor } from '@/lib/watchlist';
import type { AssetSnapshot, Backtest, Bias as BiasKind, HistorySource, SignalReading, SignalResponse } from '@/types';

type State = { status: 'loading' } | { status: 'done'; data: SignalResponse } | { status: 'error' };

const BIAS_TEXT: Record<BiasKind, string> = {
  bullish: 'text-pos',
  'lean-bullish': 'text-pos',
  neutral: 'text-ink',
  'lean-bearish': 'text-neg',
  bearish: 'text-neg'
};

const UNAVAILABLE: Record<string, string> = {
  insufficient: 'This asset has too little daily history for a bias. A model needs at least 60 days, and showing one on less would be guessing.',
  mismatch: "The venue's price does not match this quote, so it may be a different asset with the same ticker. No bias is shown.",
  stale: "The venue's latest candle is too old to describe today. No bias is shown.",
  unavailable: 'Daily history could not be loaded just now, so no bias is shown. The rest of the dossier is unaffected.'
};

/**
 * The bias: a direction, how strongly the inputs agree, the levels that would
 * prove it wrong, and a walk-forward test of the same rule on this asset's own
 * history. It is the model's lean, not a promise, and the test next to it says
 * how often that lean has held.
 */
export function Bias({ asset, source }: { asset: AssetSnapshot; source: HistorySource | null }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const price = asset.price;

  useEffect(() => {
    if (!source || price === null) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    const params = new URLSearchParams(historyQuery(source, '7D', price));
    params.delete('range');
    fetch(`/api/signal?${params.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<SignalResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => setState({ status: 'done', data }))
      .catch((err) => {
        if (err?.name !== 'AbortError') setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [source, price]);

  return (
    <div>
      <SectionHead id="bias-title" index="02" title="Bias" aside="A model's lean from daily candles, tested on this coin's own history" />
      <div className="pt-6">{body()}</div>
    </div>
  );

  function body() {
    if (!source || price === null) {
      return <p className="max-w-prose text-16 text-ink-2">No verified venue history exists for this asset, so there is no bias. MOVING does not score what it cannot check.</p>;
    }
    if (state.status === 'loading') return <BiasSkeleton />;
    if (state.status === 'error') return <p className="max-w-prose text-16 text-ink-2">The bias could not be loaded just now. The rest of the dossier is unaffected.</p>;
    const { data } = state;
    if (data.status !== 'ok' || !data.reading) {
      return <p className="max-w-prose text-16 text-ink-2">{UNAVAILABLE[data.status] ?? UNAVAILABLE.unavailable}</p>;
    }
    return <Loaded asset={asset} data={data} reading={data.reading} />;
  }
}

function Loaded({ asset, data, reading }: { asset: AssetSnapshot; data: SignalResponse; reading: SignalReading }) {
  const tone = BIAS_TEXT[reading.bias];
  return (
    <>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-5">
          <p className="over">Reading as of {new Date(reading.asOf * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' })}</p>
          <p className={`display mt-3 text-44 sm:text-60 ${tone}`}>{reading.label}</p>
          <ScoreBar score={reading.score} />
          <p className="mt-4 text-14 text-ink-2">
            {reading.agreement.agreeing === 0
              ? 'The inputs do not lean either way.'
              : `${reading.agreement.agreeing} of ${reading.agreement.total} inputs point the same way.`}
            {reading.stretched === 'overbought' ? ' Price is stretched after a long run, which is when pullbacks tend to start.' : ''}
            {reading.stretched === 'oversold' ? ' Price is stretched after a long fall, which is when bounces tend to start.' : ''}
          </p>
        </div>
        <div className="min-w-0 lg:col-span-7">
          <h3 className="text-16 font-medium text-ink">What it is built from</h3>
          <dl className="mt-4 divide-y divide-line border-y border-line">
            {reading.components.map((c) => (
              <div key={c.key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[120px_1fr_64px]">
                <dt className="text-14 text-ink">{c.label}</dt>
                <dd className="num text-right text-14 sm:order-3">
                  <span className={c.value > 0.05 ? 'text-pos' : c.value < -0.05 ? 'text-neg' : 'text-ink-3'}>
                    {c.value > 0 ? '+' : ''}
                    {Math.round(c.value * 100)}
                  </span>
                </dd>
                <dd className="col-span-2 text-13 text-ink-3 sm:order-2 sm:col-span-1">{c.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <Levels asset={asset} reading={reading} />
      {data.backtest ? <Test backtest={data.backtest} symbol={asset.symbol} /> : null}

      <p className="mt-8 max-w-prose text-13 text-ink-3">
        Computed from {data.candles} daily candles on{' '}
        {data.sourceUrl ? (
          <a href={data.sourceUrl} target="_blank" rel="noreferrer noopener" className="link">
            {data.venue}
          </a>
        ) : (
          data.venue
        )}
        , fetched {new Date(data.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. This is a model&apos;s lean, not a forecast. Past results say how the rule behaved, not how it will.
      </p>
    </>
  );
}

/** −100 … +100 track with a marker. Position is set once; nothing animates it. */
function ScoreBar({ score }: { score: number }) {
  const pos = ((score + 100) / 200) * 100;
  return (
    <div className="mt-6" role="img" aria-label={`Score ${score} on a scale from minus 100 to plus 100`}>
      <div className="relative h-2 rounded-full bg-overlay">
        <span aria-hidden="true" className="absolute inset-y-0 left-[42.5%] w-px bg-line-strong" />
        <span aria-hidden="true" className="absolute inset-y-0 left-[57.5%] w-px bg-line-strong" />
        <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-ink-3" />
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-canvas ${score >= 15 ? 'bg-pos' : score <= -15 ? 'bg-neg' : 'bg-ink-2'}`}
          style={{ left: `calc(${pos}% - 8px)` }}
        />
      </div>
      <div className="num mt-2 flex justify-between text-12 text-ink-3">
        <span>-100</span>
        <span className="text-ink">{score > 0 ? '+' : ''}{score}</span>
        <span>+100</span>
      </div>
    </div>
  );
}

function Levels({ asset, reading }: { asset: AssetSnapshot; reading: SignalReading }) {
  const list = useAlerts();
  const key = watchKeyFor(asset);
  const { levels } = reading;
  const rows: Array<{ label: string; value: number; note: string }> = [
    { label: 'Resistance', value: levels.resistance, note: `Highest high of the last ${levels.windowDays} days` },
    { label: 'Support', value: levels.support, note: `Lowest low of the last ${levels.windowDays} days` }
  ];
  if (levels.invalidation !== null) {
    rows.push({
      label: 'Invalidation',
      value: levels.invalidation,
      note: `Two average daily ranges (${levels.atrPct.toFixed(1)}% each) ${levels.invalidation < levels.price ? 'below' : 'above'} price. Past it, the ${levels.invalidation < levels.price ? 'bullish' : 'bearish'} lean is wrong.`
    });
  }
  rows.sort((a, b) => b.value - a.value);
  const above = rows.filter((r) => r.value >= levels.price);
  const below = rows.filter((r) => r.value < levels.price);

  const row = (r: { label: string; value: number; note: string }) => {
    const existing = key ? list.find((a) => a.key === key && a.label === r.label && a.triggeredAt === null) : undefined;
    const distance = ((r.value - levels.price) / levels.price) * 100;
    return (
      <li key={r.label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_120px_72px_132px]">
        <div className="min-w-0">
          <p className="text-14 text-ink">{r.label}</p>
          <p className="text-13 text-ink-3">{r.note}</p>
        </div>
        <p className="num text-right text-14 text-ink sm:order-2">{formatPrice(r.value)}</p>
        <p className="num text-13 text-ink-3 sm:order-3 sm:text-right">
          {formatPercent(distance)}
          <span className="sm:sr-only"> from price</span>
        </p>
        <div className="justify-self-end sm:order-4">
          {key ? (
            <button
              type="button"
              aria-pressed={existing !== undefined}
              onClick={async () => {
                if (existing) return alerts.remove(existing.id);
                await requestNotifications();
                alerts.add({ key, symbol: asset.symbol, name: asset.name }, r.value, levels.price, r.label);
              }}
              className="btn btn-outline btn-sm"
            >
              {existing ? 'Alert set' : 'Alert me'}
            </button>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="mt-12">
      <h3 className="text-16 font-medium text-ink">Levels that matter</h3>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {above.map(row)}
        <li className="grid grid-cols-[1fr_auto] items-center gap-4 bg-raised/60 px-0 py-3 sm:grid-cols-[1fr_120px_72px_132px]">
          <p className="text-14 font-medium text-ink">Price now</p>
          <p className="num text-right text-14 text-ink sm:order-2">{formatPrice(levels.price)}</p>
        </li>
        {below.map(row)}
      </ul>
      <p className="mt-3 text-13 text-ink-3">Alerts are checked while a MOVING tab is open in this browser. Nothing is sent anywhere.</p>
    </div>
  );
}

function Test({ backtest, symbol }: { backtest: Backtest; symbol: string }) {
  const cols: Array<{ side: 'bullish' | 'neutral' | 'bearish'; label: string }> = [
    { side: 'bullish', label: 'Bullish' },
    { side: 'neutral', label: 'Neutral' },
    { side: 'bearish', label: 'Bearish' }
  ];
  const pct = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v * 100)}%`);
  return (
    <div className="mt-12">
      <h3 className="text-16 font-medium text-ink">Has this rule worked on {symbol}?</h3>
      <p className="mt-1 text-13 text-ink-3">
        The same rule, run on every earlier day using only what was known that day, then compared with the price {backtest.horizonDays} days later.
      </p>
      <div className="mt-4">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Outcomes {backtest.horizonDays} days after each reading, by what the rule read</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[34%] py-3 font-normal sm:w-[40%]">Rule read</th>
              {cols.map((c) => (
                <th key={c.side} scope="col" className={`py-3 text-right text-14 font-normal ${backtest.currentSide === c.side ? 'text-ink' : 'text-ink-3'}`}>
                  {c.label}
                  {backtest.currentSide === c.side ? <span className="over block text-accent sm:ml-2 sm:inline">now</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">Days</th>
              {cols.map((c) => (
                <td key={c.side} className="num py-3 text-right text-14 text-ink">{backtest[c.side].n}</td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">Independent windows</th>
              {cols.map((c) => (
                <td key={c.side} className="num py-3 text-right text-14 text-ink">{backtest[c.side].effective}</td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">Direction was right</th>
              {cols.map((c) => (
                <td key={c.side} className="num py-3 text-right text-14 text-ink">
                  {c.side === 'neutral' ? <span className="text-ink-3">no call</span> : pct(backtest[c.side].hitRate)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">Average {backtest.horizonDays}-day move</th>
              {cols.map((c) => {
                const v = backtest[c.side].avgReturn;
                return (
                  <td key={c.side} className={`num py-3 text-right text-14 ${v === null ? 'text-ink-3' : v >= 0 ? 'text-pos' : 'text-neg'}`}>
                    {v === null ? 'n/a' : formatPercent(v)}
                  </td>
                );
              })}
            </tr>
            <tr>
              <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">Every day (baseline)</th>
              <td colSpan={3} className="num py-3 text-right text-13 text-ink-2 sm:text-14">
                up {Math.round(backtest.baseline.upShare * 100)}% of the time, average {formatPercent(backtest.baseline.avgReturn)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-prose text-14 text-ink-2">{describeBacktest(backtest, symbol)}</p>
    </div>
  );
}

/**
 * The loaded section is 1,150-2,050px tall depending on width. Reserve the
 * typical height so the figures, chart and evidence below do not jump when it
 * arrives; the top is drawn like the real content, the rest is plain space.
 */
function BiasSkeleton() {
  return (
    <div className="h-[1920px] sm:h-[1425px] lg:h-[1200px]" aria-label="Loading bias" role="status">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-5">
          <div className="skeleton h-3 w-32" />
          <div className="skeleton mt-4 h-12 w-56 sm:h-16" />
          <div className="skeleton mt-8 h-2 w-full" />
          <div className="skeleton mt-6 h-4 w-48" />
        </div>
        <div className="space-y-4 lg:col-span-7">
          <div className="skeleton h-4 w-40" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
