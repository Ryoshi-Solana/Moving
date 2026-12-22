/**
 * How much of a coin's move is the market's, and how much its own.
 *
 * "The market" is the median daily return of the most traded coins, the asset
 * itself left out. A coin's usual response to it (beta) and how much of its
 * swings that explains (r²) come from the last 90 closed days. Pure functions;
 * scripts/study-link.ts runs the same ones over history.
 */
import type { GroupCoin, MarketLink } from '@/types';

export const LINK_DAYS = 90;
/** Fewer shared days than this say too little. */
export const LINK_MIN_DAYS = 60;
/** Below this share of explained swings, splitting a move would be false precision. */
export const LINK_MIN_R2 = 0.25;
/** Fewest coins for a median to stand for the market. */
export const MARKET_MIN_COINS = 15;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median across coins for each day; days with too few coins are dropped. */
export function marketReturns(series: Array<Array<[number, number]>>): Map<number, number> {
  const byDay = new Map<number, number[]>();
  for (const coin of series) {
    for (const [t, r] of coin) {
      const list = byDay.get(t);
      if (list) list.push(r);
      else byDay.set(t, [r]);
    }
  }
  const out = new Map<number, number>();
  for (const [t, list] of byDay) if (list.length >= MARKET_MIN_COINS) out.set(t, median(list) as number);
  return out;
}

/** Least-squares fit of the coin's daily returns on the market's. */
export function linkTo(coin: Array<[number, number]>, market: Map<number, number>): MarketLink | null {
  const pairs = coin.flatMap(([t, r]) => (market.has(t) ? [[market.get(t) as number, r]] : []));
  if (pairs.length < LINK_MIN_DAYS) return null;
  const mean = (i: number) => pairs.reduce((s, p) => s + p[i], 0) / pairs.length;
  const mx = mean(0);
  const my = mean(1);
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const [x, y] of pairs) {
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
    xy += (x - mx) * (y - my);
  }
  if (xx === 0 || yy === 0) return null;
  return { beta: xy / xx, r2: (xy * xy) / (xx * yy), days: pairs.length };
}

export interface MoveSplit {
  /** Percentage points of the move that go with the market. */
  market: number;
  /** What is left: the coin's own. */
  own: number;
}

export function splitMove(changePct: number, marketPct: number, link: MarketLink): MoveSplit {
  const market = link.beta * marketPct;
  return { market, own: changePct - market };
}

export type MoveSource = 'small' | 'market' | 'own' | 'against' | 'both';

/** The headline for a split. Parts that nearly cancel are called out as such. */
export function describeSplit(changePct: number, split: MoveSplit): MoveSource {
  const market = Math.abs(split.market);
  const own = Math.abs(split.own);
  if (Math.max(market, own) < 1) return 'small';
  if (Math.sign(split.market) !== Math.sign(split.own) && Math.min(market, own) >= 1) return 'against';
  if (market >= 2 * own) return 'market';
  if (own >= 2 * market) return 'own';
  return Math.abs(changePct) < 1 ? 'small' : 'both';
}

export interface OwnMover {
  symbol: string;
  change: number;
  /** Percentage points beyond its usual share of the market's move. */
  own: number;
  /** That, in sizes of its normal day. */
  times: number;
}

/** Smallest own part, in points and in normal days, worth listing. */
const OWN_MIN = 2;
const OWN_MIN_TIMES = 0.8;

/**
 * Coins whose day the market does not explain, furthest out first, measured
 * against how much each of them normally swings.
 */
export function ownMovers(coins: GroupCoin[], limit = 6): OwnMover[] {
  const moved = coins.filter((c) => c.change24h !== null);
  return moved
    .flatMap((c) => {
      const others = moved.filter((o) => o !== c);
      if (others.length < MARKET_MIN_COINS || c.volatility <= 0) return [];
      const market = median(others.map((o) => o.change24h as number)) as number;
      const link = linkTo(c.returns, marketReturns(others.map((o) => o.returns)));
      if (!link) return [];
      const own = splitMove(c.change24h as number, market, link).own;
      const times = Math.abs(own) / (c.volatility * 100);
      return Math.abs(own) >= OWN_MIN && times >= OWN_MIN_TIMES ? [{ symbol: c.symbol, change: c.change24h as number, own, times }] : [];
    })
    .sort((a, b) => b.times - a.times)
    .slice(0, limit);
}
