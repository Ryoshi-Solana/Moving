import { THRESHOLDS } from '@/analysis/signals';
import { formatPercent, formatRatio } from '@/lib/format';
import { changeColor } from '@/components/ui';
import type { AssetSnapshot, Signals } from '@/types';

/**
 * Move profile: the reported change over each look-back window. These are
 * independent "change since N ago" figures from the provider, drawn as bars —
 * deliberately not joined into a line, because they are not a price path.
 */
export function MoveProfile({ asset }: { asset: AssetSnapshot }) {
  const windows =
    asset.dataSource === 'DexScreener' && asset.dex
      ? [
          { label: '5m', value: asset.dex.priceChange.m5 },
          { label: '1h', value: asset.dex.priceChange.h1 },
          { label: '6h', value: asset.dex.priceChange.h6 },
          { label: '24h', value: asset.dex.priceChange.h24 }
        ]
      : [
          { label: '1h', value: asset.percentChange1h },
          { label: '24h', value: asset.percentChange24h },
          { label: '7d', value: asset.percentChange7d },
          { label: '30d', value: asset.percentChange30d }
        ];
  const max = Math.max(1, ...windows.map((w) => Math.abs(w.value ?? 0)));

  return (
    <div>
      <h3 className="text-16 font-medium text-ink">Move profile</h3>
      <p className="mt-1 text-13 text-ink-3">Change over each window, measured back from the latest quote.</p>
      <dl className="mt-5 space-y-3">
        {windows.map((w) => {
          const pct = w.value === null ? 0 : (Math.abs(w.value) / max) * 50;
          return (
            <div key={w.label} className="grid grid-cols-[40px_1fr_72px] items-center gap-3">
              <dt className="num text-13 text-ink-2">{w.label}</dt>
              <dd className="relative h-[14px]" aria-hidden="true">
                <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                {w.value !== null ? (
                  <span
                    className={`absolute inset-y-[2px] rounded-[2px] ${w.value >= 0 ? 'bg-pos' : 'bg-neg'}`}
                    style={w.value >= 0 ? { left: '50%', width: `${pct}%` } : { right: '50%', width: `${pct}%` }}
                  />
                ) : (
                  <span className="absolute inset-y-[6px] left-[20%] right-[20%] border-t border-dashed border-line-strong" />
                )}
              </dd>
              <dd className={`num text-right text-13 ${w.value === null ? 'text-ink-3' : changeColor(w.value)}`}>
                {w.value === null ? 'n/a' : formatPercent(w.value)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/**
 * The three readings the engine leans on most, each on a scale marked with
 * the engine's own thresholds, so the user can see how close a call was.
 */
export function SignalGauges({ signals }: { signals: Signals }) {
  const turnoverMax = THRESHOLDS.turnover.elevated * 2;
  return (
    <div>
      <h3 className="text-16 font-medium text-ink">Engine inputs</h3>
      <p className="mt-1 text-13 text-ink-3">Tick marks are the engine&apos;s own thresholds.</p>
      <div className="mt-5 space-y-6">
        <Gauge
          label="Volume confirmation"
          note="How strongly the 24h volume change backs the price move (0 to 1)."
          value={signals.volumeConfirmation}
          min={0}
          max={1}
          display={signals.volumeConfirmation === null ? 'n/a' : signals.volumeConfirmation.toFixed(2)}
          marks={[{ at: 0.15, label: 'confirms' }]}
        />
        <Gauge
          label="Turnover"
          note="24h volume as a share of market cap."
          value={signals.turnover === null ? null : Math.min(signals.turnover, turnoverMax)}
          min={0}
          max={turnoverMax}
          display={signals.turnover === null ? 'n/a' : `${formatRatio(signals.turnover)}, ${signals.turnoverLevel}`}
          marks={[
            { at: THRESHOLDS.turnover.normal, label: 'normal' },
            { at: THRESHOLDS.turnover.elevated, label: 'elevated' }
          ]}
        />
        <Gauge
          label="Trend alignment"
          note="Agreement between the 1h, 24h and 7d directions (−1 to +1)."
          value={signals.trendAlignment}
          min={-1}
          max={1}
          display={signals.trendAlignment.toFixed(2)}
          marks={[{ at: 0, label: 'mixed' }]}
          origin={0}
        />
      </div>
    </div>
  );
}

function Gauge({
  label,
  note,
  value,
  min,
  max,
  display,
  marks,
  origin
}: {
  label: string;
  note: string;
  value: number | null;
  min: number;
  max: number;
  display: string;
  marks: Array<{ at: number; label: string }>;
  /** Bipolar scales fill from this value instead of from the left edge. */
  origin?: number;
}) {
  const pos = (v: number) => ((v - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-14 text-ink">{label}</span>
        <span className={`num text-13 ${value === null ? 'text-ink-3' : 'text-ink'}`}>{display}</span>
      </div>
      <div className="relative mt-3 h-[6px] rounded-full bg-overlay" role="presentation">
        {value !== null ? (
          origin === undefined ? (
            <span className="absolute inset-y-0 left-0 rounded-full bg-ink-2" style={{ width: `${Math.max(1.5, pos(value))}%` }} />
          ) : (
            <span
              className="absolute inset-y-0 rounded-full bg-ink-2"
              style={{ left: `${Math.min(pos(value), pos(origin))}%`, width: `${Math.max(1.5, Math.abs(pos(value) - pos(origin)))}%` }}
            />
          )
        ) : null}
        {marks.map((m) => (
          <span key={m.at} className="absolute -top-[3px] h-[12px] w-px bg-ink-3" style={{ left: `${pos(m.at)}%` }} />
        ))}
      </div>
      <div className="relative mt-1.5 h-5 leading-5">
        {marks
          .filter((m) => m.label)
          .map((m) => (
            <span key={m.at} className="absolute -translate-x-1/2 text-12 text-ink-3" style={{ left: `${pos(m.at)}%` }}>
              {m.label}
            </span>
          ))}
      </div>
      <p className="mt-2 text-12 text-ink-3">{note}</p>
    </div>
  );
}
