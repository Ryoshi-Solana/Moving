'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { buttonClass } from '@/components/Button';
import { CommandSearch } from '@/components/CommandSearch';
import { Segmented } from '@/components/Segmented';
import { changeColor, SectionHead, TONE_RULE, TONE_TEXT } from '@/components/ui';
import { COMPARE_KEYS, COMPARE_MAX, compareRows, qualityNotes, rebase, type CompareKey } from '@/lib/compare';
import { classifyFreshness, FRESHNESS_COPY } from '@/lib/freshness';
import { formatPercent } from '@/lib/format';
import { HISTORY_RANGES, historyQuery, isHistoryRange } from '@/lib/history';
import { CHART } from '@/lib/chart-colors';
import type { AnalyzeResponse, ApiErrorBody, HistoryRange, HistoryResponse } from '@/types';

type Load = { status: 'empty' } | { status: 'loading'; q: string } | { status: 'done'; q: string; data: AnalyzeResponse } | { status: 'error'; q: string; message: string };
const EMPTY: Load = { status: 'empty' };
const ORDINAL = ['First', 'Second', 'Third', 'Fourth'];
/** One line colour per slot; end labels name the lines, so colour is never the only cue. */
const COLORS = [CHART.ink, CHART.accent, CHART.series3, CHART.series4];
/** Dashed where the palette runs out of hues, so no two lines rely on shade alone. */
const DASHES = [undefined, undefined, undefined, '6 4'];
const HEAD_TONE = ['text-ink', 'text-accent', 'text-series-3', 'text-series-4'];

function byKey<T>(queries: string[], make: (q: string) => T): Partial<Record<CompareKey, T>> {
  return Object.fromEntries(queries.map((q, i) => [COMPARE_KEYS[i], make(q)]));
}

/**
 * Two to four dossiers reduced to the same rows. Data-quality differences are
 * listed before the figures: a CoinMarketCap aggregate and a single DEX pool
 * are not like for like, and the reader should know that first.
 */
export function Compare({ initial }: { initial: string[] }) {
  // The queries come from the server, so the first paint already has the right
  // number of slots and their skeletons, and nothing jumps when data starts.
  const [count, setCount] = useState(() => Math.max(2, initial.length));
  // Typed text and loaded data are separate state: typing must not look like new data.
  const [inputs, setInputs] = useState<Partial<Record<CompareKey, string>>>(() => byKey(initial, (q) => q));
  const [loads, setLoads] = useState<Partial<Record<CompareKey, Load>>>(() => byKey(initial, (q): Load => ({ status: 'loading', q })));
  const [range, setRange] = useState<HistoryRange>('7D');
  const controllers = useRef<Partial<Record<CompareKey, AbortController>>>({});
  const keys = COMPARE_KEYS.slice(0, count);
  const loadOf = (key: CompareKey) => loads[key] ?? EMPTY;

  const setInput = useCallback((key: CompareKey, value: string) => setInputs((s) => ({ ...s, [key]: value })), []);
  const setLoad = useCallback((key: CompareKey, value: Load) => setLoads((s) => ({ ...s, [key]: value })), []);

  const setParam = useCallback((name: string, value: string) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
    window.history.replaceState(null, '', url);
  }, []);

  const load = useCallback(
    async (key: CompareKey, raw: string) => {
      const q = raw.trim().slice(0, 64);
      if (!q) return;
      controllers.current[key]?.abort();
      const controller = new AbortController();
      controllers.current[key] = controller;
      setInput(key, q);
      setLoad(key, { status: 'loading', q });
      try {
        const res = await fetch(`/api/analyze?q=${encodeURIComponent(q)}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
        const body = (await res.json()) as AnalyzeResponse | ApiErrorBody;
        if (controller.signal.aborted) return;
        if (!res.ok || 'error' in body) {
          setLoad(key, { status: 'error', q, message: 'error' in body ? body.error.message : 'Market data is temporarily unavailable.' });
          return;
        }
        setLoad(key, { status: 'done', q, data: body });
      } catch {
        if (!controller.signal.aborted) setLoad(key, { status: 'error', q, message: 'Market data is temporarily unavailable. Try again.' });
      }
    },
    [setInput, setLoad]
  );

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('range')?.toUpperCase() ?? null;
    if (isHistoryRange(r)) setRange(r);
    initial.forEach((q, i) => {
      setParam(COMPARE_KEYS[i], q);
      void load(COMPARE_KEYS[i], q);
    });
    // Drop slot parameters left over after closing gaps.
    COMPARE_KEYS.slice(initial.length).forEach((k) => setParam(k, ''));
    if (initial.length === 0) window.requestAnimationFrame(() => document.getElementById('compare-a')?.focus());
  }, [initial, load, setParam]);

  const submit = (key: CompareKey) => (q: string) => {
    setParam(key, q.trim());
    void load(key, q);
  };

  /** Remove a slot and move the later ones up so there are no gaps. */
  const remove = (index: number) => {
    COMPARE_KEYS.forEach((k) => controllers.current[k]?.abort());
    const rest = keys.filter((_, i) => i !== index).map((k) => ({ input: inputs[k] ?? '', load: loadOf(k) }));
    const nextInputs: Partial<Record<CompareKey, string>> = {};
    const nextLoads: Partial<Record<CompareKey, Load>> = {};
    COMPARE_KEYS.forEach((k, i) => {
      const moved = rest[i];
      nextInputs[k] = moved?.input ?? '';
      nextLoads[k] = moved && moved.load.status !== 'loading' ? moved.load : EMPTY;
      setParam(k, moved && moved.load.status !== 'empty' ? moved.load.q : '');
    });
    setInputs(nextInputs);
    setLoads(nextLoads);
    setCount(Math.max(2, rest.length));
    // A slot still loading was aborted by the move; ask again in its new place.
    rest.forEach((moved, i) => {
      if (moved.load.status === 'loading') void load(COMPARE_KEYS[i], moved.load.q);
    });
  };

  const addBenchmark = (symbol: string) => {
    const index = keys.findIndex((k) => loadOf(k).status === 'empty');
    const target = index === -1 ? count : index;
    if (target >= COMPARE_MAX) return;
    setCount(Math.max(count, target + 1));
    submit(COMPARE_KEYS[target])(symbol);
  };

  // Loaded assets in slot order; a coin entered twice counts once.
  const loaded = useMemo(() => {
    const seen = new Set<AnalyzeResponse['asset']['id']>();
    const list: AnalyzeResponse[] = [];
    for (const key of COMPARE_KEYS.slice(0, count)) {
      const l = loads[key];
      if (l?.status !== 'done' || seen.has(l.data.asset.id)) continue;
      seen.add(l.data.asset.id);
      list.push(l.data);
    }
    return list;
  }, [loads, count]);

  const isDuplicate = (index: number) => {
    const l = loadOf(keys[index]);
    return l.status === 'done' && keys.slice(0, index).some((k) => {
      const earlier = loadOf(k);
      return earlier.status === 'done' && earlier.data.asset.id === l.data.asset.id;
    });
  };

  const canAdd = count < COMPARE_MAX || keys.some((k) => loadOf(k).status === 'empty');
  const benchmarks = ['BTC', 'ETH'].filter((s) => !loaded.some((d) => d.asset.symbol === s));

  return (
    <div className="mx-auto max-w-shell px-5 pb-24 sm:px-8">
      <header className="pb-10 pt-12 sm:pt-20">
        <p className="over">Side by side</p>
        <h1 className="display mt-4 text-44 text-ink sm:text-60">Compare</h1>
        <p className="mt-6 max-w-[52ch] text-18 text-ink-2">
          Up to four coins, the same figures and the same rules. Differences in how each was measured are listed first.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
        {keys.map((key, i) => (
          <div key={key}>
            <div className="mb-3 flex min-h-[32px] items-center gap-2">
              <span aria-hidden="true" className="w-4 border-t-2" style={{ borderColor: COLORS[i], borderStyle: DASHES[i] ? 'dashed' : 'solid' }} />
              <p className="over">{ORDINAL[i]} coin</p>
              {count > 2 ? (
                <button type="button" onClick={() => remove(i)} className="btn btn-ghost btn-sm ml-auto">
                  Remove<span className="sr-only"> {ORDINAL[i].toLowerCase()} coin</span>
                </button>
              ) : null}
            </div>
            <CommandSearch
              value={inputs[key] ?? ''}
              onChange={(v) => setInput(key, v)}
              onSubmit={submit(key)}
              loading={loadOf(key).status === 'loading'}
              recent={[]}
              onClearRecent={() => undefined}
              compact
              inputId={`compare-${key}`}
              label={`${ORDINAL[i]} coin to compare`}
              placeholder={`${ORDINAL[i]} coin, e.g. ${['SOL', 'ETH', 'BONK', 'LINK'][i]}`}
              action="Load"
            />
            <SideStatus load={loadOf(key)} duplicate={isDuplicate(i)} />
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {count < COMPARE_MAX ? (
          <button type="button" onClick={() => setCount(count + 1)} className={buttonClass('secondary', 'sm')}>
            Add a coin
          </button>
        ) : null}
        {canAdd && benchmarks.length ? (
          <>
            <span className="over">Benchmark</span>
            {benchmarks.map((s) => (
              <button key={s} type="button" onClick={() => addBenchmark(s)} className="chip">
                + {s}
              </button>
            ))}
          </>
        ) : null}
      </div>

      {keys.some((k) => loadOf(k).status === 'loading') && loaded.length < 2 ? (
        <div className="skeleton mt-16 h-[100svh]" role="status" aria-label="Loading the comparison" />
      ) : loaded.length >= 2 ? (
        <Comparison list={loaded} range={range} onRange={(r) => (setRange(r), setParam('range', r === '7D' ? '' : r))} />
      ) : (
        <p className="mt-16 border-y border-line py-10 text-16 text-ink-2">
          {loaded.length === 1 ? 'Load a second coin to see the comparison.' : 'Load two coins to compare them.'} Comparisons use the same
          analysis as a dossier; nothing is ranked or recommended.
        </p>
      )}
    </div>
  );
}

function SideStatus({ load, duplicate }: { load: Load; duplicate: boolean }) {
  if (load.status === 'loading') return <div className="skeleton mt-4 h-[77px]" aria-label={`Loading ${load.q}`} />;
  if (load.status === 'error')
    return (
      <p className="mt-4 border-l-2 border-caution pl-4 text-14 text-caution" role="alert">
        {load.q}: {load.message}
      </p>
    );
  if (load.status !== 'done') return null;
  const { asset, analysis } = load.data;
  if (duplicate)
    return (
      <p className="mt-4 border-l-2 border-caution pl-4 text-14 text-caution" role="alert">
        {asset.symbol} is already in the comparison.
      </p>
    );
  return (
    <div className="fade mt-4 border-b border-line pb-4">
      <p className="flex items-baseline justify-between gap-4">
        <span className="display truncate text-32 text-ink">{asset.name}</span>
        <span className="num shrink-0 text-14 text-ink-3">
          {asset.symbol}
          {asset.rank ? ` · #${asset.rank}` : ''}
        </span>
      </p>
      <p className={`mt-1 flex items-center gap-2 text-16 ${TONE_TEXT[analysis.primary.tone]}`}>
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${TONE_RULE[analysis.primary.tone]}`} />
        {analysis.primary.title}
      </p>
    </div>
  );
}

function Comparison({ list, range, onRange }: { list: AnalyzeResponse[]; range: HistoryRange; onRange: (r: HistoryRange) => void }) {
  const rows = useMemo(() => compareRows(list), [list]);
  const notes = useMemo(() => qualityNotes(list), [list]);
  const wide = list.length > 2;

  return (
    <div className="fade">
      <section aria-labelledby="quality-title" className="pt-16">
        <SectionHead id="quality-title" index="01" title="How they were measured" />
        {notes.length === 0 ? (
          <p className="mt-4 text-16 text-ink-2">Same provider, all quotes current, no metric missing.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {notes.map((n) => (
              <li key={n} className="border-l-2 border-caution pl-4 text-16 text-ink-2">
                {n}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="readings-cmp-title" className="pt-16">
        <SectionHead id="readings-cmp-title" index="02" title="Readings" />
        <div className="grid grid-cols-1 gap-x-16 border-b border-line md:grid-cols-2">
          {list.map((d) => (
            <div key={d.asset.id} className="py-6">
              <p className="over">{d.asset.symbol}</p>
              <h3 className={`display mt-2 text-32 ${TONE_TEXT[d.analysis.primary.tone]}`}>{d.analysis.primary.title}</h3>
              <p className="mt-3 text-16 text-ink-2">{d.analysis.verdict}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="figures-cmp-title" className="pt-16">
        <SectionHead id="figures-cmp-title" index="03" title="Figures" />
        {wide ? <p className="mt-3 text-13 text-ink-3 sm:hidden">Scroll sideways to see every coin.</p> : null}
        <div className="scroller">
          <table className={`w-full table-fixed border-collapse text-left ${wide ? 'min-w-[540px]' : ''}`}>
            <caption className="sr-only">{list.map((d) => d.asset.symbol).join(', ')} compared</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={`over sticky left-0 bg-canvas py-3 font-normal ${wide ? 'w-[28%]' : 'w-[34%] sm:w-[40%]'}`}>
                  Figure
                </th>
                {list.map((d, i) => (
                  <th key={d.asset.id} scope="col" className={`num py-3 text-right text-14 font-normal ${HEAD_TONE[i]}`}>
                    {d.asset.symbol}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-line">
                  <th scope="row" className="sticky left-0 bg-canvas py-3 pr-4 text-14 font-normal text-ink-2">
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={list[i].asset.id} className={`num py-3 pl-3 text-right text-13 sm:pl-4 sm:text-14 ${c.value === null ? 'text-ink-3' : r.signed ? changeColor(c.value) : 'text-ink'}`}>
                      {c.text}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-b border-line">
                <th scope="row" className="sticky left-0 bg-canvas py-3 pr-4 text-14 font-normal text-ink-2">
                  Source and quote time
                </th>
                {list.map((d) => (
                  <td key={d.asset.id} className="py-3 pl-3 text-right text-13 text-ink-3 [overflow-wrap:anywhere] sm:pl-4">
                    {d.asset.dataSource ?? 'CoinMarketCap'} · {FRESHNESS_COPY[classifyFreshness(d.asset.lastUpdated)].toLowerCase()}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="rebased-title" className="pt-16">
        <SectionHead id="rebased-title" index="04" title="Price, rebased to the start" />
        <div className="no-print mt-4 flex justify-end">
          <Segmented label="Chart range" options={HISTORY_RANGES} value={range} onChange={onRange} />
        </div>
        <Rebased list={list} range={range} />
      </section>
    </div>
  );
}

type Series = { symbol: string; venue: string | null; points: Array<{ t: number; pct: number }>; note: string | null };

function Rebased({ list, range }: { list: AnalyzeResponse[]; range: HistoryRange }) {
  const [series, setSeries] = useState<Series[] | null>(null);
  // Draw in CSS pixels so labels stay 12px at every width.
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setSeries(null);
    const fetchOne = async (d: AnalyzeResponse): Promise<Series> => {
      if (!d.history || d.asset.price === null) return { symbol: d.asset.symbol, venue: null, points: [], note: 'no verified history venue' };
      try {
        const res = await fetch(`/api/history?${historyQuery(d.history, range, d.asset.price)}`, { signal: controller.signal });
        const body = (await res.json()) as HistoryResponse;
        if (body.status !== 'verified') return { symbol: d.asset.symbol, venue: body.venue, points: [], note: `history withheld (${body.status})` };
        return { symbol: d.asset.symbol, venue: body.venue, points: rebase(body.candles), note: null };
      } catch {
        return { symbol: d.asset.symbol, venue: null, points: [], note: 'history unavailable' };
      }
    };
    void Promise.all(list.map(fetchOne)).then((s) => {
      if (!controller.signal.aborted) setSeries(s);
    });
    return () => controller.abort();
  }, [list, range]);

  return (
    <div ref={frame} className="mt-4">
      {!series || width === 0 ? (
        <div className="skeleton h-[220px] w-full sm:h-[280px]" aria-label="Loading price history" />
      ) : (
        <RebasedChart series={series} range={range} width={width} />
      )}
    </div>
  );
}

function RebasedChart({ series, range, width }: { series: Series[]; range: HistoryRange; width: number }) {
  const drawn = series.filter((s) => s.points.length > 1);
  const W = width;
  const H = W < 640 ? 220 : 280;
  const P = { l: 64, r: 64, t: 12, b: 12 };
  if (drawn.length === 0) {
    return <p className="border-y border-line py-10 text-16 text-ink-2">No verified price history for any of these coins in this range.</p>;
  }
  const t0 = Math.min(...drawn.map((s) => s.points[0].t));
  const t1 = Math.max(...drawn.map((s) => s.points[s.points.length - 1].t));
  const all = drawn.flatMap((s) => s.points.map((p) => p.pct));
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const span = hi - lo || 1;
  const x = (t: number) => P.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b);
  // End labels: keep them at least 14px apart so close finishes stay legible.
  const ends = series.map((s) => (s.points.length > 1 ? y(s.points[s.points.length - 1].pct) : null));
  const order = ends.flatMap((v, i) => (v === null ? [] : [i])).sort((i, j) => ends[i]! - ends[j]!);
  for (let n = 1; n < order.length; n++) ends[order[n]] = Math.max(ends[order[n]]!, ends[order[n - 1]]! + 14);
  const overflow = order.length ? ends[order[order.length - 1]]! - (H - P.b) : 0;
  if (overflow > 0) order.forEach((i) => (ends[i] = ends[i]! - overflow));

  return (
    <figure>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Percent change from the start of the ${range} range: ${drawn.map((s) => `${s.symbol} ${formatPercent(s.points[s.points.length - 1].pct)}`).join(', ')}.`}>
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke={CHART.gridStrong} />
        {[hi, lo].map((v) => (
          <text key={v} x={0} y={y(v) + 4} className="num fill-ink-3" style={{ fontSize: 12 }}>
            {formatPercent(v)}
          </text>
        ))}
        {series.map((s, i) =>
          s.points.length > 1 ? (
            <g key={s.symbol + i}>
              <path
                d={s.points.map((p, j) => `${j ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.pct).toFixed(1)}`).join('')}
                fill="none"
                stroke={COLORS[i]}
                strokeDasharray={DASHES[i]}
                strokeWidth={1.6}
                strokeLinejoin="round"
                // The drawing-in effect is itself a dash, so a dashed line fades in instead.
                pathLength={DASHES[i] ? undefined : 1}
                className={DASHES[i] ? 'fade' : 'draw'}
              />
              <text x={W - P.r + 8} y={(ends[i] ?? 0) + 4} className="num" fill={COLORS[i]} style={{ fontSize: 12 }}>
                {s.symbol}
              </text>
            </g>
          ) : null
        )}
      </svg>
      <figcaption className="mt-3 max-w-prose text-13 text-ink-3">
        Each line is the venue&apos;s close as a percent change from its first close in the range.{' '}
        {series.map((s) => `${s.symbol}: ${s.note ?? `${s.venue} candles`}`).join('. ')}.
      </figcaption>
    </figure>
  );
}
