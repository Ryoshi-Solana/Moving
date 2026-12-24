/**
 * Odds: how often coins like this one traded 10% lower, or 10% higher, at some
 * point in the next seven days.
 *
 * "Like this one" means the same size of normal day and the same kind of week
 * just gone. Pure functions; scripts/study-odds.ts runs them over history and
 * writes the table in lib/odds-study.ts.
 */
import type { Candle, OddsReading, OddsWeek } from '@/types';

const DAY = 86_400;

export const ODDS_DAYS = 7;
export const ODDS_MOVE = 0.1;
/** A normal day, smallest first; each number opens a new group. */
export const VOL_STEPS = [0.03, 0.04, 0.05, 0.065, 0.085] as const;
/** Swings this small mean a pegged token. */
const PEGGED = 0.005;
/** Average dollars a day over the last 30. Thin pairs print prices nobody could trade at. */
export const MIN_DOLLARS = 1_000_000;
/** The week just gone, as a fraction. */
export const SURGE = 0.3;
export const SLIDE = -0.2;

export interface OddsCase {
  step: number;
  week: OddsWeek;
  weekPct: number;
}

export interface OddsCell {
  drop: number;
  rise: number;
  cases: number;
}

/** One row per volatility step. Null where history had too few cases. */
export type OddsTable = Record<OddsWeek, ReadonlyArray<OddsCell | null>>;

export const stepOf = (volatility: number) => VOL_STEPS.filter((s) => volatility >= s).length;

export const weekOf = (change: number): OddsWeek => (change >= SURGE ? 'surge' : change <= SLIDE ? 'slide' : 'usual');

/** Which group the coin was in at candles[end]. `volatility` is dailyVolatility() on that day. Null without it, for a thin pair, or without a close exactly a week back. */
export function oddsCase(candles: Candle[], volatility: number | null, end = candles.length - 1): OddsCase | null {
  if (volatility === null || volatility < PEGGED) return null;
  let dollars = 0;
  let days = 0;
  for (let i = end; i >= 0 && candles[i].t > candles[end].t - 30 * DAY; i--, days++) dollars += candles[i].v ?? 0;
  if (dollars / days < MIN_DOLLARS) return null;
  let back = end;
  while (back >= 0 && candles[back].t > candles[end].t - ODDS_DAYS * DAY) back--;
  if (back < 0 || candles[back].t !== candles[end].t - ODDS_DAYS * DAY || !(candles[back].c > 0)) return null;
  const change = candles[end].c / candles[back].c - 1;
  return { step: stepOf(volatility), week: weekOf(change), weekPct: change * 100 };
}

/** The coin's odds from the published table. `candles` must hold closed days only. */
export function readOdds(candles: Candle[], volatility: number | null, table: OddsTable): OddsReading | null {
  const now = oddsCase(candles, volatility);
  if (!now) return null;
  const cell = table[now.week][now.step];
  if (!cell) return null;
  const usual = now.week === 'usual' ? null : table.usual[now.step];
  return { week: now.week, weekPct: now.weekPct, drop: cell.drop, rise: cell.rise, cases: cell.cases, usual: usual ? { drop: usual.drop, rise: usual.rise } : null };
}

/** Points between the two sides before the page says one was likelier. */
export const LEAN_POINTS = 8;

/** The side that was clearly ahead, if either was. */
export const leanOf = ({ drop, rise }: Pick<OddsReading, 'drop' | 'rise'>): 'drop' | 'rise' | null => (drop - rise >= LEAN_POINTS ? 'drop' : rise - drop >= LEAN_POINTS ? 'rise' : null);

/** The odds in a few words. */
export function describeOdds({ drop, rise, week }: Pick<OddsReading, 'drop' | 'rise' | 'week'>): string {
  const lean = leanOf({ drop, rise });
  if (lean === 'drop') return 'A 10% drop was likelier';
  if (lean === 'rise') return week === 'slide' ? 'A 10% bounce was likelier' : 'A 10% rise was likelier';
  if (Math.max(drop, rise) < 35) return 'Usually a quiet week';
  return Math.min(drop, rise) >= 50 ? 'Wild, both ways' : 'Open, both ways';
}
