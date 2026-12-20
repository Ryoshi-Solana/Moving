'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CommandSearch } from '@/components/CommandSearch';
import { Segmented } from '@/components/Segmented';
import { changeColor, SectionHead, TONE_RULE, TONE_TEXT } from '@/components/ui';
import { compareRows, parseComparePair, qualityNotes, rebase } from '@/lib/compare';
import { classifyFreshness, FRESHNESS_COPY } from '@/lib/freshness';
import { formatPercent } from '@/lib/format';
import { HISTORY_RANGES, historyQuery, isHistoryRange } from '@/lib/history';
import type { AnalyzeResponse, ApiErrorBody, HistoryRange, HistoryResponse } from '@/types';

type Side = 'a' | 'b';
type Load = { status: 'empty' } | { status: 'loading'; q: string } | { status: 'done'; q: string; data: AnalyzeResponse } | { status: 'error'; q: string; message: string };

const COLORS: Record<Side, string> = { a: '#F1F0EC', b: '#3FE0CF' };

/**
 * Two dossiers reduced to the same rows. Data-quality differences are listed
 * before the figures: a CoinMarketCap aggregate and a single DEX pool are not
 * like for like, and the reader should know that first.
 */
export function Compare() {
  const [sides, setSides] = useState<Record<Side, Load>>({ a: { status: 'empty' }, b: { status: 'empty' } });
  const [inputs, setInputs] = useState<Record<Side, string>>({ a: '', b: '' });
  const [range, setRange] = useState<HistoryRange>('7D');
  const controllers = useRef<Partial<Record<Side, AbortController>>>({});

  const syncUrl = useCallback((next: Partial<Record<Side, string>>, nextRange?: HistoryRange) => {
    const url = new URL(window.location.href);
    for (const side of ['a', 'b'] as const) {
      const v = next[side];
      if (v === undefined) continue;
      if (v) url.searchParams.set(side, v);
      else url.searchParams.delete(side);
    }
    if (nextRange) {
      if (nextRange === '7D') url.searchParams.delete('range');
      else url.searchParams.set('range', nextRange);
    }
    window.history.replaceState(null, '', url);
  }, []);

  const load = useCallback(async (side: Side, raw: string) => {
    const q = raw.trim().slice(0, 64);
    if (!q) return;
    controllers.current[side]?.abort();
    const controller = new AbortController();
    controllers.current[side] = controller;
    setSides((s) => ({ ...s, [side]: { status: 'loading', q } }));
    setInputs((s) => ({ ...s, [side]: q }));
    try {
      const res = await fetch(`/api/analyze?q=${encodeURIComponent(q)}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const body = (await res.json()) as AnalyzeResponse | ApiErrorBody;
      if (!res.ok || 'error' in body) {
        setSides((s) => ({ ...s, [side]: { status: 'error', q, message: 'error' in body ? body.error.message : 'Market data is temporarily unavailable.' } }));
        return;
      }
      setSides((s) => ({ ...s, [side]: { status: 'done', q, data: body } }));
    } catch {
      if (!controller.signal.aborted) setSides((s) => ({ ...s, [side]: { status: 'error', q, message: 'Market data is temporarily unavailable. Try again.' } }));
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('range')?.toUpperCase() ?? null;
    if (isHistoryRange(r)) setRange(r);
    const a = params.get('a');
    const b = params.get('b');
    if (a) void load('a', a);
    if (b) void load('b', b);
    const pair = parseComparePair(a, b);
    if (!pair) window.requestAnimationFrame(() => document.getElementById(a ? 'compare-b' : 'compare-a')?.focus());
  }, [load]);

  const submit = (side: Side) => (q: string) => {
    syncUrl({ [side]: q.trim() });
    void load(side, q);
  };

  const a = sides.a.status === 'done' ? sides.a.data : null;
  const b = sides.b.status === 'done' ? sides.b.data : null;

  return (
    <div className="mx-auto max-w-shell px-5 pb-24 sm:px-8">
      <header className="pb-10 pt-12 sm:pt-20">
        <p className="over">Side by side</p>
        <h1 className="display mt-4 text-60 text-ink sm:text-88">Compare</h1>
        <p className="mt-6 max-w-[52ch] text-18 text-ink-2">
          Two coins, the same figures and the same rules. Differences in how each was measured are listed first.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
        {(['a', 'b'] as const).map((side) => (
          <div key={side}>
            <p className="over mb-3 flex items-center gap-2">
              <span aria-hidden="true" className="h-0.5 w-4" style={{ background: COLORS[side] }} />
              {side === 'a' ? 'First coin' : 'Second coin'}
            </p>
            <CommandSearch
              value={inputs[side]}
              onChange={(v) => setInputs((s) => ({ ...s, [side]: v }))}
              onSubmit={submit(side)}
              loading={sides[side].status === 'loading'}
              recent={[]}
              onClearRecent={() => undefined}
              compact
              inputId={`compare-${side}`}
              label={side === 'a' ? 'First coin to compare' : 'Second coin to compare'}
              placeholder={side === 'a' ? 'First coin, e.g. SOL' : 'Second coin, e.g. ETH'}
              action="Load"
            />
            <SideStatus load={sides[side]} />
          </div>
        ))}
      </div>

      {a && b ? (
        <Comparison a={a} b={b} range={range} onRange={(r) => (setRange(r), syncUrl({}, r))} />
      ) : (
        <p className="mt-16 border-y border-line py-10 text-16 text-ink-2">
          {a || b ? 'Load a second coin to see the comparison.' : 'Load two coins to compare them.'} Comparisons use the same
          analysis as a dossier; nothing is ranked or recommended.
        </p>
      )}
    </div>
  );
}

function SideStatus({ load }: { load: Load }) {
  if (load.status === 'loading') return <div className="skeleton mt-4 h-16" aria-label={`Loading ${load.q}`} />;
  if (load.status === 'error')
    return (
      <p className="mt-4 border-l-2 border-caution pl-4 text-14 text-caution" role="alert">
        {load.q}: {load.message}
      </p>
    );
  if (load.status !== 'done') return null;
  const { asset, analysis } = load.data;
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

function Comparison({ a, b, range, onRange }: { a: AnalyzeResponse; b: AnalyzeResponse; range: HistoryRange; onRange: (r: HistoryRange) => void }) {
  const rows = useMemo(() => compareRows(a, b), [a, b]);
  const notes = useMemo(() => qualityNotes(a, b), [a, b]);

  return (
    <div className="fade">
      <section aria-labelledby="quality-title" className="pt-16">
        <SectionHead id="quality-title" index="01" title="How the two were measured" />
        {notes.length === 0 ? (
          <p className="mt-4 text-16 text-ink-2">Same provider, both quotes current, no metric missing on either side.</p>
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
        <div className="grid grid-cols-1 gap-px border-b border-line bg-line md:grid-cols-2">
          {[a, b].map((d, i) => (
            <div key={d.asset.id} className={`bg-canvas py-6 ${i === 0 ? 'md:pr-8' : 'md:pl-8'}`}>
              <p className="over">{d.asset.symbol}</p>
              <h3 className={`display mt-2 text-32 ${TONE_TEXT[d.analysis.primary.tone]}`}>{d.analysis.primary.title}</h3>
              <p className="mt-3 text-16 text-ink-2">{d.analysis.verdict}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="figures-cmp-title" className="pt-16">
        <SectionHead id="figures-cmp-title" index="03" title="Figures" />
        <div className="scroller">
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">
              {a.asset.symbol} compared with {b.asset.symbol}
            </caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="over w-[34%] py-3 font-normal sm:w-[40%]">
                  Figure
                </th>
                <th scope="col" className="num py-3 text-right text-14 font-normal text-ink">
                  {a.asset.symbol}
                </th>
                <th scope="col" className="num py-3 text-right text-14 font-normal text-accent">
                  {b.asset.symbol}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-line">
                  <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">
                    {r.label}
                  </th>
                  <td className={`num py-3 text-right text-13 sm:text-14 ${r.aValue === null ? 'text-ink-3' : r.signed ? changeColor(r.aValue) : 'text-ink'}`}>{r.a}</td>
                  <td className={`num py-3 pl-3 text-right text-13 sm:pl-4 sm:text-14 ${r.bValue === null ? 'text-ink-3' : r.signed ? changeColor(r.bValue) : 'text-ink'}`}>{r.b}</td>
                </tr>
              ))}
              <tr className="border-b border-line">
                <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">
                  Source and quote time
                </th>
                {[a, b].map((d) => (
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
        <Rebased a={a} b={b} range={range} />
      </section>
    </div>
  );
}

type Series = { symbol: string; venue: string | null; points: Array<{ t: number; pct: number }>; note: string | null };

function Rebased({ a, b, range }: { a: AnalyzeResponse; b: AnalyzeResponse; range: HistoryRange }) {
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
    void Promise.all([fetchOne(a), fetchOne(b)]).then((s) => {
      if (!controller.signal.aborted) setSeries(s);
    });
    return () => controller.abort();
  }, [a, b, range]);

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
  const P = { l: 4, r: 72, t: 12, b: 12 };
  if (drawn.length === 0) {
    return <p className="border-y border-line py-10 text-16 text-ink-2">No verified price history for either coin in this range.</p>;
  }
  const t0 = Math.min(...drawn.map((s) => s.points[0].t));
  const t1 = Math.max(...drawn.map((s) => s.points[s.points.length - 1].t));
  const all = drawn.flatMap((s) => s.points.map((p) => p.pct));
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const span = hi - lo || 1;
  const x = (t: number) => P.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b);
  const colorFor = (i: number) => (i === 0 ? COLORS.a : COLORS.b);
  // End labels: keep at least 16px apart so two close finishes stay legible.
  const ends = series.map((s) => (s.points.length > 1 ? y(s.points[s.points.length - 1].pct) : null));
  if (ends[0] !== null && ends[1] !== null && Math.abs(ends[0] - ends[1]) < 16) {
    const mid = (ends[0] + ends[1]) / 2;
    const up = ends[0] <= ends[1] ? 0 : 1;
    ends[up] = mid - 8;
    ends[1 - up] = mid + 8;
  }

  return (
    <figure>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Percent change from the start of the ${range} range: ${drawn.map((s) => `${s.symbol} ${formatPercent(s.points[s.points.length - 1].pct)}`).join(', ')}.`}>
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,0.22)" />
        {[hi, lo].map((v) => (
          <text key={v} x={W - P.r + 8} y={y(v) + 4} className="num fill-ink-3" style={{ fontSize: 12 }}>
            {formatPercent(v)}
          </text>
        ))}
        {series.map((s, i) =>
          s.points.length > 1 ? (
            <g key={s.symbol + i}>
              <path
                d={s.points.map((p, j) => `${j ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.pct).toFixed(1)}`).join('')}
                fill="none"
                stroke={colorFor(i)}
                strokeWidth={1.6}
                strokeLinejoin="round"
                pathLength={1}
                className="draw"
              />
              <text x={W - P.r + 8} y={(ends[i] ?? 0) + 4} className="num" fill={colorFor(i)} style={{ fontSize: 12 }}>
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
