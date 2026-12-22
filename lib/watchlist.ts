import { directQuery } from '@/lib/asset-input';
import type { AssetSnapshot, WatchBaseline, WatchEntry, WatchKey, WatchReading } from '@/types';

/**
 * Watchlist logic shared by the browser (storage) and the /api/watch route
 * (key parsing). Pure: no storage, no network. Everything a reader saves stays
 * in their own browser; the server only ever sees opaque asset keys.
 */

export const WATCH_MAX = 12;
export const WATCH_DEX_MAX = 6;

const CMC_KEY = /^cmc:([1-9][0-9]{0,8})$/;
const DEX_KEY = /^dex:([a-z0-9-]{1,32}):([A-Za-z0-9]{20,66})$/;

/** Stable key for an analysed asset, or null when it cannot be refreshed later. */
export function watchKeyFor(asset: AssetSnapshot): WatchKey | null {
  if (asset.dataSource === 'DexScreener') {
    const pair = asset.dex?.pairAddress;
    const chain = asset.dex?.chainId;
    if (!pair || !chain) return null;
    const key = `dex:${chain}:${pair}`;
    return DEX_KEY.test(key) ? key : null;
  }
  const key = `cmc:${asset.id}`;
  return CMC_KEY.test(key) ? key : null;
}

/**
 * The query that reopens this exact asset later. The typed text may have been a
 * loose name, and a ticker can belong to a better-ranked coin, so only a ticker
 * that was typed as such is kept.
 */
export function reopenQuery(asset: AssetSnapshot, typed: string): string {
  if (asset.dataSource === 'DexScreener') return asset.primaryContract?.address ?? typed;
  return typed.trim().replace(/^\$/, '').toUpperCase() === asset.symbol.toUpperCase() ? asset.symbol : directQuery(asset.id);
}

export interface ParsedWatchKeys {
  cmcIds: number[];
  dexPairs: Array<{ chainId: string; pair: string; key: WatchKey }>;
  rejected: string[];
}

/** Validates a comma-separated key list from a query string. Unknown shapes are rejected, never guessed. */
export function parseWatchKeys(raw: string | null | undefined): ParsedWatchKeys {
  const out: ParsedWatchKeys = { cmcIds: [], dexPairs: [], rejected: [] };
  if (!raw) return out;
  const parts = [...new Set(raw.split(',').map((p) => p.trim()).filter(Boolean))].slice(0, WATCH_MAX);
  for (const part of parts) {
    const cmc = CMC_KEY.exec(part);
    if (cmc) {
      out.cmcIds.push(Number(cmc[1]));
      continue;
    }
    const dex = DEX_KEY.exec(part);
    if (dex && out.dexPairs.length < WATCH_DEX_MAX) {
      out.dexPairs.push({ chainId: dex[1], pair: dex[2], key: part });
      continue;
    }
    out.rejected.push(part);
  }
  return out;
}

function isEntry(value: unknown): value is WatchEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    (CMC_KEY.test(v.key) || DEX_KEY.test(v.key)) &&
    typeof v.symbol === 'string' &&
    v.symbol.length <= 24 &&
    typeof v.name === 'string' &&
    v.name.length <= 80 &&
    typeof v.query === 'string' &&
    v.query.length > 0 &&
    v.query.length <= 64 &&
    typeof v.addedAt === 'string'
  );
}

/** Reads a stored list defensively: corrupt or tampered entries are dropped. */
export function parseWatchlist(raw: string | null): WatchEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.filter(isEntry).filter((e) => (seen.has(e.key) ? false : (seen.add(e.key), true))).slice(0, WATCH_MAX);
  } catch {
    return [];
  }
}

export function parseBaselines(raw: string | null): Record<WatchKey, WatchBaseline> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<WatchKey, WatchBaseline> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!(CMC_KEY.test(key) || DEX_KEY.test(key)) || typeof value !== 'object' || value === null) continue;
      const v = value as Record<string, unknown>;
      if (typeof v.at !== 'string' || Number.isNaN(Date.parse(v.at))) continue;
      out[key] = {
        price: typeof v.price === 'number' && Number.isFinite(v.price) ? v.price : null,
        readingKey: typeof v.readingKey === 'string' ? v.readingKey : null,
        readingTitle: typeof v.readingTitle === 'string' ? v.readingTitle : null,
        at: v.at
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function addEntry(list: WatchEntry[], entry: WatchEntry): WatchEntry[] {
  if (list.some((e) => e.key === entry.key)) return list;
  return [entry, ...list].slice(0, WATCH_MAX);
}

export function removeEntry(list: WatchEntry[], key: WatchKey): WatchEntry[] {
  return list.filter((e) => e.key !== key);
}

export function baselineFrom(reading: Pick<WatchReading, 'price' | 'reading' | 'lastUpdated'>, now: string): WatchBaseline {
  return { price: reading.price, readingKey: reading.reading.key, readingTitle: reading.reading.title, at: reading.lastUpdated ?? now };
}

export interface WatchChange {
  key: WatchKey;
  symbol: string;
  /** Percent change of the provider price since the baseline; null when either price is missing. */
  priceChangePct: number | null;
  readingChanged: boolean;
  fromReading: string | null;
  toReading: string;
  since: string;
}

/**
 * Compares today's readings with what the reader last marked as seen. Only
 * assets with a baseline are compared; a missing price stays missing rather
 * than being treated as zero. Sorted so reading changes come first, then the
 * largest absolute price change.
 */
export function describeChanges(readings: WatchReading[], baselines: Record<WatchKey, WatchBaseline>): WatchChange[] {
  const changes: WatchChange[] = [];
  for (const r of readings) {
    const base = baselines[r.key];
    if (!base) continue;
    const priceChangePct =
      base.price !== null && base.price > 0 && r.price !== null ? ((r.price - base.price) / base.price) * 100 : null;
    const readingChanged = base.readingKey !== null && base.readingKey !== r.reading.key;
    changes.push({
      key: r.key,
      symbol: r.symbol,
      priceChangePct,
      readingChanged,
      fromReading: base.readingTitle,
      toReading: r.reading.title,
      since: base.at
    });
  }
  return changes.sort(
    (a, b) => Number(b.readingChanged) - Number(a.readingChanged) || Math.abs(b.priceChangePct ?? 0) - Math.abs(a.priceChangePct ?? 0)
  );
}
