import 'server-only';

import { unstable_cache } from 'next/cache';

import { BOARD_COINS, boardRow, type BoardRow } from '@/lib/market-board';
import { getDailyCandles } from '@/services/price-history';

export interface Board {
  rows: BoardRow[];
  /** Coins with no usable history right now. */
  missing: string[];
  fetchedAt: string;
}

/** Coinbase allows 10 public requests a second; stay well under it. */
const BATCH = 4;

/** Candles are cached for 15 minutes, so most visits cost no upstream calls. */
export const getBoard = unstable_cache(build, ['market-board-v1'], { revalidate: 300 });

async function build(): Promise<Board> {
  const rows: BoardRow[] = [];
  const missing: string[] = [];
  for (let i = 0; i < BOARD_COINS.length; i += BATCH) {
    await Promise.all(
      BOARD_COINS.slice(i, i + BATCH).map(async (coin) => {
        try {
          const row = boardRow(coin, await getDailyCandles({ provider: 'coinbase', product: coin.product }));
          if (row) rows.push(row);
          else missing.push(coin.symbol);
        } catch (err) {
          console.warn('[board] upstream unavailable', { coin: coin.symbol, detail: err instanceof Error ? err.message : String(err) });
          missing.push(coin.symbol);
        }
      })
    );
  }
  return { rows, missing: missing.sort(), fetchedAt: new Date().toISOString() };
}
