'use client';

import { useMemo, useState } from 'react';

import { changeColor } from '@/components/ui';
import { CHART } from '@/lib/chart-colors';
import { formatPercent } from '@/lib/format';
import type { WhyReport } from '@/types';

const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);

/**
 * The last 24 hours of the coin against the typical large coin, both from
 * zero, with the stretch that carried the move shaded. Lines are drawn in a
 * stretched box; every label is HTML, so text keeps its size.
 */
export function WhyChart({ why }: { why: WhyReport }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const { line, marketLine, move } = why;
  const n = line.length;

  const { path, marketPath, y, zero } = useMemo(() => {
    const all = [...line, ...(marketLine ?? []), 0];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const pad = (hi - lo || 1) * 0.08;
    const toY = (v: number) => (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * 100;
    const draw = (values: number[]) => values.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (n - 1)) * 100).toFixed(2)},${toY(v).toFixed(2)}`).join('');
    return { path: draw(line), marketPath: marketLine ? draw(marketLine) : null, y: toY, zero: toY(0) };
  }, [line, marketLine, n]);

  const at = (t: number) => ((t - why.t0) / (n * why.step)) * 100;
  const left = move ? Math.max(0, at(move.start)) : 0;
  const width = move ? Math.max(0.6, Math.min(100, at(move.end)) - left) : 0;
  const shown = cursor ?? n - 1;
  const x = (shown / (n - 1)) * 100;
  const moveTo = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setCursor(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))));
  };

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-14 font-medium">
        <span className="inline-flex items-center gap-2 text-ink">
          <span aria-hidden="true" className="h-1 w-4 rounded-full bg-accent" />
          {why.symbol} <span className={`num ${changeColor(line[shown])}`}>{formatPercent(line[shown])}</span>
        </span>
        {marketLine ? (
          <span className="inline-flex items-center gap-2 text-ink-2">
            <span aria-hidden="true" className="h-1 w-4 rounded-full bg-ink-3" />
            Typical large coin <span className={`num ${changeColor(marketLine[shown])}`}>{formatPercent(marketLine[shown])}</span>
          </span>
        ) : null}
        <span className="num text-ink-3 sm:ml-auto">{clock(Math.min(why.asOf, why.t0 + (shown + 1) * why.step))} UTC</span>
      </figcaption>
      <div
        className="relative mt-4 h-[220px] touch-pan-y sm:h-[320px]"
        role="img"
        data-print-short
        tabIndex={0}
        aria-label={`${why.symbol} over 24 hours: ${formatPercent(line[n - 1])}${marketLine ? `, typical large coin ${formatPercent(marketLine[n - 1])}` : ''}.${
          move ? ` The main move ran from ${clock(move.start)} to ${clock(move.end)} UTC.` : ''
        } Use the left and right arrow keys to read each interval.`}
        onPointerMove={moveTo}
        onPointerDown={moveTo}
        onPointerLeave={() => setCursor(null)}
        onBlur={() => setCursor(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setCursor(Math.max(0, Math.min(n - 1, shown + (e.key === 'ArrowLeft' ? -3 : 3))));
        }}
      >
        {move ? <span aria-hidden="true" className={`absolute inset-y-0 rounded-[8px] ${move.isDistinct ? 'bg-accent/15' : 'bg-fg/5'}`} style={{ left: `${left}%`, width: `${width}%` }} /> : null}
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="100" y1={zero} y2={zero} stroke={CHART.gridStrong} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          <path d={`${path}L100,100L0,100Z`} fill={CHART.accent} fillOpacity="0.1" />
          {marketPath ? <path d={marketPath} fill="none" stroke={CHART.inkFlat} strokeWidth={2} vectorEffect="non-scaling-stroke" /> : null}
          <path d={path} fill="none" stroke={CHART.accent} strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {cursor !== null ? <span aria-hidden="true" className="absolute inset-y-0 w-px bg-fg/40" style={{ left: `${x}%` }} /> : null}
        <span aria-hidden="true" className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-accent" style={{ left: `${x}%`, top: `${y(line[shown])}%` }} />
      </div>
      <div className="num mt-2 flex justify-between text-13 text-ink-3" aria-hidden="true">
        <span>{clock(why.t0)}</span>
        <span>{clock(why.t0 + (n * why.step) / 2)}</span>
        <span>{clock(why.asOf)} UTC</span>
      </div>
    </figure>
  );
}
