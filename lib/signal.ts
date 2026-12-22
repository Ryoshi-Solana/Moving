import type {
  Backtest,
  BacktestBucket,
  Bias,
  BiasChange,
  BiasSide,
  BiasTimeline,
  Candle,
  SignalComponent,
  SignalLevels,
  SignalReading,
  TimelinePoint
} from '@/types';

/**
 * The MOVING bias model. Pure functions over daily candles, no network.
 *
 * The bias is an opinion, so it is built to be checked: the exact rule that
 * produces today's reading is run over every earlier day of the same asset's
 * history (`backtest`), and the result is shown next to the reading. The score
 * at day i only ever sees candles up to day i, so the backtest cannot peek.
 *
 * Four inputs, each in [-1, 1], combined by fixed weights:
 *   trend     close vs its 20- and 50-day averages, and the averages' order
 *   momentum  14-day change measured in units of the asset's own volatility
 *   strength  RSI(14) distance from 50
 *   volume    7-day volume against the prior 30 days, signed by the 7-day move
 * Volume is dropped (and the other weights renormalised) when the venue does
 * not report it.
 */

export const MIN_CANDLES = 60;
export const HORIZON_DAYS = 7;
const WARMUP = 50;
export const SIDE_THRESHOLD = 15;
export const STRONG_THRESHOLD = 40;
/** Overlapping 7-day windows count once per horizon when judging sample size. */
export const MIN_EFFECTIVE_SAMPLES = 8;

export const WEIGHTS = { trend: 35, momentum: 30, strength: 20, volume: 15 } as const;

const clamp = (value: number, lo = -1, hi = 1): number => Math.min(hi, Math.max(lo, value));

export function sma(values: number[], n: number, end: number): number | null {
  if (end + 1 < n) return null;
  let sum = 0;
  for (let i = end - n + 1; i <= end; i++) sum += values[i];
  return sum / n;
}

/** Wilder's RSI over closes[0..end]. */
export function rsi(closes: number[], n: number, end: number): number | null {
  if (end < n) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  for (let i = n + 1; i <= end; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
  }
  if (loss === 0) return gain === 0 ? 50 : 100;
  return 100 - 100 / (1 + gain / loss);
}

/** Wilder's average true range over candles[0..end]. */
export function atr(candles: Candle[], n: number, end: number): number | null {
  if (end < n) return null;
  const tr = (i: number) => {
    const c = candles[i];
    const prev = candles[i - 1].c;
    return Math.max(c.h - c.l, Math.abs(c.h - prev), Math.abs(c.l - prev));
  };
  let value = 0;
  for (let i = 1; i <= n; i++) value += tr(i);
  value /= n;
  for (let i = n + 1; i <= end; i++) value = (value * (n - 1) + tr(i)) / n;
  return value;
}

export function biasFromScore(score: number): Bias {
  if (score >= STRONG_THRESHOLD) return 'bullish';
  if (score >= SIDE_THRESHOLD) return 'lean-bullish';
  if (score <= -STRONG_THRESHOLD) return 'bearish';
  if (score <= -SIDE_THRESHOLD) return 'lean-bearish';
  return 'neutral';
}

export const BIAS_LABEL: Record<Bias, string> = {
  bullish: 'Bullish',
  'lean-bullish': 'Leaning bullish',
  neutral: 'Neutral',
  'lean-bearish': 'Leaning bearish',
  bearish: 'Bearish'
};

type Side = BiasSide;

export function sideOf(score: number): Side {
  if (score >= SIDE_THRESHOLD) return 'bullish';
  if (score <= -SIDE_THRESHOLD) return 'bearish';
  return 'neutral';
}

interface Scored {
  score: number;
  components: SignalComponent[];
  rsi: number;
  atr: number;
}

const pct = (value: number, digits = 1) => `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;

/** Scores the asset as of candles[end]. Returns null when history is too short. */
export function scoreAt(candles: Candle[], end: number): Scored | null {
  if (end < WARMUP - 1) return null;
  const closes = candles.map((c) => c.c);
  const close = closes[end];
  const sma20 = sma(closes, 20, end);
  const sma50 = sma(closes, 50, end);
  const rsi14 = rsi(closes, 14, end);
  const atr14 = atr(candles, 14, end);
  if (sma20 === null || sma50 === null || rsi14 === null || atr14 === null || close <= 0) return null;

  const components: SignalComponent[] = [];

  const above20 = close >= sma20;
  const stacked = sma20 >= sma50;
  components.push({
    key: 'trend',
    label: 'Trend',
    value: (above20 ? 0.5 : -0.5) + (stacked ? 0.5 : -0.5),
    weight: WEIGHTS.trend,
    detail: `Close ${above20 ? 'above' : 'below'} the 20-day average and the 20-day is ${stacked ? 'above' : 'below'} the 50-day.`
  });

  const roc14 = ((close - closes[end - 14]) / closes[end - 14]) * 100;
  const atrPct = (atr14 / close) * 100;
  // 14-day change relative to a typical 14-day swing (daily range × √14).
  const scale = atrPct * Math.sqrt(14);
  components.push({
    key: 'momentum',
    label: 'Momentum',
    value: clamp(roc14 / (scale || 1)),
    weight: WEIGHTS.momentum,
    detail: `${pct(roc14)} over 14 days against a typical swing of ±${scale.toFixed(1)}%.`
  });

  components.push({
    key: 'strength',
    label: 'Relative strength',
    value: clamp((rsi14 - 50) / 25),
    weight: WEIGHTS.strength,
    detail: `RSI(14) is ${rsi14.toFixed(0)}; 50 is balanced.`
  });

  const vols = candles.map((c) => c.v);
  if (end >= 36 && vols.slice(end - 36, end + 1).every((v) => v !== null && v > 0)) {
    const avg = (from: number, to: number) => {
      let s = 0;
      for (let i = from; i <= to; i++) s += vols[i] as number;
      return s / (to - from + 1);
    };
    const recent = avg(end - 6, end);
    const prior = avg(end - 36, end - 7);
    const ratio = recent / prior;
    const roc7 = closes[end] - closes[end - 7];
    components.push({
      key: 'volume',
      label: 'Volume',
      value: roc7 === 0 ? 0 : Math.sign(roc7) * clamp(ratio - 1, 0, 1),
      weight: WEIGHTS.volume,
      detail: `7-day volume is ${ratio.toFixed(2)}× the prior 30 days, with price ${roc7 >= 0 ? 'up' : 'down'} over the week.`
    });
  }

  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const score = Math.round((components.reduce((s, c) => s + c.value * c.weight, 0) / totalWeight) * 100);
  return { score, components, rsi: rsi14, atr: atr14 };
}

function levelsFrom(candles: Candle[], scored: Scored, bias: Bias): SignalLevels {
  const end = candles.length - 1;
  const window = candles.slice(-20);
  const price = candles[end].c;
  const support = Math.min(...window.map((c) => c.l));
  const resistance = Math.max(...window.map((c) => c.h));
  let invalidation: number | null = null;
  if (bias === 'bullish' || bias === 'lean-bullish') invalidation = Math.max(0, price - 2 * scored.atr);
  if (bias === 'bearish' || bias === 'lean-bearish') invalidation = price + 2 * scored.atr;
  return { price, support, resistance, invalidation, atr: scored.atr, atrPct: (scored.atr / price) * 100, windowDays: window.length };
}

/** Today's reading, or null when there is not enough history to score. */
export function readSignal(candles: Candle[]): SignalReading | null {
  if (candles.length < MIN_CANDLES) return null;
  const scored = scoreAt(candles, candles.length - 1);
  if (!scored) return null;
  const bias = biasFromScore(scored.score);
  const sign = Math.sign(scored.score);
  const agreeing = sign === 0 ? 0 : scored.components.filter((c) => Math.sign(c.value) === sign).length;
  return {
    score: scored.score,
    bias,
    label: BIAS_LABEL[bias],
    components: scored.components,
    agreement: { agreeing, total: scored.components.length },
    stretched: scored.rsi >= 75 ? 'overbought' : scored.rsi <= 25 ? 'oversold' : null,
    levels: levelsFrom(candles, scored, bias),
    asOf: candles[candles.length - 1].t
  };
}

function bucket(returns: number[], side: Side): BacktestBucket {
  const n = returns.length;
  if (n === 0) return { n: 0, effective: 0, hitRate: null, avgReturn: null };
  const wins = returns.filter((r) => (side === 'bearish' ? r < 0 : r > 0)).length;
  return {
    n,
    effective: Math.ceil(n / HORIZON_DAYS),
    hitRate: wins / n,
    avgReturn: (returns.reduce((s, r) => s + r, 0) / n) * 100
  };
}

/**
 * Walk-forward test of readSignal's rule. At each day i the score uses
 * candles[0..i]; the outcome is the close HORIZON_DAYS later. A bullish call
 * "hits" when price is higher after the horizon, a bearish call when lower.
 */
export function backtest(candles: Candle[], currentScore: number): Backtest | null {
  const last = candles.length - 1 - HORIZON_DAYS;
  if (last < WARMUP) return null;
  const bySide: Record<Side, number[]> = { bullish: [], bearish: [], neutral: [] };
  const all: number[] = [];
  for (let i = WARMUP - 1; i <= last; i++) {
    const scored = scoreAt(candles, i);
    if (!scored) continue;
    const forward = candles[i + HORIZON_DAYS].c / candles[i].c - 1;
    bySide[sideOf(scored.score)].push(forward);
    all.push(forward);
  }
  if (all.length === 0) return null;
  const buckets = {
    bullish: bucket(bySide.bullish, 'bullish'),
    bearish: bucket(bySide.bearish, 'bearish'),
    neutral: bucket(bySide.neutral, 'neutral')
  };
  const currentSide = sideOf(currentScore);
  return {
    horizonDays: HORIZON_DAYS,
    days: all.length,
    bullish: buckets.bullish,
    bearish: buckets.bearish,
    neutral: buckets.neutral,
    baseline: {
      upShare: all.filter((r) => r > 0).length / all.length,
      avgReturn: (all.reduce((s, r) => s + r, 0) / all.length) * 100
    },
    currentSide,
    reliable: buckets[currentSide].effective >= MIN_EFFECTIVE_SAMPLES
  };
}

/**
 * The same rule applied to each of the last `days` daily candles, and every
 * day the side flipped, with what price did over the following week. A day's
 * score only uses candles up to that day.
 */
export function biasTimeline(candles: Candle[], days = 90): BiasTimeline | null {
  if (candles.length < MIN_CANDLES) return null;
  const last = candles.length - 1;
  const first = Math.max(WARMUP - 1, last - days + 1);
  const points: TimelinePoint[] = [];
  const changes: BiasChange[] = [];
  let previous: Side | null = null;
  // Start one day early so a flip on the first shown day is still detected.
  for (let i = Math.max(WARMUP - 1, first - 1); i <= last; i++) {
    const scored = scoreAt(candles, i);
    if (!scored) continue;
    const side = sideOf(scored.score);
    if (i >= first) {
      points.push({ t: candles[i].t, score: scored.score, side, close: candles[i].c });
      if (previous !== null && side !== previous) {
        changes.push({
          t: candles[i].t,
          from: previous,
          to: side,
          close: candles[i].c,
          after: i + HORIZON_DAYS <= last ? (candles[i + HORIZON_DAYS].c / candles[i].c - 1) * 100 : null
        });
      }
    }
    previous = side;
  }
  return points.length ? { points, changes: changes.reverse() } : null;
}

/** One sentence that states what the backtest does and does not show. */
export function describeBacktest(bt: Backtest, symbol: string): string {
  const side = bt.currentSide;
  const b = bt[side];
  if (side === 'neutral' || b.n === 0 || b.hitRate === null || b.avgReturn === null) {
    return `Over the last ${bt.days} days of ${symbol} history, price was higher ${HORIZON_DAYS} days later ${Math.round(bt.baseline.upShare * 100)}% of the time (average ${pct(bt.baseline.avgReturn)}). A neutral reading makes no directional claim.`;
  }
  const word = side === 'bullish' ? 'bullish' : 'bearish';
  const dir = side === 'bullish' ? 'higher' : 'lower';
  const base = side === 'bullish' ? bt.baseline.upShare : 1 - bt.baseline.upShare;
  const edge = Math.round((b.hitRate - base) * 100);
  const edgeText =
    Math.abs(edge) < 3
      ? 'No meaningful edge over that.'
      : edge > 0
        ? `That is ${edge} points better than that.`
        : `That is ${Math.abs(edge)} points worse than that.`;
  return (
    `On ${symbol}'s own history, days the rule read ${word} (${b.n} days, about ${b.effective} independent ${HORIZON_DAYS}-day windows) ` +
    `ended ${dir} ${HORIZON_DAYS} days later ${Math.round(b.hitRate * 100)}% of the time, average ${pct(b.avgReturn)}. ` +
    `Calling every single day ${word} would have been right ${Math.round(base * 100)}% of the time. ${edgeText}` +
    (bt.reliable ? '' : ' That is too few windows to lean on.')
  );
}
