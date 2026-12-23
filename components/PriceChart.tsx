'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { Segmented } from '@/components/Segmented';
import { changeColor, TileHead } from '@/components/ui';
import { HISTORY_RANGES, historyQuery, summarizeCandles } from '@/lib/history';
import { formatCompactUsd, formatPercent, formatPrice } from '@/lib/format';
import { CHART } from '@/lib/chart-colors';
import type { HistoryRange, HistoryResponse, HistorySource } from '@/types';

const PAD = { top: 12, bottom: 24, left: 2 };
/** Height kept for the volume bars and the time axis. */
const VOLUME_H = 84;
/** Width of one monospace digit at the 12px axis size. */
const AXIS_CHAR = 7.4;
/** Shared by the chart, its skeleton and the empty states, so nothing jumps. */
const CHART_BOX = 'h-[280px] w-full sm:h-[360px]';

type State = { status: 'loading' } | { status: 'done'; data: HistoryResponse } | { status: 'error' };

/**
 * Verified price history. Candles are only drawn when the server confirmed
 * the venue's latest close agrees with MOVING's quote; every other outcome
 * gets an explicit, specific empty state instead of a chart.
 */
export function PriceChart({
  source,
  refPrice,
  symbol,
  range,
  onRange
}: {
  source: HistorySource | null;
  refPrice: number | null;
  symbol: string;
  /** Kept in the URL by the workspace, so a shared link opens on the same range. */
  range: HistoryRange;
  onRange: (range: HistoryRange) => void;
}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [cursor, setCursor] = useState<number | null>(null);
  const [{ w: W, h: H }, setSize] = useState({ w: 760, h: 360 });
  const svgRef = useRef<SVGSVGElement>(null);
  const hasChart = state.status === 'done' && state.data.status === 'verified';

  // Drawn in CSS pixels, so axis text is 12px at every width.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ w: Math.round(width), h: Math.round(height) });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasChart]);

  useEffect(() => {
    if (!source || refPrice === null) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    setCursor(null);
    fetch(`/api/history?${historyQuery(source, range, refPrice)}`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<HistoryResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => setState({ status: 'done', data }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [source, refPrice, range]);

  const data = state.status === 'done' ? state.data : null;
  const candles = useMemo(() => data?.candles ?? [], [data]);
  const summary = useMemo(() => summarizeCandles(candles), [candles]);

  const geometry = useMemo(() => {
    if (candles.length < 2 || !summary) return null;
    const PRICE_H = H - VOLUME_H;
    const priceSpan = summary.high - summary.low || summary.high * 0.01 || 1;
    const lo = summary.low - priceSpan * 0.06;
    const hi = summary.high + priceSpan * 0.06;
    const ticks = [hi - (hi - lo) * 0.1, (hi + lo) / 2, lo + (hi - lo) * 0.1];
    // Sub-cent prices are long: size the axis gutter to the longest label.
    const padRight = Math.ceil(Math.max(...ticks.map((t) => formatPrice(t).length)) * AXIS_CHAR) + 10;
    const innerW = W - PAD.left - padRight;
    // Position by time, not by index: young DEX pools only report intervals
    // that had trades, and gaps must stay visible as gaps.
    const t0 = candles[0].t;
    const span = Math.max(1, candles[candles.length - 1].t - t0);
    const x = (i: number) => PAD.left + ((candles[i].t - t0) / span) * innerW;
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (PRICE_H - PAD.top);
    const maxVol = Math.max(0, ...candles.map((c) => c.v ?? 0));
    const volTop = PRICE_H + 14;
    const volH = H - PAD.bottom - volTop;
    const line = candles.map((c, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(c.c).toFixed(1)}`).join('');
    const area = `${line}L${x(candles.length - 1).toFixed(1)},${PRICE_H}L${x(0).toFixed(1)},${PRICE_H}Z`;
    const barW = Math.min(14, Math.max(1, (innerW * (candles.length > 1 ? Math.min(...candles.slice(1).map((c, i) => c.t - candles[i].t)) : span)) / span - 1));
    return { x, y, line, area, maxVol, volTop, volH, ticks, barW, t0, span, innerW, right: W - padRight };
  }, [candles, summary, W, H]);

  const up = summary ? summary.last >= summary.first : true;
  const stroke = up ? CHART.pos : CHART.neg;
  const active = cursor !== null ? candles[cursor] : null;

  function moveTo(clientX: number) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !geometry) return;
    const sx = ((clientX - box.left) / box.width) * W;
    const t = geometry.t0 + ((sx - PAD.left) / geometry.innerW) * geometry.span;
    let best = 0;
    for (let i = 1; i < candles.length; i++) if (Math.abs(candles[i].t - t) < Math.abs(candles[best].t - t)) best = i;
    setCursor(best);
  }

  return (
    <div>
      <TileHead
        id="price-title"
        title="Price"
        note={
          summary && data?.status === 'verified' ? (
            <span className={`num font-medium ${changeColor(summary.changePct)}`}>
              {formatPercent(summary.changePct)} {coverageLabel(candles, data.interval, range)}
            </span>
          ) : (
            <>&nbsp;</>
          )
        }
        aside={
          <div className="no-print">
            <Segmented label="Chart range" options={HISTORY_RANGES} value={range} onChange={onRange} disabled={!source} />
          </div>
        }
      />

      <div className="pt-4">
        {!source || refPrice === null ? (
          <Empty title="No verified history source for this asset">
            MOVING&apos;s current data plan has no historical candles, and no free venue could be matched to this asset. The
            reading uses the reported interval changes instead.
          </Empty>
        ) : state.status === 'loading' ? (
          <div className={`skeleton ${CHART_BOX}`} aria-label="Loading price history" />
        ) : state.status === 'error' || !data ? (
          <Empty title="Price history is unavailable right now">The reading does not depend on it.</Empty>
        ) : data.status === 'mismatch' ? (
          <Empty title="History withheld: the venue may list a different asset">
            {data.venue}&apos;s latest price differs from the {symbol} quote MOVING analysed by{' '}
            {data.priceGap !== null ? `${(data.priceGap * 100).toFixed(1)}%` : 'too much'}. Rather than risk drawing another
            asset&apos;s chart, none is shown.
          </Empty>
        ) : data.status === 'stale' ? (
          <Empty title="History withheld: the venue's data is out of date">
            The newest candle from {data.venue} is too old to describe the current move.
          </Empty>
        ) : data.status !== 'verified' || !geometry ? (
          <Empty title="No verified price history for this asset">
            {data.venue} has no usable candles for {symbol} in this range.
          </Empty>
        ) : (
          <>
            <div className="relative">
              <svg
                ref={svgRef}
                data-print-short
                viewBox={`0 0 ${W} ${H}`}
                className={`${CHART_BOX} touch-pan-y `}
                role="img"
                aria-label={`${symbol} price over ${range}. Use the left and right arrow keys to read each interval: from ${formatPrice(summary!.first)} to ${formatPrice(summary!.last)}, high ${formatPrice(summary!.high)}, low ${formatPrice(summary!.low)}.`}
                tabIndex={0}
                onPointerMove={(e) => moveTo(e.clientX)}
                onPointerLeave={() => setCursor(null)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setCursor((c) => Math.max(0, (c ?? candles.length) - 1));
                  if (e.key === 'ArrowRight') setCursor((c) => Math.min(candles.length - 1, (c ?? -1) + 1));
                  if (e.key === 'Escape') setCursor(null);
                }}
              >
                <defs>
                  <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={stroke} stopOpacity="0.25" />
                    <stop offset="1" stopColor={stroke} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {geometry.ticks.map((t) => (
                  <g key={t}>
                    <line x1={PAD.left} x2={geometry.right} y1={geometry.y(t)} y2={geometry.y(t)} stroke={CHART.grid} />
                    <text x={geometry.right + 8} y={geometry.y(t) + 4} className="fill-ink-3 num" style={{ fontSize: 12 }}>
                      {formatPrice(t)}
                    </text>
                  </g>
                ))}
                <path d={geometry.area} fill="url(#price-fill)" />
                <path d={geometry.line} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinejoin="round" pathLength={1} className="draw" style={{ strokeDasharray: 1 }} />
                {geometry.maxVol > 0
                  ? candles.map((c, i) =>
                      c.v ? (
                        <rect
                          key={c.t}
                          x={geometry.x(i) - geometry.barW / 2}
                          y={geometry.volTop + geometry.volH * (1 - c.v / geometry.maxVol)}
                          width={geometry.barW}
                          height={(geometry.volH * c.v) / geometry.maxVol}
                          fill={i === cursor ? CHART.accent : CHART.bar}
                        />
                      ) : null
                    )
                  : null}
                {cursor !== null && active ? (
                  <g>
                    <line x1={geometry.x(cursor)} x2={geometry.x(cursor)} y1={PAD.top} y2={H - PAD.bottom} stroke={CHART.cursor} strokeDasharray="3 3" />
                    <circle cx={geometry.x(cursor)} cy={geometry.y(active.c)} r={4} fill={CHART.surface} stroke={stroke} strokeWidth={2} />
                  </g>
                ) : null}
                <text x={PAD.left} y={H - 4} className="fill-ink-3 num" style={{ fontSize: 12 }}>
                  {formatTime(candles[0].t, range)}
                </text>
                <text x={geometry.right} y={H - 4} textAnchor="end" className="fill-ink-3 num" style={{ fontSize: 12 }}>
                  {formatTime(candles[candles.length - 1].t, range)}
                </text>
              </svg>

              {active && cursor !== null ? (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-[16px] bg-overlay px-3 py-2 text-12 shadow-tip"
                  style={geometry.x(cursor) / W > 0.6 ? { left: '1rem' } : { right: '5rem' }}
                  aria-live="polite"
                >
                  <div className="num text-ink-3">{formatTime(active.t, range, true)}</div>
                  <div className="num mt-1 text-14 text-ink">{formatPrice(active.c)}</div>
                  <div className="num mt-1 grid grid-cols-[auto_auto] gap-x-3 text-12">
                    <span className="text-ink-3">High</span>
                    <span className="text-ink-2">{formatPrice(active.h)}</span>
                    <span className="text-ink-3">Low</span>
                    <span className="text-ink-2">{formatPrice(active.l)}</span>
                    {active.v !== null ? (
                      <>
                        <span className="text-ink-3">Volume</span>
                        <span className="text-ink-2">{formatCompactUsd(active.v)}</span>
                      </>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
            <p className="mt-3 max-w-prose text-13 text-ink-3">
              {data.venue} candles, {intervalLabel(data.interval)}. Volume bars show this venue only, not the market-wide
              figure used in the analysis. Price matches MOVING&apos;s
              quote within {data.priceGap !== null ? `${(data.priceGap * 100).toFixed(1)}%` : '6%'}.{' '}
              {data.sourceUrl ? (
                <a href={data.sourceUrl} target="_blank" rel="noreferrer noopener" className="link">
                  Open venue
                </a>
              ) : null}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[280px] flex-col justify-center rounded-[20px] bg-raised p-6">
      <p className="over text-caution">History not shown</p>
      <p className="mt-3 text-18 text-ink">{title}</p>
      <p className="mt-2 max-w-prose text-14 text-ink-2">{children}</p>
    </div>
  );
}

const RANGE_SECONDS: Record<HistoryRange, number> = { '1D': 86_400, '7D': 604_800, '30D': 2_592_000 };

/** "over 7D", or the real span when the venue has less history than the range (new pools). */
function coverageLabel(candles: { t: number }[], interval: number, range: HistoryRange): string {
  if (candles.length === 0) return `over ${range}`;
  const covered = candles[candles.length - 1].t - candles[0].t + interval;
  if (covered >= RANGE_SECONDS[range] * 0.8) return `over ${range}`;
  const hours = covered / 3600;
  return `over the ${hours < 48 ? `${Math.max(1, Math.round(hours))}h` : `${Math.round(hours / 24)}d`} of history available`;
}

function intervalLabel(seconds: number): string {
  if (seconds < 3600) return `${seconds / 60}-minute intervals`;
  if (seconds < 86_400) return seconds === 3600 ? 'hourly' : `${seconds / 3600}-hour intervals`;
  return 'daily';
}

function formatTime(t: number, range: HistoryRange, long = false): string {
  const d = new Date(t * 1000);
  if (range === '1D' && !long) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleString([], { month: 'short', day: 'numeric', ...(long || range !== '30D' ? { hour: '2-digit', minute: '2-digit' } : {}) });
}
