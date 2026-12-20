import { parseWatchKeys } from '@/lib/watchlist';
import type { PriceAlert, WatchKey } from '@/types';

/**
 * Price-level alerts. They live in this browser and are checked while a MOVING
 * tab is open: there is no server that could check them otherwise, and the page
 * says so. Pure helpers only, so the rules are testable.
 */

export const ALERT_MAX = 20;
/** /api/watch prices at most this many distinct assets per call. */
export const ALERT_KEYS_MAX = 12;

export function alertId(key: WatchKey, level: number, direction: 'above' | 'below'): string {
  return `${key}|${direction}|${level.toPrecision(8)}`;
}

/** The direction is fixed when the alert is made: the side of the level the price is on now. */
export function directionFor(level: number, price: number): 'above' | 'below' {
  return level >= price ? 'above' : 'below';
}

export function makeAlert(
  asset: { key: WatchKey; symbol: string; name: string },
  level: number,
  price: number,
  label: string,
  now: string
): PriceAlert | null {
  if (!Number.isFinite(level) || level <= 0 || !Number.isFinite(price) || price <= 0) return null;
  if (level === price) return null;
  const direction = directionFor(level, price);
  return {
    id: alertId(asset.key, level, direction),
    key: asset.key,
    symbol: asset.symbol,
    name: asset.name,
    level,
    direction,
    label,
    createdAt: now,
    triggeredAt: null,
    triggeredPrice: null
  };
}

export function addAlert(list: PriceAlert[], alert: PriceAlert): PriceAlert[] {
  if (list.some((a) => a.id === alert.id)) return list;
  const next = [alert, ...list];
  // Keep the newest; drop the oldest already-triggered alerts first.
  while (next.length > ALERT_MAX) {
    const idx = [...next].reverse().findIndex((a) => a.triggeredAt !== null);
    next.splice(idx === -1 ? next.length - 1 : next.length - 1 - idx, 1);
  }
  return next;
}

export function removeAlert(list: PriceAlert[], id: string): PriceAlert[] {
  return list.filter((a) => a.id !== id);
}

export function parseAlerts(raw: string | null): PriceAlert[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: PriceAlert[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const key = typeof a.key === 'string' ? parseWatchKeys(a.key) : null;
    if (!key || key.rejected.length > 0 || key.cmcIds.length + key.dexPairs.length !== 1) continue;
    if (typeof a.id !== 'string' || typeof a.symbol !== 'string' || typeof a.name !== 'string' || typeof a.label !== 'string') continue;
    if (typeof a.level !== 'number' || !Number.isFinite(a.level) || a.level <= 0) continue;
    if (a.direction !== 'above' && a.direction !== 'below') continue;
    if (typeof a.createdAt !== 'string') continue;
    out.push({
      id: a.id.slice(0, 120),
      key: a.key as WatchKey,
      symbol: a.symbol.slice(0, 24),
      name: a.name.slice(0, 80),
      level: a.level,
      direction: a.direction,
      label: a.label.slice(0, 24),
      createdAt: a.createdAt,
      triggeredAt: typeof a.triggeredAt === 'string' ? a.triggeredAt : null,
      triggeredPrice: typeof a.triggeredPrice === 'number' && Number.isFinite(a.triggeredPrice) ? a.triggeredPrice : null
    });
    if (out.length >= ALERT_MAX) break;
  }
  return out;
}

/** Distinct keys of alerts still waiting, capped to what one /api/watch call prices. */
export function pendingKeys(list: PriceAlert[]): WatchKey[] {
  const keys: WatchKey[] = [];
  for (const a of list) if (a.triggeredAt === null && !keys.includes(a.key)) keys.push(a.key);
  return keys.slice(0, ALERT_KEYS_MAX);
}

/** Alerts whose level the latest price has reached. Prices missing from the map never trigger. */
export function dueAlerts(list: PriceAlert[], prices: Record<string, number | null | undefined>): PriceAlert[] {
  return list.filter((a) => {
    if (a.triggeredAt !== null) return false;
    const price = prices[a.key];
    if (price === null || price === undefined || !Number.isFinite(price)) return false;
    return a.direction === 'above' ? price >= a.level : price <= a.level;
  });
}

export function markTriggered(list: PriceAlert[], due: PriceAlert[], prices: Record<string, number | null | undefined>, now: string): PriceAlert[] {
  const ids = new Set(due.map((d) => d.id));
  return list.map((a) => (ids.has(a.id) ? { ...a, triggeredAt: now, triggeredPrice: prices[a.key] ?? null } : a));
}
