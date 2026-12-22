/**
 * Finds when a move actually happened.
 *
 * A 24-hour change says how far, not when. This looks through 5-minute closes
 * for the stretch that carries most of the move and asks whether it stands out,
 * in any of three ways: the same returns in random order rarely produce one
 * as strong (a run), or the rest of the day's returns, redrawn at random,
 * rarely do (a jump), or it is a less extreme jump that came with a surge in
 * volume. If none holds, the day was a drift with no single moment.
 * Pure functions; scripts/study-burst.ts runs the same ones over history.
 */
import type { Candle } from '@/types';

export const STEP = 300;
/** Bars in a day. */
export const DAY_BARS = 288;
/** Fewest bars with trades for the series to mean anything. */
export const MIN_BARS = 60;
/** Each extra bar has to earn this share of a typical bar, so quiet edges are trimmed. */
const BAR_COST = 0.4;
const SHUFFLES = 300;
/** More draws where the bar is lower, so the answer does not hang on one of them. */
const DRAWS = 800;
/** At most this share of random days may do as well: for a run, and for a jump. */
export const RUN_P = 0.02;
export const JUMP_P = 0.005;
/** A jump may be this ordinary when volume per bar was at least this many times the rest of the day. */
export const SURGE_P = 0.05;
export const SURGE_VOLUME = 3;

export interface Series {
  /** Start of the first bar, unix seconds. */
  t0: number;
  /** One close per 5 minutes; a bar without trades repeats the last close. */
  close: number[];
  volume: number[];
}

/** The last 24 hours on an even 5-minute grid, plus one bar to measure from. */
export function toSeries(candles: Candle[], bars = DAY_BARS): Series | null {
  const last = candles[candles.length - 1];
  if (!last || candles.length < MIN_BARS) return null;
  const slot = (t: number) => Math.floor(t / STEP) * STEP;
  const end = slot(last.t);
  const t0 = end - bars * STEP;
  const byTime = new Map(candles.map((c) => [slot(c.t), c]));
  const before = candles.filter((c) => c.t <= t0);
  // A pool younger than a day starts at its first trade.
  let price = before.length > 0 ? before[before.length - 1].c : candles[0].o;
  const close: number[] = [];
  const volume: number[] = [];
  for (let t = t0; t <= end; t += STEP) {
    const bar = byTime.get(t);
    if (bar) price = bar.c;
    close.push(price);
    volume.push(bar?.v ?? 0);
  }
  return { t0, close, volume };
}

export function logReturns(close: number[]): number[] {
  return close.map((c, i) => (i === 0 ? 0 : Math.log(c / close[i - 1])));
}

/** Sum of a slice. */
export function sumOf(xs: number[], from = 0, to = xs.length): number {
  let s = 0;
  for (let i = from; i < to; i++) s += xs[i];
  return s;
}

/** A log return as a percentage. */
export function toPct(log: number): number {
  return (Math.exp(log) - 1) * 100;
}

interface Stretch {
  /** Index of the first bar in the stretch. */
  from: number;
  /** Index after the last bar. */
  to: number;
  score: number;
}

/** The stretch with the largest move after paying for its length. */
export function strongest(returns: number[], direction: 1 | -1, cost: number): Stretch {
  let best: Stretch = { from: 0, to: 0, score: 0 };
  let start = 0;
  let run = 0;
  for (let i = 0; i < returns.length; i++) {
    run += direction * returns[i] - cost;
    if (run <= 0) {
      run = 0;
      start = i + 1;
    } else if (run > best.score) best = { from: start, to: i + 1, score: run };
  }
  return best;
}

/** Small seeded generator, so the same data always gives the same answer. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Burst {
  from: number;
  to: number;
  direction: 1 | -1;
  /** Log return over the stretch. */
  move: number;
  /** It stands out from the day's own noise, so its start means something. */
  isDistinct: boolean;
}

/**
 * The stretch behind the day's move, or null for a flat series. Looks in
 * the day's own direction, unless the day ended near where it began, when the
 * larger swing either way is the story.
 */
export function findBurst(returns: number[], volume: number[] = []): Burst | null {
  const n = returns.length;
  const typical = Math.sqrt(returns.reduce((s, r) => s + r * r, 0) / Math.max(1, n));
  if (!(typical > 0)) return null;
  const cost = BAR_COST * typical;
  const net = sumOf(returns);
  const up = strongest(returns, 1, cost);
  const down = strongest(returns, -1, cost);
  const larger = Math.max(sumOf(returns, up.from, up.to), -sumOf(returns, down.from, down.to));
  const daySide = net >= 0 ? 1 : -1;
  const swingSide = up.score >= down.score ? 1 : -1;
  const direction = Math.abs(net) >= 0.3 * larger ? daySide : swingSide;
  const found = direction === 1 ? up : down;
  if (found.score <= 0) return null;

  const next = random(Math.round(Math.abs(net) * 1e7) + n);
  const surge = volume.length === n ? (volumeMultiple(volume, found.from, found.to) ?? 0) : 0;
  const isDistinct = isRun(returns, direction, cost, found.score, next) || jumpChance(returns, direction, cost, found, next) <= (surge >= SURGE_VOLUME ? SURGE_P : JUMP_P);
  return { from: found.from, to: found.to, direction, move: sumOf(returns, found.from, found.to), isDistinct };
}

/** The same returns in random order rarely line up this well. */
function isRun(returns: number[], direction: 1 | -1, cost: number, score: number, next: () => number): boolean {
  const shuffled = [...returns];
  let asStrong = 0;
  for (let k = 0; k < SHUFFLES; k++) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const keep = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = keep;
    }
    if (strongest(shuffled, direction, cost).score >= score) asStrong += 1;
  }
  return (asStrong + 1) / (SHUFFLES + 1) <= RUN_P;
}

/** How often the rest of the day's returns, redrawn at random, produce as much. */
function jumpChance(returns: number[], direction: 1 | -1, cost: number, found: Stretch, next: () => number): number {
  const rest = [...returns.slice(0, found.from), ...returns.slice(found.to)];
  if (rest.length < MIN_BARS) return 1;
  const drawn = new Array<number>(returns.length);
  let asStrong = 0;
  for (let k = 0; k < DRAWS; k++) {
    for (let i = 0; i < drawn.length; i++) drawn[i] = rest[Math.floor(next() * rest.length)];
    if (strongest(drawn, direction, cost).score >= found.score) asStrong += 1;
  }
  return (asStrong + 1) / (DRAWS + 1);
}

/** Average volume per bar inside the stretch against the rest of the day. */
export function volumeMultiple(volume: number[], from: number, to: number): number | null {
  const rest = volume.length - (to - from);
  if (rest < 24 || to <= from) return null;
  const inside = sumOf(volume, from, to);
  const outside = (sumOf(volume) - inside) / rest;
  return outside > 0 ? inside / (to - from) / outside : null;
}
