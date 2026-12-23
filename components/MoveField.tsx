'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { formatPercent } from '@/lib/format';
import { CHART } from '@/lib/chart-colors';
import type { FieldPoint } from '@/types';

const W = 640;
const H = 420;
const X_LIMIT = 40; // percent
const Y_LIMIT = 500; // percent
const X_TICKS = [-20, -5, 0, 5, 20];
const Y_TICKS = [-50, 0, 100, 400];
const POS = CHART.pos;
const NEG = CHART.neg;
const FLAT = CHART.inkFlat;

/** Signed square-root scale: keeps outliers on the chart without hiding small moves. */
function sroot(v: number, limit: number): number {
  const clamped = Math.max(-limit, Math.min(limit, v));
  return (Math.sign(clamped) * Math.sqrt(Math.abs(clamped))) / Math.sqrt(limit);
}

interface Props {
  points: FieldPoint[];
  asOf: string | null;
  activeId?: number | null;
  onPick: (symbol: string) => void;
}

const QUADRANTS = [
  { key: 'tl', label: 'Falling with volume' },
  { key: 'tr', label: 'Rising with volume' },
  { key: 'bl', label: 'Drifting lower' },
  { key: 'br', label: 'Rising on thinner flow' }
] as const;

/**
 * The move field: every eligible top-100 asset placed by what its price did
 * (x) against what its trading volume did (y) over 24 hours. The quadrants are
 * the distinction the analysis engine draws: a move with volume behind it
 * reads differently from one without. Selecting a dot opens its dossier.
 */
export function MoveField({ points, asOf, activeId, onPick }: Props) {
  const [hover, setHover] = useState<FieldPoint | null>(null);
  const [k, setK] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);

  // Text is in viewBox units; scale it so it stays ~12px on screen however
  // narrow the chart is drawn.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0) setK(Math.min(2.2, Math.max(0.7, W / width)));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  // Padding grows with the text so tick labels never run into the plot.
  const pad = useMemo(() => ({ top: 16, right: 12, bottom: Math.round(10 + 18 * k), left: Math.round(14 + 34 * k) }), [k]);
  const inside = k < 1.35;
  const fs = (px: number) => ({ fontSize: px * k });

  const scale = useMemo(() => {
    const innerW = W - pad.left - pad.right;
    const innerH = H - pad.top - pad.bottom;
    const zero = pad.top + innerH * 0.62;
    return {
      x: (v: number) => pad.left + ((sroot(v, X_LIMIT) + 1) / 2) * innerW,
      y: (v: number) =>
        v >= 0
          ? zero - (Math.sqrt(Math.min(v, Y_LIMIT)) / Math.sqrt(Y_LIMIT)) * (zero - pad.top)
          : zero + (Math.sqrt(Math.min(-v, 100)) / 10) * (pad.top + innerH - zero)
    };
  }, [pad]);

  const placed = useMemo(() => {
    const maxCap = Math.max(1, ...points.map((p) => p.marketCap ?? 0));
    return points.map((p) => ({
      p,
      x: scale.x(p.priceChange24h),
      y: scale.y(p.volumeChange24h),
      r: 2.5 + 7 * Math.sqrt((p.marketCap ?? 0) / maxCap)
    }));
  }, [points, scale]);

  // Label the most extreme points, skipping labels that would collide.
  const labelled = useMemo(() => {
    const ranked = [...placed].sort(
      (a, b) =>
        Math.abs(b.p.priceChange24h) + Math.abs(b.p.volumeChange24h) / 10 - (Math.abs(a.p.priceChange24h) + Math.abs(a.p.volumeChange24h) / 10)
    );
    const boxes: Array<{ x: number; y: number; w: number; h: number }> = [];
    const ids = new Set<number>();
    for (const item of ranked) {
      if (ids.size >= (k > 1.5 ? 5 : 10)) break;
      const box = { x: item.x + item.r + 3, y: item.y - 9 * k, w: (item.p.symbol.length * 7.4 + 6) * k, h: 14 * k };
      if (box.x + box.w > W - pad.right) continue;
      // Nor may a label cover another coin's dot.
      if (placed.some((o) => o !== item && o.x + o.r > box.x && o.x - o.r < box.x + box.w && o.y + o.r > box.y && o.y - o.r < box.y + box.h)) continue;
      if (boxes.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue;
      boxes.push(box);
      ids.add(item.p.id);
    }
    return ids;
  }, [placed, k, pad.right]);

  function nearest(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const sx = ((clientX - box.left) / box.width) * W;
    const sy = ((clientY - box.top) / box.height) * H;
    let best: (typeof placed)[number] | null = null;
    let bestD = (22 * k) ** 2;
    for (const item of placed) {
      const d = (item.x - sx) ** 2 + (item.y - sy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  const zeroX = scale.x(0);
  const zeroY = scale.y(0);
  const hovered = hover ? placed.find((item) => item.p.id === hover.id) : null;
  const up = points.filter((p) => p.priceChange24h > 0).length;
  const time = asOf ? new Date(asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
  const corner = {
    tl: { x: pad.left + 8, y: pad.top + 14 * k, anchor: 'start' },
    tr: { x: W - pad.right - 8, y: pad.top + 14 * k, anchor: 'end' },
    bl: { x: pad.left + 8, y: H - pad.bottom - 8, anchor: 'start' },
    br: { x: W - pad.right - 8, y: H - pad.bottom - 8, anchor: 'end' }
  } as const;

  return (
    <figure>
      <div className="flex items-baseline justify-between gap-4 pb-2">
        <span className="over">Volume change, 24h ↑</span>
        <span className="over">Price change, 24h →</span>
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full cursor-crosshair touch-manipulation select-none"
          role="img"
          aria-label={`Scatter of ${points.length} large-cap assets by 24 hour price change and volume change. ${up} are up on the day. The list of largest moves next to it gives keyboard access to the same assets.`}
          onPointerMove={(e) => setHover(nearest(e.clientX, e.clientY)?.p ?? null)}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const hit = nearest(e.clientX, e.clientY);
            if (hit) onPick(hit.p.symbol);
          }}
        >
          <rect x={pad.left} y={pad.top} width={W - pad.left - pad.right} height={zeroY - pad.top} fill={CHART.wash} />

          {X_TICKS.map((t) => (
            <g key={`x${t}`}>
              <line x1={scale.x(t)} x2={scale.x(t)} y1={pad.top} y2={H - pad.bottom} stroke={CHART.grid} />
              <text x={scale.x(t)} y={H - pad.bottom + 14 * k} textAnchor="middle" className="num fill-ink-3" style={fs(11)}>
                {t > 0 ? `+${t}%` : `${t}%`}
              </text>
            </g>
          ))}
          {Y_TICKS.map((t) => (
            <g key={`y${t}`}>
              <line x1={pad.left} x2={W - pad.right} y1={scale.y(t)} y2={scale.y(t)} stroke={CHART.grid} />
              <text x={pad.left - 8} y={scale.y(t) + 4 * k} textAnchor="end" className="num fill-ink-3" style={fs(11)}>
                {t > 0 ? `+${t}%` : `${t}%`}
              </text>
            </g>
          ))}
          <line x1={zeroX} x2={zeroX} y1={pad.top} y2={H - pad.bottom} stroke={CHART.gridStrong} />
          <line x1={pad.left} x2={W - pad.right} y1={zeroY} y2={zeroY} stroke={CHART.gridStrong} />

          {inside ? (
            <g className="fill-ink-3" style={fs(12)}>
              {QUADRANTS.map((q) => (
                <text key={q.key} x={corner[q.key].x} y={corner[q.key].y} textAnchor={corner[q.key].anchor}>
                  {q.label}
                </text>
              ))}
            </g>
          ) : null}

          {placed.map(({ p, x, y, r }) => {
            const color = p.priceChange24h > 0 ? POS : p.priceChange24h < 0 ? NEG : FLAT;
            const isActive = p.id === activeId;
            const dim = hover && hover.id !== p.id;
            return (
              <g key={p.id}>
                <circle cx={x} cy={y} r={r} fill={color} fillOpacity={dim ? 0.18 : 0.5} stroke={color} strokeOpacity={dim ? 0.3 : 0.9} strokeWidth={0.8} />
                {isActive ? <circle cx={x} cy={y} r={r + 5} fill="none" stroke={CHART.accent} strokeWidth={1.5} /> : null}
                {labelled.has(p.id) || isActive ? (
                  <text
                    x={x + r + 3}
                    y={y + 4 * k}
                    className="num fill-ink"
                    style={fs(11)}
                    paintOrder="stroke"
                    stroke={CHART.surface}
                    strokeWidth={3 * k}
                    strokeLinejoin="round"
                  >
                    {p.symbol}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {hovered ? (
          <div
            className="pointer-events-none absolute z-10 min-w-[160px] -translate-x-1/2 rounded-[16px] border border-line-strong bg-raised px-3 py-2 text-13 shadow-tip"
            style={{ left: `${Math.min(85, Math.max(15, (hovered.x / W) * 100))}%`, top: `calc(${(hovered.y / H) * 100}% + 14px)` }}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="num text-14 text-ink">{hovered.p.symbol}</span>
              <span className="num text-12 text-ink-3">{hovered.p.rank ? `#${hovered.p.rank}` : ''}</span>
            </div>
            <div className="num mt-1 grid grid-cols-[auto_auto] justify-between gap-x-4">
              <span className="text-ink-3">Price</span>
              <span className={hovered.p.priceChange24h >= 0 ? 'text-pos' : 'text-neg'}>{formatPercent(hovered.p.priceChange24h)}</span>
              <span className="text-ink-3">Volume</span>
              <span className="text-ink">{formatPercent(hovered.p.volumeChange24h)}</span>
            </div>
            <div className="mt-1.5 text-12 text-accent">Select to open the dossier</div>
          </div>
        ) : null}
      </div>
      {inside ? null : (
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-13 text-ink-3" aria-label="Quadrants">
          {QUADRANTS.map((q) => (
            <li key={q.key} className={q.key.endsWith('r') ? 'text-right' : ''}>
              {q.label}
            </li>
          ))}
        </ul>
      )}
      <figcaption className="mt-4 text-13 text-ink-3">
        {points.length} of the top 100 by market cap, stablecoins and wrapped tokens excluded. Square-root axes keep
        outliers visible. CoinMarketCap{time ? `, quotes as of ${time}` : ''}.
      </figcaption>
    </figure>
  );
}
