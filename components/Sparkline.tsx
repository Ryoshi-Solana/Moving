import { CHART } from '@/lib/chart-colors';

/** A small closing-price line. Decorative: the figures beside it carry the data. */
export function Sparkline({ values, width = 120, height = 32 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <polyline points={points} fill="none" stroke={values[values.length - 1] >= values[0] ? CHART.pos : CHART.neg} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
