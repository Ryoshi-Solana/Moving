import 'server-only';

import { STEP, toSeries, type Series } from '@/lib/burst';
import { cached } from '@/lib/cache';
import { parseFeed, relevant } from '@/lib/feed';
import { MAX_PRICE_GAP, parseCoinbaseCandles, parseGeckoCandles, venueLabel, venueUrl } from '@/lib/history';
import { LINK_DAYS, linkTo, marketReturns, median } from '@/lib/market-link';
import { closedOnly, dailyReturns } from '@/lib/resilience';
import { RELEASES } from '@/lib/us-releases';
import { explain, type Headline, type OpenInterest, type PoolTrade, type PremiumHour } from '@/lib/why';
import { getCoinbaseDayChanges, getDailyCandles } from '@/services/price-history';
import { getResilienceBoard } from '@/services/resilience-board';
import { sharedCache } from '@/services/shared-cache';
import type { HistorySource, MarketLink, WhyResponse } from '@/types';

/**
 * Gathers what lib/why.ts needs, all from keyless public endpoints. Every
 * source but the coin's own candles is optional: one that fails is left out
 * and the report simply says less. Everything shared between coins is cached
 * once for all of them.
 */

const TIMEOUT_MS = 5_000;
const USER_AGENT = 'MOVING/1.0 (+https://www.whymoving.fun)';
const REPORT_SECONDS = 120;
/** Market prices older than this would sit on the wrong minutes. */
const SHARED_MAX_AGE = 240;
const HOUR = 3600;
/** Hours of futures history a premium is ranked against. */
const PREMIUM_DAYS = 14;
/** Large coins whose median stands for the market minute by minute. */
const BASKET = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'ADA', 'LINK', 'LTC', 'AVAX', 'SUI', 'BCH'];
const BASKET_MIN = 6;
/** Public pools of these three hold enough open positions to read. */
const DYDX_COINS = new Set(['BTC', 'ETH', 'SOL']);
/** Hyperliquid quotes very small prices per thousand coins. */
const PER_THOUSAND = new Set(['PEPE', 'SHIB', 'BONK', 'FLOKI', 'LUNC', 'DOGS', 'NEIRO']);
/** GeckoTerminal returns at most this many trades. */
const TRADES_MAX = 300;

const DEXSCREENER_CHAIN: Record<string, string> = { eth: 'ethereum', polygon_pos: 'polygon', avax: 'avalanche', 'sui-network': 'sui' };

export interface WhyRequest {
  source: HistorySource;
  symbol: string;
  name: string;
  /** Token address, for the DexScreener promotion record. */
  token: string | null;
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: { 'user-agent': USER_AGENT, ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

/** An optional source: a failure is logged and read as "not known". */
async function optional<T>(name: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.warn('[why] source unavailable', { source: name, detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/* ---------------------------- prices ---------------------------- */

async function coinbaseSeries(product: string): Promise<Series | null> {
  const end = Math.floor(Date.now() / 1000);
  const start = end - 299 * STEP;
  const iso = (t: number) => new Date(t * 1000).toISOString();
  const response = await request(`https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles?granularity=${STEP}&start=${iso(start)}&end=${iso(end)}`);
  return toSeries(parseCoinbaseCandles(await response.json()));
}

async function poolSeries(network: string, pool: string): Promise<Series | null> {
  const response = await request(
    `https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(pool)}/ohlcv/minute?aggregate=5&limit=300&currency=usd`,
    { headers: { accept: 'application/json;version=20230302' } }
  );
  return toSeries(parseGeckoCandles(await response.json()));
}

interface Basket {
  t0: number;
  /** One row of closes per coin, all on the same bars. */
  closes: Array<{ symbol: string; close: number[] }>;
}

const basket = sharedCache(
  'why-basket-v2',
  REPORT_SECONDS, SHARED_MAX_AGE,
  async (): Promise<Basket> => {
    const all = await Promise.all(BASKET.map(async (symbol) => ({ symbol, series: await optional(`candles ${symbol}`, () => coinbaseSeries(`${symbol}-USD`)) })));
    // A coin whose newest bar lags would sit on shifted bars, so only the common grid is kept.
    const starts = all.flatMap((c) => (c.series ? [c.series.t0] : []));
    const t0 = Math.max(...starts);
    const closes = all.flatMap((c) => (c.series?.t0 === t0 ? [{ symbol: c.symbol, close: c.series.close }] : []));
    if (closes.length < BASKET_MIN) throw new Error(`Only ${closes.length} market series`);
    return { t0, closes };
  }
);

/** Median 5-minute return of the other large coins, moved onto the coin's own bars. */
function marketFor(data: Basket, series: Series, symbol: string): number[] | null {
  const others = data.closes.filter((c) => c.symbol !== symbol);
  if (others.length < BASKET_MIN - 1) return null;
  const shift = Math.round((series.t0 - data.t0) / STEP);
  const bars = data.closes[0].close.length;
  // An older market would read as flat in the newest minutes. A quiet pool may lag it a little longer.
  if (shift > 2 || shift < -6) throw new Error(`Market is ${shift} bars away from the coin`);
  return series.close.map((_, i) => {
    const j = i + shift;
    if (i === 0 || j < 1 || j >= bars) return 0;
    return median(others.map((c) => Math.log(c.close[j] / c.close[j - 1]))) ?? 0;
  });
}

/* ---------------------------- futures ---------------------------- */

interface Perp {
  name: string;
  price: number;
  premium: number;
}

async function hyperliquid(body: object): Promise<unknown> {
  return (await request('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
}

const perps = sharedCache(
  'why-perps-v2',
  REPORT_SECONDS, SHARED_MAX_AGE,
  async (): Promise<Perp[]> => {
    const [meta, contexts] = (await hyperliquid({ type: 'metaAndAssetCtxs' })) as [{ universe: Array<{ name: string; isDelisted?: boolean }> }, Array<{ oraclePx?: string; premium?: string | null }>];
    return meta.universe.flatMap((u, i) => {
      const price = Number(contexts[i]?.oraclePx);
      return u.isDelisted || !(price > 0) ? [] : [{ name: u.name, price, premium: Number(contexts[i]?.premium ?? 0) }];
    });
  }
);

/** Hourly gap between the perpetual and spot, checked to be the same coin. */
async function premiumFor(symbol: string, price: number): Promise<PremiumHour[] | null> {
  const thousand = PER_THOUSAND.has(symbol);
  const perp = (await perps()).find((p) => p.name === (thousand ? `k${symbol}` : symbol));
  if (!perp || Math.abs(perp.price / (thousand ? 1000 : 1) / price - 1) > MAX_PRICE_GAP) return null;
  return cached(`why:premium:${perp.name}`, 300, async () => {
    const now = Math.floor(Date.now() / 1000);
    const rows = await hyperliquid({ type: 'fundingHistory', coin: perp.name, startTime: (now - PREMIUM_DAYS * 24 * HOUR) * 1000 });
    if (!Array.isArray(rows)) return [];
    const hours = rows.flatMap((r: { time?: unknown; premium?: unknown }) => {
      const t = Math.round(Number(r.time) / 1000);
      const premium = Number(r.premium);
      return Number.isFinite(t) && Number.isFinite(premium) ? [{ t, premium }] : [];
    });
    // The hour in progress has no record yet; its live reading stands in.
    return [...hours, { t: now, premium: perp.premium }];
  });
}

async function openInterestFor(symbol: string): Promise<OpenInterest[] | null> {
  if (!DYDX_COINS.has(symbol)) return null;
  return cached(`why:oi:${symbol}`, REPORT_SECONDS, async () => {
    const response = await request(`https://indexer.dydx.trade/v4/candles/perpetualMarkets/${symbol}-USD?resolution=5MINS&limit=300`);
    const body = (await response.json()) as { candles?: Array<{ startedAt?: string; startingOpenInterest?: string }> };
    return (body.candles ?? [])
      .flatMap((c) => {
        const t = Date.parse(c.startedAt ?? '') / 1000;
        const coins = Number(c.startingOpenInterest);
        return Number.isFinite(t) && coins > 0 ? [{ t, coins }] : [];
      })
      .sort((a, b) => a.t - b.t);
  });
}

/* ---------------------------- headlines ---------------------------- */

/** The Daily Hodl allows headline links; the SEC's releases are public domain. */
const FEEDS = [
  { source: 'The Daily Hodl', url: 'https://dailyhodl.com/feed/', host: 'dailyhodl.com' },
  { source: 'the SEC', url: 'https://www.sec.gov/news/pressreleases.rss', host: 'www.sec.gov' }
];

const headlines = sharedCache(
  'why-headlines-v2',
  900, 1800,
  async (): Promise<Headline[]> => {
    const lists = await Promise.all(FEEDS.map((f) => optional(f.source, async () => parseFeed(await (await request(f.url)).text(), f.source, f.host))));
    if (lists.every((l) => l === null)) throw new Error('No feed answered');
    return lists.flatMap((l) => l ?? []);
  }
);

/* ---------------------------- DEX pools ---------------------------- */

async function poolTrades(network: string, pool: string, dayVolume: number): Promise<{ trades: PoolTrade[]; capped: boolean }> {
  // Only trades big enough to matter, so 300 of them reach back through the day.
  const floor = Math.max(50, Math.round(dayVolume / 1500));
  const response = await request(
    `https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(network)}/pools/${encodeURIComponent(pool)}/trades?trade_volume_in_usd_greater_than=${floor}`,
    { headers: { accept: 'application/json;version=20230302' } }
  );
  const body = (await response.json()) as { data?: Array<{ attributes?: Record<string, unknown> }> };
  const rows = body.data ?? [];
  const trades = rows.flatMap(({ attributes: a }) => {
    const t = Date.parse(String(a?.block_timestamp)) / 1000;
    const usd = Number(a?.volume_in_usd);
    const wallet = String(a?.tx_from_address ?? '');
    const kind = a?.kind;
    return Number.isFinite(t) && usd > 0 && wallet && (kind === 'buy' || kind === 'sell') ? [{ t, usd, wallet, side: kind === 'buy' ? (1 as const) : (-1 as const) }] : [];
  });
  return { trades, capped: rows.length >= TRADES_MAX };
}

async function promotions(network: string, token: string): Promise<Array<{ t: number; type: string }>> {
  const chain = DEXSCREENER_CHAIN[network] ?? network;
  const response = await request(`https://api.dexscreener.com/orders/v1/${encodeURIComponent(chain)}/${encodeURIComponent(token)}`);
  const body = (await response.json()) as { orders?: unknown } | unknown[];
  const orders = Array.isArray(body) ? body : Array.isArray(body?.orders) ? body.orders : [];
  return orders.flatMap((o: { type?: unknown; paymentTimestamp?: unknown }) => {
    const t = Number(o?.paymentTimestamp) / 1000;
    return t > 0 ? [{ t, type: String(o.type) }] : [];
  });
}

/* ---------------------------- the report ---------------------------- */

/** The coin's usual response to the market, from closed days. */
async function linkFor(source: HistorySource, symbol: string): Promise<MarketLink | null> {
  const [board, daily] = await Promise.all([getResilienceBoard(), getDailyCandles(source)]);
  if (!board) return null;
  const others = board.coins.filter((c) => source.provider !== 'coinbase' || c.symbol !== symbol);
  return linkTo(dailyReturns(closedOnly(daily), LINK_DAYS), marketReturns(others.map((c) => c.returns)));
}

export async function getWhy(input: WhyRequest): Promise<WhyResponse> {
  const { source } = input;
  const key = source.provider === 'coinbase' ? source.product : `${source.network}:${source.pool}`;
  try {
    return await cached(`why:${key}:${input.symbol}:${input.name}:${input.token ?? ''}`, REPORT_SECONDS, () => build(input));
  } catch (err) {
    console.warn('[why] unavailable', { asset: key, detail: err instanceof Error ? err.message : String(err) });
    return { status: 'unavailable' };
  }
}

async function build({ source, symbol, name, token }: WhyRequest): Promise<WhyResponse> {
  const series = await (source.provider === 'coinbase' ? coinbaseSeries(source.product) : poolSeries(source.network, source.pool));
  if (!series) return { status: 'unavailable' };
  const now = Math.floor(Date.now() / 1000);
  // Bars without trades are fine in between, but an old last bar is not today's move.
  if (now - (series.t0 + series.close.length * STEP) > 2 * HOUR) return { status: 'unavailable' };
  const price = series.close[series.close.length - 1];
  const isCoinbase = source.provider === 'coinbase';
  const dayVolume = series.volume.reduce((s, v) => s + v, 0);

  const [market, link, dayChanges, premium, openInterest, btcPremium, btcOpenInterest, news, pool, paid] = await Promise.all([
    optional('market', async () => marketFor(await basket(), series, isCoinbase ? symbol : '')),
    optional('link', () => linkFor(source, symbol)),
    isCoinbase ? optional('day changes', getCoinbaseDayChanges) : null,
    isCoinbase ? optional('futures premium', () => premiumFor(symbol, price)) : null,
    isCoinbase ? optional('open interest', () => openInterestFor(symbol)) : null,
    optional('BTC premium', async () => {
      const btc = (await basket()).closes.find((c) => c.symbol === 'BTC')?.close;
      return btc ? premiumFor('BTC', btc[btc.length - 1]) : null;
    }),
    optional('BTC open interest', () => openInterestFor('BTC')),
    optional('headlines', async () => relevant(await headlines(), name)),
    source.provider === 'geckoterminal' ? optional('pool trades', () => poolTrades(source.network, source.pool, dayVolume)) : null,
    source.provider === 'geckoterminal' && token ? optional('promotions', () => promotions(source.network, token)) : null
  ]);

  return explain({
    now: Math.floor(Date.now() / 1000),
    symbol,
    venue: venueLabel(source),
    venueUrl: venueUrl(source),
    isDex: !isCoinbase,
    series,
    market,
    link,
    dayChanges,
    premium,
    openInterest,
    btcPremium,
    btcOpenInterest,
    headlines: news,
    trades: pool?.trades ?? null,
    tradesCapped: pool?.capped ?? false,
    promotions: paid,
    releases: RELEASES
  });
}
