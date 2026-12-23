import 'server-only';

import { GROUP_MIN_COINS, GROUP_MIN_DAYS, GROUP_SIZE, NOT_IN_GROUP, closedOnly, dailyReturns, dailyVolatility, rankGroup } from '@/lib/resilience';
import { LINK_DAYS } from '@/lib/market-link';
import { getCoinbaseDayChanges, getCoinbaseDollarVolumes, getDailyCandles } from '@/services/price-history';
import { sharedCache } from '@/services/shared-cache';
import type { GroupCoin, ResilienceBoard } from '@/types';

/** A few spares, because new listings and pegged tokens drop out. */
const CANDIDATES = GROUP_SIZE + 10;
/** Coinbase allows 10 public requests a second. */
const BATCH = 5;
const BATCH_MS = 550;
/** A 30-day figure barely moves in an hour; past MAX_AGE_SECONDS it is rebuilt. */
const SHARED_SECONDS = 3600;
const MAX_AGE_SECONDS = 12 * 3600;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function build(): Promise<ResilienceBoard> {
  const candidates = (await getCoinbaseDollarVolumes()).filter((c) => !NOT_IN_GROUP.has(c.symbol)).slice(0, CANDIDATES);
  const coins: Array<GroupCoin & { dollarVolume: number }> = [];

  const read = async (coin: { symbol: string; dollarVolume: number }) => {
    try {
      const candles = closedOnly(await getDailyCandles({ provider: 'coinbase', product: `${coin.symbol}-USD` }));
      const volatility = candles.length >= GROUP_MIN_DAYS ? dailyVolatility(candles) : null;
      if (volatility !== null) coins.push({ ...coin, volatility, change24h: null, returns: dailyReturns(candles, LINK_DAYS) });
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
const shared = sharedCache('resilience-group-v3', SHARED_SECONDS, MAX_AGE_SECONDS, build);

/** A plain array, because a Map does not survive the shared cache. */
const dayChanges = sharedCache('coinbase-day-changes-v2', 120, 300, async () => [...(await getCoinbaseDayChanges())]);

/** The most traded coins, calmest first, or null when the group cannot be built. */
export async function getResilienceBoard(): Promise<ResilienceBoard | null> {
  try {
    const board = await shared();
    // Today's moves are read separately: they age far faster than the group does.
    const changes = new Map(await dayChanges().catch(() => []));
    return { ...board, coins: board.coins.map((c) => ({ ...c, change24h: changes.get(c.symbol) ?? null })) };
  } catch (err) {
    console.warn('[resilience] unavailable', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
