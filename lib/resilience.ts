/**
 * Resilience: how calm a coin has been, against the most traded coins.
 *
 * One input, the standard deviation of the last 30 daily log returns, ranked
 * calmest first. Pure functions; the reference group is built in
 * services/resilience-board.ts and the published record in lib/resilience-study.ts,
 * which runs these same functions over history.
 */
import type { Candle, HistorySource, ResilienceBand, ResilienceBoard, ResiliencePlace } from '@/types';

const DAY = 86_400;

/** Daily returns the reading looks back over. */
export const VOL_DAYS = 30;
/** Fewest returns that still count as a full window (venues miss the odd day). */
export const VOL_MIN_RETURNS = 25;
/** Coins in the reference group: the most traded on Coinbase. */
export const GROUP_SIZE = 30;
/** A coin needs this much history to join the group. */
export const GROUP_MIN_DAYS = 90;
/** Below this many coins a rank says little, so none is shown. */
export const GROUP_MIN_COINS = 20;
/** Daily swings this small mean a pegged token, not a calm coin. */
export const PEG_VOLATILITY = 0.005;
/** The calmest and wildest shares the record is measured on. */
const FIFTH = 0.2;

/** Pegged and wrapped tokens never belong in the group. */
export const NOT_IN_GROUP = new Set([
  'USDT', 'USDC', 'DAI', 'PAX', 'BUSD', 'GUSD', 'TUSD', 'UST', 'USDP', 'PYUSD', 'EURC', 'EUROC', 'GYEN', 'USDS', 'RLUSD', 'USD1', 'FDUSD', 'USDE',
  'WBTC', 'CBBTC', 'CBETH', 'WLUNA', 'WCFG', 'LSETH', 'MSOL', 'PAXG', 'XAUT'
]);

/** Candles whose day has ended. A forming candle would understate today's swing. */
export function closedOnly(candles: Candle[], nowSeconds = Math.floor(Date.now() / 1000)): Candle[] {
  const last = candles[candles.length - 1];
  return last && last.t + DAY > nowSeconds ? candles.slice(0, -1) : candles;
}

/**
 * Standard deviation of daily log returns over the 30 days ending at
 * candles[end], as a fraction (0.03 = a normal day is about 3%). Returns across
 * a missing day are left out. Null when too few remain.
 */
export function dailyVolatility(candles: Candle[], end = candles.length - 1): number | null {
  if (end < 1) return null;
  const from = candles[end].t - (VOL_DAYS - 1) * DAY;
  const returns: number[] = [];
  for (let i = end; i > 0 && candles[i].t >= from; i--) {
    if (candles[i].t - candles[i - 1].t === DAY) returns.push(Math.log(candles[i].c / candles[i - 1].c));
  }
  if (returns.length < VOL_MIN_RETURNS) return null;
  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  return Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1));
}

/** Calmest first. Pegged tokens are dropped, then the most traded are kept. */
export function rankGroup<T extends { symbol: string; volatility: number; dollarVolume: number }>(coins: T[]): Array<Omit<T, 'dollarVolume'>> {
  return coins
    .filter((c) => c.volatility >= PEG_VOLATILITY)
    .sort((a, b) => b.dollarVolume - a.dollarVolume)
    .slice(0, GROUP_SIZE)
    .sort((a, b) => a.volatility - b.volatility || a.symbol.localeCompare(b.symbol))
    .map(({ dollarVolume: _, ...coin }) => coin);
}

/** Which fifth a 1-based calmness rank falls in. */
export function bandFor(rank: number, total: number): ResilienceBand {
  if (rank <= Math.floor(total * FIFTH)) return 'calm';
  if (rank > total - Math.floor(total * FIFTH)) return 'wild';
  return 'middle';
}

/**
 * The name to look for in the group, or null when the asset cannot be in it. A
 * DEX token may share a ticker with one of the coins without being that coin.
 */
export function groupSymbol(source: HistorySource | null | undefined): string | null {
  return source?.provider === 'coinbase' ? source.product.replace(/-USD$/, '') : null;
}

/**
 * Where a coin stands in the group. A coin outside it is placed by its own
 * volatility and marked, because the record was measured on the group.
 */
export function placeInGroup(symbol: string | null, volatility: number, board: ResilienceBoard): ResiliencePlace {
  const others = board.coins.filter((c) => c.symbol !== symbol);
  const inGroup = others.length !== board.coins.length;
  const calmer = others.filter((c) => c.volatility < volatility).length;
  const rank = calmer + 1;
  const total = others.length + 1;
  return { rank, total, wilder: total - rank, others: others.length, band: bandFor(rank, total), inGroup };
}

export const BAND_LABEL: Record<ResilienceBand, string> = { calm: 'Calm', middle: 'Middle of the pack', wild: 'Wild' };

/** How large a move is next to a normal day for this coin. Null when either is unknown. */
export function timesNormal(changePct: number | null, volatility: number | null): number | null {
  if (changePct === null || volatility === null || volatility <= 0) return null;
  return Math.abs(changePct) / (volatility * 100);
}

/** Plain words for timesNormal. One standard deviation covers roughly two days in three. */
export function describeSize(times: number): string {
  if (times < 1) return 'inside a normal day';
  if (times < 2) return 'larger than a normal day';
  return 'far outside a normal day';
}

/** Closed daily log returns over the last `days`, as [day start, return]. Gaps are left out. */
export function dailyReturns(candles: Candle[], days: number): Array<[number, number]> {
  const last = candles[candles.length - 1];
  if (!last) return [];
  const from = last.t - (days - 1) * DAY;
  const out: Array<[number, number]> = [];
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].t >= from && candles[i].t - candles[i - 1].t === DAY) {
      out.push([candles[i].t, Math.round(Math.log(candles[i].c / candles[i - 1].c) * 1e5) / 1e5]);
    }
  }
  return out;
}
