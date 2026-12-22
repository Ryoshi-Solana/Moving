import type { ResilienceBoard } from '@/types';

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/**
 * Every coin in the group on one line, calmest on the left. Position is the
 * size of a normal day on a log scale, because swings differ by multiples.
 * The shaded ends are the calmest and wildest fifths the record covers.
 */
export function ResilienceStrip({ board, mark }: { board: ResilienceBoard; mark?: { symbol: string; volatility: number; member: string | null } }) {
  const coins = board.coins;
  const calmest = coins[0];
  const wildest = coins[coins.length - 1];
  const lo = Math.log(Math.min(calmest.volatility, mark?.volatility ?? Infinity));
  const hi = Math.log(Math.max(wildest.volatility, mark?.volatility ?? 0));
  const x = (v: number) => 2 + ((Math.log(v) - lo) / Math.max(hi - lo, 1e-9)) * 96;
  const n = Math.floor(coins.length / 5);
  // Halfway to the next coin, so the shading never cuts through a dot.
  const calmEdge = (x(coins[n - 1].volatility) + x(coins[n].volatility)) / 2;
  const wildEdge = (x(coins[coins.length - n].volatility) + x(coins[coins.length - n - 1].volatility)) / 2;
  const at = mark ? x(mark.volatility) : 0;

  return (
    <figure>
      <div
        role="img"
        aria-label={`${coins.length} coins by the size of a normal day, from ${calmest.symbol} at ${pct(calmest.volatility)} to ${wildest.symbol} at ${pct(wildest.volatility)}.${
          mark ? ` ${mark.symbol} is at ${pct(mark.volatility)}.` : ''
        }`}
      >
        <div className="relative h-7" aria-hidden="true">
          {mark ? (
            <span
              className="num absolute bottom-1 whitespace-nowrap text-13 text-accent"
              style={at > 50 ? { right: `${100 - at}%`, transform: 'translateX(12px)' } : { left: `${at}%`, transform: 'translateX(-12px)' }}
            >
              {mark.symbol} {pct(mark.volatility)}
            </span>
          ) : null}
        </div>
        <div className="relative h-12 overflow-hidden rounded-[6px] border border-line bg-surface" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 bg-fg/5" style={{ width: `${calmEdge}%` }} />
          <span className="absolute inset-y-0 right-0 bg-fg/5" style={{ width: `${100 - wildEdge}%` }} />
          {coins
            .filter((c) => c.symbol !== mark?.member)
            .map((c) => (
              <span
                key={c.symbol}
                title={`${c.symbol}: ${pct(c.volatility)}`}
                className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-surface bg-ink-3"
                style={{ left: `${x(c.volatility)}%` }}
              />
            ))}
          {mark ? <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent" style={{ left: `${at}%` }} /> : null}
        </div>
      </div>
      <figcaption className="num mt-2 flex justify-between gap-4 text-12 text-ink-3">
        <span>
          Calmest: {calmest.symbol} {pct(calmest.volatility)}
        </span>
        <span className="text-right">
          Wildest: {wildest.symbol} {pct(wildest.volatility)}
        </span>
      </figcaption>
    </figure>
  );
}

/** Shares drawn against the 50% line that chance alone would give. */
export function RecordBars({ rows }: { rows: Array<{ label: string; value: number }> }) {
  return (
    <dl className="space-y-4">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-14 text-ink-2">{r.label}</dt>
            <dd className="num shrink-0 text-14 text-ink">{r.value.toFixed(1)}%</dd>
          </div>
          <div className="relative mt-2 h-2 rounded-full bg-overlay" aria-hidden="true">
            <span className={`absolute inset-y-0 left-0 rounded-full ${r.value > 50 ? 'bg-ink-2' : 'bg-ink-3'}`} style={{ width: `${r.value}%` }} />
            <span className="absolute -inset-y-1 left-1/2 w-px bg-ink" />
          </div>
        </div>
      ))}
    </dl>
  );
}
