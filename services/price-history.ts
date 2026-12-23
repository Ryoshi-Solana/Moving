import 'server-only';

import { cached } from '@/lib/cache';
import {
  COINBASE_PLAN,
  GECKO_PLAN,
  parseCoinbaseCandles,
  parseGeckoCandles,
  venueLabel,
  venueUrl,
  verifyHistory
} from '@/lib/history';
import type { Candle, HistoryRange, HistoryResponse, HistorySource } from '@/types';

/**
 * Keyless historical candles for the investigation chart.
 *
 *   Coinbase Exchange  — public market-data endpoint, CMC-listed assets
 *   GeckoTerminal      — public pool OHLCV, DexScreener-resolved assets
 *
 * Both are free, need no credentials, and are only ever reached from the
 * server. Results are cached so repeated views of the same asset cost one
 * upstream request per range per cache window. Every failure degrades to
 * status "unavailable" — history never blocks the core analysis.
 */

const TIMEOUT_MS = 6_000;
const USER_AGENT = 'MOVING/1.0 (+https://www.whymoving.fun)';
const TTL: Record<HistoryRange, number> = { '1D': 120, '7D': 300, '30D': 900 };

export async function getHistory(source: HistorySource, range: HistoryRange, refPrice: number | null): Promise<HistoryResponse> {
  const plan = source.provider === 'coinbase' ? COINBASE_PLAN[range] : GECKO_PLAN[range];
  const base = {
    range,
    venue: venueLabel(source),
    interval: plan.interval,
    sourceUrl: venueUrl(source),
    fetchedAt: new Date().toISOString()
  };

  let candles: Candle[] = [];
  try {
    const key =
      source.provider === 'coinbase'
        ? `history:cb:${source.product}:${range}`
        : `history:gt:${source.network}:${source.pool}:${range}`;
    candles = await cached(key, TTL[range], () =>
      source.provider === 'coinbase' ? fetchCoinbase(source.product, range) : fetchGecko(source.network, source.pool, range)
    );
  } catch (err) {
    console.warn('[history] upstream unavailable', {
      provider: source.provider,
      range,
      detail: err instanceof Error ? err.message : String(err)
    });
    return { ...base, status: 'unavailable', candles: [], priceGap: null };
  }

  const verdict = verifyHistory(candles, refPrice, plan.interval);
  return {
    ...base,
    status: verdict.status,
    priceGap: verdict.priceGap,
    // Unverified candles are never sent to the browser.
    candles: verdict.status === 'verified' ? candles : []
  };
}

async function fetchCoinbase(product: string, range: HistoryRange): Promise<Candle[]> {
  const plan = COINBASE_PLAN[range];
  const end = Math.floor(Date.now() / 1000);
  const start = end - plan.interval * plan.count;
  const url =
    `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles` +
    `?granularity=${plan.interval}&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`;
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  // 404 = the venue does not list this ticker. Not an error worth retrying.
  if (response.status === 404 || response.status === 400) return [];
  if (!response.ok) throw new Error(`Coinbase HTTP ${response.status}`);
  return parseCoinbaseCandles(await response.json());
}

async function fetchGecko(network: string, pool: string, range: HistoryRange): Promise<Candle[]> {
  const plan = GECKO_PLAN[range];
  const url =
    `https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(pool)}` +
    `/ohlcv/${plan.timeframe}?aggregate=${plan.aggregate}&limit=${plan.count}&currency=usd`;
  const response = await fetch(url, {
    headers: { accept: 'application/json;version=20230302', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`GeckoTerminal HTTP ${response.status}`);
  return parseGeckoCandles(await response.json());
}

/* ------------------------------------------------------------------ *
 * Daily candles for the bias model (one long window, not a chart range)
 * ------------------------------------------------------------------ */

const DAILY_SECONDS = 86_400;
const DAILY_COUNT = 300;
const DAILY_TTL = 900;

/** Up to ~300 daily candles for the same venue the chart uses. Cached 15 minutes. */
export async function getDailyCandles(source: HistorySource): Promise<Candle[]> {
  const key =
    source.provider === 'coinbase'
      ? `history:cb:${source.product}:daily`
      : `history:gt:${source.network}:${source.pool}:daily`;
  return cached(key, DAILY_TTL, () =>
    source.provider === 'coinbase' ? fetchCoinbaseDaily(source.product) : fetchGeckoDaily(source.network, source.pool)
  );
}

export const DAILY_INTERVAL = DAILY_SECONDS;

async function fetchCoinbaseDaily(product: string): Promise<Candle[]> {
  const end = Math.floor(Date.now() / 1000);
  const start = end - DAILY_SECONDS * DAILY_COUNT;
  const url =
    `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles` +
    `?granularity=${DAILY_SECONDS}&start=${new Date(start * 1000).toISOString()}&end=${new Date(end * 1000).toISOString()}`;
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  if (response.status === 404 || response.status === 400) return [];
  if (!response.ok) throw new Error(`Coinbase HTTP ${response.status}`);
  return parseCoinbaseCandles(await response.json());
}

async function fetchGeckoDaily(network: string, pool: string): Promise<Candle[]> {
  const url =
    `https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(pool)}` +
    `/ohlcv/day?aggregate=1&limit=365&currency=usd`;
  const response = await fetch(url, {
    headers: { accept: 'application/json;version=20230302', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`GeckoTerminal HTTP ${response.status}`);
  return parseGeckoCandles(await response.json());
}

/* ------------------------------------------------------------------ *
 * Coinbase trading volume (which coins are the most traded)
 * ------------------------------------------------------------------ */

const USD_PRODUCT = /^([A-Z0-9]{1,10})-USD$/;

/** Every USD pair with its approximate 30-day dollar volume, most traded first. */
export async function getCoinbaseDollarVolumes(): Promise<Array<{ symbol: string; dollarVolume: number }>> {
  return parseDollarVolumes(await getCoinbaseStats());
}

/** Rolling 24h change in percent for every USD pair. */
export async function getCoinbaseDayChanges(): Promise<Map<string, number>> {
  return cached('coinbase:day-changes', 120, async () => parseDayChanges(await getCoinbaseStats()));
}

/** Both readings above from one request, for every USD pair. */
export async function getCoinbaseMovers(): Promise<Array<{ symbol: string; change: number; dollarVolume: number }>> {
  return cached('coinbase:movers', 120, async () => {
    const stats = await getCoinbaseStats();
    const changes = parseDayChanges(stats);
    return parseDollarVolumes(stats).flatMap((c) => (changes.has(c.symbol) ? [{ ...c, change: changes.get(c.symbol) as number }] : []));
  });
}

export function parseDayChanges(raw: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (typeof raw !== 'object' || raw === null) return out;
  type Stats = { stats_24hour?: { open?: unknown; last?: unknown } } | null;
  for (const [product, value] of Object.entries(raw as Record<string, Stats>)) {
    const symbol = USD_PRODUCT.exec(product)?.[1];
    const open = Number(value?.stats_24hour?.open);
    const last = Number(value?.stats_24hour?.last);
    if (symbol && open > 0 && last > 0) out.set(symbol, (last / open - 1) * 100);
  }
  return out;
}

async function getCoinbaseStats(): Promise<unknown> {
  const response = await fetch('https://api.exchange.coinbase.com/products/stats', {
    headers: { accept: 'application/json', 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Coinbase HTTP ${response.status}`);
  return response.json();
}

export function parseDollarVolumes(raw: unknown): Array<{ symbol: string; dollarVolume: number }> {
  if (typeof raw !== 'object' || raw === null) return [];
  const out: Array<{ symbol: string; dollarVolume: number }> = [];
  type Stats = { stats_30day?: { volume?: unknown }; stats_24hour?: { last?: unknown } } | null;
  for (const [product, value] of Object.entries(raw as Record<string, Stats>)) {
    const symbol = USD_PRODUCT.exec(product)?.[1];
    const dollarVolume = Number(value?.stats_30day?.volume) * Number(value?.stats_24hour?.last);
    if (symbol && Number.isFinite(dollarVolume) && dollarVolume > 0) out.push({ symbol, dollarVolume });
  }
  return out.sort((a, b) => b.dollarVolume - a.dollarVolume);
}
