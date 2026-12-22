import { CHART } from '@/lib/chart-colors';
import { formatPercent, formatPrice } from '@/lib/format';
import type { BiasSide, BiasTimeline as Timeline } from '@/types';

const FILL: Record<BiasSide, string> = { bullish: 'bg-pos', neutral: 'bg-ink-3/40', bearish: 'bg-neg' };
const TEXT: Record<BiasSide, string> = { bullish: 'text-pos', neutral: 'text-ink-2', bearish: 'text-neg' };
const WORD: Record<BiasSide, string> = { bullish: 'Bullish', neutral: 'Neutral', bearish: 'Bearish' };
const SHOWN_CHANGES = 4;
const W = 600;
const H = 96;

const day = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** How the bias read on each recent day, against price, and what followed each change. */
export function BiasTimeline({ timeline, symbol }: { timeline: Timeline; symbol: string }) {
  const { points, changes } = timeline;
  const closes = points.map((p) => p.close);
  const min = Math.min(...closes);
  const span = Math.max(...closes) - min || 1;
  // x at the middle of each day's cell, so the line and the strip line up.
  const line = points.map((p, i) => `${(((i + 0.5) / points.length) * W).toFixed(1)},${(H - 4 - ((p.close - min) / span) * (H - 8)).toFixed(1)}`).join(' ');
  const count = (side: BiasSide) => points.filter((p) => p.side === side).length;

  return (
    <div className="mt-12">
      <h3 className="text-16 font-medium text-ink">How the reading has moved</h3>
      <p className="mt-1 text-13 text-ink-3">The last {points.length} days of {symbol}: closing price above, what the rule read below.</p>
      <div
        className="mt-4"
        role="img"
        aria-label={`Over ${points.length} days the rule read bullish on ${count('bullish')}, neutral on ${count('neutral')} and bearish on ${count('bearish')}.`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-24 w-full" aria-hidden="true">
          <polyline points={line} fill="none" stroke={CHART.ink} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="mt-2 flex h-4 overflow-hidden rounded-[3px]" aria-hidden="true">
          {points.map((p) => (
            <span key={p.t} className={`flex-1 ${FILL[p.side]}`} title={`${day(p.t)}: ${WORD[p.side]} (${p.score > 0 ? '+' : ''}${p.score})`} />
          ))}
        </div>
      </div>
      <div className="num mt-2 flex justify-between text-12 text-ink-3">
        <span>{day(points[0].t)}</span>
        <span>{day(points[points.length - 1].t)}</span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-12 text-ink-3">
        {(['bullish', 'neutral', 'bearish'] as BiasSide[]).map((side) => (
          <li key={side} className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-[2px] ${FILL[side]}`} />
            {WORD[side]} <span className="num">{count(side)}</span>
          </li>
        ))}
      </ul>

      {changes.length ? (
        <table className="mt-6 w-full border-collapse text-left">
          <caption className="sr-only">Latest changes of the reading and the price move in the 7 days after each</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over py-3 font-normal">Changed</th>
              <th scope="col" className="over py-3 font-normal">To</th>
              <th scope="col" className="over hidden py-3 text-right font-normal sm:table-cell">Price then</th>
              <th scope="col" className="over py-3 text-right font-normal">7 days later</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {changes.slice(0, SHOWN_CHANGES).map((c) => (
              <tr key={c.t}>
                <th scope="row" className="num py-2 pr-3 text-14 font-normal text-ink-2">{day(c.t)}</th>
                <td className="py-2 pr-3 text-14">
                  <span className={TEXT[c.to]}>{WORD[c.to]}</span>
                  <span className="hidden text-ink-3 sm:inline"> from {WORD[c.from].toLowerCase()}</span>
                </td>
                <td className="num hidden py-2 text-right text-14 text-ink sm:table-cell">{formatPrice(c.close)}</td>
                <td className={`num py-2 text-right text-14 ${c.after === null ? 'text-ink-3' : c.after >= 0 ? 'text-pos' : 'text-neg'}`}>
                  {c.after === null ? 'not yet' : formatPercent(c.after)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-6 text-14 text-ink-2">The side of the reading has not changed in this window.</p>
      )}
    </div>
  );
}
