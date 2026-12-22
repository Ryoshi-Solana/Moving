import 'server-only';

import { unstable_cache } from 'next/cache';

import { cached } from '@/lib/cache';
import { GROUP_MIN_COINS, GROUP_MIN_DAYS, GROUP_SIZE, NOT_IN_GROUP, closedOnly, dailyVolatility, rankGroup } from '@/lib/resilience';
import { getCoinbaseDollarVolumes, getDailyCandles } from '@/services/price-history';
import type { ResilienceBoard } from '@/types';

/** A few spares, because new listings and pegged tokens drop out. */
const CANDIDATES = GROUP_SIZE + 10;
/** Coinbase allows 10 public requests a second. */
const BATCH = 5;
const BATCH_MS = 550;
/** A 30-day figure barely moves in an hour; past MAX_AGE_MS it is rebuilt. */
const SHARED_SECONDS = 3600;
const MAX_AGE_MS = 12 * 3600 * 1000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function build(): Promise<ResilienceBoard> {
  const candidates = (await getCoinbaseDollarVolumes()).filter((c) => !NOT_IN_GROUP.has(c.symbol)).slice(0, CANDIDATES);
  const coins: Array<{ symbol: string; volatility: number; dollarVolume: number }> = [];

  const read = async (coin: { symbol: string; dollarVolume: number }) => {
    try {
      const candles = closedOnly(await getDailyCandles({ provider: 'coinbase', product: `${coin.symbol}-USD` }));
      const volatility = candles.length >= GROUP_MIN_DAYS ? dailyVolatility(candles) : null;
      if (volatility !== null) coins.push({ ...coin, volatility });
    } catch (err) {
      console.warn('[resilience] upstream unavailable', { coin: coin.symbol, detail: err instanceof Error ? err.message : String(err) });
    }
  };

  for (let i = 0; i < candidates.length; i += BATCH) {
    const batch = candidates.slice(i, i + BATCH);
    const isLast = i + BATCH >= candidates.length;
    await Promise.all([...batch.map(read), isLast ? undefined : wait(BATCH_MS)]);
  }

  const group = rankGroup(coins);
  // Thrown, not returned, so a half-built group is never cached.
  if (group.length < GROUP_MIN_COINS) throw new Error(`Only ${group.length} coins had usable history`);
  return { coins: group, fetchedAt: new Date().toISOString() };
}

/** Shared between server instances, so most cold starts make no upstream call. */
const shared = unstable_cache(build, ['resilience-group-v1'], { revalidate: SHARED_SECONDS });

/** The most traded coins, calmest first, or null when the group cannot be built. */
export async function getResilienceBoard(): Promise<ResilienceBoard | null> {
  try {
    return await cached('resilience:group', 900, async () => {
      const board = await shared();
      // An expired copy is served once more while it refreshes; after a quiet spell that can be days old.
      return Date.now() - Date.parse(board.fetchedAt) > MAX_AGE_MS ? build() : board;
    });
  } catch (err) {
    console.warn('[resilience] unavailable', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
