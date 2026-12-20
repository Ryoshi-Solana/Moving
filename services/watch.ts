import 'server-only';

import { analyze } from '@/analysis/engine';
import type { ParsedWatchKeys } from '@/lib/watchlist';
import { fetchQuotesByIds } from '@/services/coinmarketcap';
import { fetchDexPairs, normalizeDexPair, type DexPair } from '@/services/dexscreener';
import { normalize } from '@/services/normalize';
import type { AssetSnapshot, WatchKey, WatchReading, WatchResponse } from '@/types';

/**
 * Compact readings for a watchlist. Each one is the same deterministic
 * analysis a full dossier runs, reduced to the primary reading, so a
 * watchlist row can never disagree with the dossier it links to.
 */
export function toWatchReading(key: WatchKey, asset: AssetSnapshot): WatchReading {
  const analysis = analyze(asset);
  return {
    key,
    symbol: asset.symbol,
    name: asset.name,
    source: asset.dataSource ?? 'CoinMarketCap',
    price: asset.price,
    change1h: asset.percentChange1h,
    change24h: asset.percentChange24h,
    change7d: asset.percentChange7d,
    volume24h: asset.volume24h,
    lastUpdated: asset.lastUpdated,
    reading: { key: analysis.primary.key, title: analysis.primary.title, tone: analysis.primary.tone },
    confidence: analysis.confidence
  };
}

/** Matches refreshed DexScreener pairs back to the keys that asked for them. */
export function matchDexPairs(requested: ParsedWatchKeys['dexPairs'], pairs: DexPair[]): WatchReading[] {
  const out: WatchReading[] = [];
  for (const req of requested) {
    const pair = pairs.find((p) => p.chainId === req.chainId && p.pairAddress?.toLowerCase() === req.pair.toLowerCase());
    if (!pair) continue;
    try {
      out.push(toWatchReading(req.key, normalizeDexPair(pair)));
    } catch {
      /* A pair without a base-token identity cannot be shown honestly; it is reported unavailable. */
    }
  }
  return out;
}

export async function getWatchReadings(keys: ParsedWatchKeys): Promise<WatchResponse> {
  const readings: WatchReading[] = [];

  if (keys.cmcIds.length > 0) {
    try {
      const quotes = await fetchQuotesByIds(keys.cmcIds);
      for (const id of keys.cmcIds) {
        const item = quotes.find((q) => q.id === id);
        if (!item) continue;
        try {
          readings.push(toWatchReading(`cmc:${id}`, normalize(item, null)));
        } catch {
          /* No USD quote: reported unavailable below. */
        }
      }
    } catch {
      /* Provider failure: every CMC key is reported unavailable. */
    }
  }

  const byChain = new Map<string, ParsedWatchKeys['dexPairs']>();
  for (const pair of keys.dexPairs) byChain.set(pair.chainId, [...(byChain.get(pair.chainId) ?? []), pair]);
  const dexResults = await Promise.allSettled(
    [...byChain.entries()].map(async ([chainId, list]) => matchDexPairs(list, await fetchDexPairs(chainId, list.map((p) => p.pair))))
  );
  for (const result of dexResults) if (result.status === 'fulfilled') readings.push(...result.value);

  const requested = [...keys.cmcIds.map((id) => `cmc:${id}`), ...keys.dexPairs.map((p) => p.key)];
  const found = new Set(readings.map((r) => r.key));
  return {
    readings: requested.flatMap((key) => readings.filter((r) => r.key === key)),
    unavailable: requested.filter((key) => !found.has(key)),
    generatedAt: new Date().toISOString()
  };
}
