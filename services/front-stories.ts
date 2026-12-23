import 'server-only';

import { cached } from '@/lib/cache';
import { isExcludedAsset } from '@/lib/market-feeds';
import { NOT_IN_GROUP } from '@/lib/resilience';
import { arrange, pickMovers, STORY_COUNT, thin, type StoryCandidate } from '@/lib/stories';
import { fetchTopByMarketCap } from '@/services/coinmarketcap';
import { getCoinbaseMovers } from '@/services/price-history';
import { getResilienceBoard } from '@/services/resilience-board';
import { sharedCache } from '@/services/shared-cache';
import { getWhy } from '@/services/why-report';
import type { StoriesResponse, Story } from '@/types';

const SECONDS = 120;
/** One coin may fail and the page still has a full set. */
const SPARE = 1;
/** Coinbase allows 10 public requests a second. */
const BATCH = 3;
/**
 * A ticker on Coinbase and on CoinMarketCap can be two coins. Their prices
 * then differ by far more than a coin moves while the list is cached.
 */
const SAME_COIN = 1.6;

interface Listed {
  symbol: string;
  name: string;
  id: number;
  price: number | null;
}

/** Names change rarely, so this costs the provider at most one call an hour. */
const listed = sharedCache('story-names-v1', 3600, 7200, async (): Promise<Listed[]> => {
  const seen = new Set<string>();
  return (await fetchTopByMarketCap(100)).flatMap((q) => {
    const symbol = q.symbol.toUpperCase();
    if (seen.has(symbol)) return [];
    seen.add(symbol);
    return [{ symbol, name: q.name, id: q.id, price: q.quote?.USD?.price ?? null }];
  });
});

/**
 * Today's largest moves among well-known coins, each with its explanation.
 * Null when prices cannot be read. The route's CDN copy answers most visits.
 */
export async function getStories(): Promise<StoriesResponse | null> {
  try {
    return await cached('front-stories', SECONDS, build);
  } catch (err) {
    console.warn('[stories] unavailable', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

async function build(): Promise<StoriesResponse> {
  const [movers, names] = await Promise.all([getCoinbaseMovers(), listed().catch(() => null)]);
  const known = names ? new Map(names.map((n) => [n.symbol, n])) : null;
  // Without the coin list, the most traded coins stand in, under their tickers.
  const group = known ? null : new Set((await getResilienceBoard())?.coins.map((c) => c.symbol) ?? []);
  const pool: StoryCandidate[] = movers.filter((c) => !isExcludedAsset(c.symbol) && !NOT_IN_GROUP.has(c.symbol) && (known ? known.has(c.symbol) : group?.has(c.symbol)));

  const read = async (symbol: string): Promise<Story | null> => {
    const coin = known?.get(symbol);
    const name = coin?.name ?? (symbol === 'BTC' ? 'Bitcoin' : symbol);
    const why = await getWhy({ source: { provider: 'coinbase', product: `${symbol}-USD` }, symbol, name, token: null });
    if (why.status !== 'ok') return null;
    if (coin?.price) {
      const ratio = why.lastPrice / coin.price;
      if (ratio > SAME_COIN || ratio < 1 / SAME_COIN) return null;
    }
    const move = why.move?.isDistinct ? { start: why.move.start, end: why.move.end, pct: why.move.pct, marketPct: why.move.marketPct } : null;
    return { symbol, name, id: coin?.id ?? null, price: why.lastPrice, dayPct: why.dayPct, headline: why.headline, line: thin(why.line), move };
  };

  // Bitcoin first and alone: it loads the market series the others share.
  const stories: Array<Story | null> = [await read('BTC')];
  const symbols = pickMovers(pool, STORY_COUNT - 1 + SPARE);
  for (let i = 0; i < symbols.length; i += BATCH) stories.push(...(await Promise.all(symbols.slice(i, i + BATCH).map(read))));

  const arranged = arrange(stories.filter((s): s is Story => s !== null));
  if (arranged.length === 0) throw new Error('No coin could be explained');
  return { stories: arranged, from: pool.length, asOf: Math.floor(Date.now() / 1000) };
}
