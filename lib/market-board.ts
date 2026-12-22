/**
 * The market board: the bias rule run on a fixed list of large coins.
 * Pure functions over daily candles; fetching lives in services/board.ts.
 */
import { biasTimeline, readSignal, sideOf } from '@/lib/signal';
import type { Bias, BiasSide, Candle } from '@/types';

export interface BoardCoin {
  symbol: string;
  name: string;
  /** Coinbase Exchange product id. */
  product: string;
}

/** BTC and ETH are the benchmarks; keep them first. */
export const BOARD_COINS: BoardCoin[] = [
  ['BTC', 'Bitcoin'],
  ['ETH', 'Ethereum'],
  ['SOL', 'Solana'],
  ['XRP', 'XRP'],
  ['DOGE', 'Dogecoin'],
  ['ADA', 'Cardano'],
  ['AVAX', 'Avalanche'],
  ['LINK', 'Chainlink'],
  ['LTC', 'Litecoin'],
  ['DOT', 'Polkadot'],
  ['ATOM', 'Cosmos'],
  ['UNI', 'Uniswap']
].map(([symbol, name]) => ({ symbol, name, product: `${symbol}-USD` }));

export const BENCHMARKS = ['BTC', 'ETH'];

/** A daily close older than this cannot describe today. */
const MAX_CANDLE_AGE = 3 * 86_400;

export interface BoardRow {
  symbol: string;
  name: string;
  price: number;
  change7d: number;
  change30d: number;
  score: number;
  bias: Bias;
  label: string;
  side: BiasSide;
  /** Set when the side flipped within the last 7 daily candles. */
  flipped: { from: BiasSide; t: number } | null;
  /** Last 30 daily closes, oldest first. */
  closes: number[];
}

/** One coin's row, or null when its history is too short or too old. */
export function boardRow(coin: BoardCoin, candles: Candle[], nowSeconds = Math.floor(Date.now() / 1000)): BoardRow | null {
  const last = candles[candles.length - 1];
  if (!last || nowSeconds - last.t > MAX_CANDLE_AGE) return null;
  const reading = readSignal(candles);
  const timeline = biasTimeline(candles, 8);
  if (!reading || !timeline) return null;
  const change = (days: number) => (last.c / candles[candles.length - 1 - days].c - 1) * 100;
  const recent = timeline.changes[0];
  const side = sideOf(reading.score);
  return {
    symbol: coin.symbol,
    name: coin.name,
    price: last.c,
    change7d: change(7),
    change30d: change(30),
    score: reading.score,
    bias: reading.bias,
    label: reading.label,
    side,
    flipped: recent ? { from: recent.from, t: recent.t } : null,
    closes: candles.slice(-30).map((c) => c.c)
  };
}

export function breadth(rows: BoardRow[]): Record<BiasSide, number> {
  const out: Record<BiasSide, number> = { bullish: 0, neutral: 0, bearish: 0 };
  for (const row of rows) out[row.side] += 1;
  return out;
}

/** Strongest bullish score first. */
export function rankByScore(rows: BoardRow[]): BoardRow[] {
  return [...rows].sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol));
}
