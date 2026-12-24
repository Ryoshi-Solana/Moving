/**
 * Market mood: Fear & Greed, what futures traders pay to stay in, and how many
 * coins are ahead of Bitcoin. Pure functions over what services/mood-report.ts reads.
 */
import type { AltSeason, FearGreed, Funding, GroupCoin } from '@/types';

const DAY = 86_400;

/** Hyperliquid's rate when neither side is crowded: 0.01% per 8 hours, over a year. */
export const RESTING_YEARLY = 10.95;
const HOURS_A_YEAR = 24 * 365;
/** Dollars of open positions a market needs to be listed. */
const MIN_OPEN = 10_000_000;
const EXTREMES = 3;
/** A gap from the resting rate smaller than this is not worth a row. */
const MIN_GAP = 5;

/** The public index's own figures and labels. Null when the answer is not usable. */
export function parseFearGreed(body: unknown): FearGreed | null {
  const rows = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) return null;
  const days = rows
    .map((r: { value?: unknown; value_classification?: unknown; timestamp?: unknown }) => ({ value: Number(r?.value), label: String(r?.value_classification ?? ''), t: Number(r?.timestamp) }))
    .filter((d) => d.value >= 0 && d.value <= 100 && d.t > 0 && d.label !== '')
    .sort((a, b) => a.t - b.t);
  const now = days[days.length - 1];
  if (!now) return null;
  return {
    value: now.value,
    label: now.label,
    weekAgo: days.find((d) => d.t === now.t - 7 * DAY)?.value ?? null,
    line: days.slice(-30).map((d) => d.value),
    updatedAt: new Date(now.t * 1000).toISOString()
  };
}

/** Too old to be called today's: the index is published once a day. */
export const isCurrent = (reading: FearGreed, now = Date.now()) => now - Date.parse(reading.updatedAt) < 2 * DAY * 1000;

/** Per-1000 contracts are listed as kPEPE. */
const plain = (name: string) => (/^k[A-Z]/.test(name) ? name.slice(1) : name);

export function readFunding(body: unknown): Funding | null {
  if (!Array.isArray(body)) return null;
  const [meta, contexts] = body as [{ universe?: Array<{ name?: string; isDelisted?: boolean }> } | undefined, Array<{ funding?: string; openInterest?: string; markPx?: string }> | undefined];
  if (!Array.isArray(meta?.universe) || !Array.isArray(contexts)) return null;
  const rows = meta.universe.flatMap((u, i) => {
    const c = contexts[i];
    const yearly = Number(c?.funding ?? NaN) * HOURS_A_YEAR * 100;
    const open = Number(c?.openInterest ?? NaN) * Number(c?.markPx ?? NaN);
    return u.name && !u.isDelisted && Number.isFinite(yearly) && open >= MIN_OPEN ? [{ symbol: plain(u.name), yearly, open }] : [];
  });
  const open = rows.reduce((s, r) => s + r.open, 0);
  if (rows.length === 0) return null;
  const gap = (r: { yearly: number }) => Math.abs(r.yearly - RESTING_YEARLY);
  return {
    yearly: rows.reduce((s, r) => s + r.yearly * r.open, 0) / open,
    open,
    markets: rows.length,
    extremes: rows
      .filter((r) => gap(r) >= MIN_GAP)
      .sort((a, b) => gap(b) - gap(a))
      .slice(0, EXTREMES)
      .map(({ symbol, yearly }) => ({ symbol, yearly }))
  };
}

/** Which side is crowded, from the average rate. */
export function describeFunding(yearly: number): string {
  if (yearly < 0) return 'Shorts are paying';
  if (yearly >= 2 * RESTING_YEARLY) return 'Longs are crowded';
  if (yearly < RESTING_YEARLY / 2) return 'Few chasing longs';
  return 'Neither side is crowded';
}

/** The share of coins ahead of Bitcoin from which people speak of an alt season. */
export const ALT_SEASON = 0.75;

/** Counts the group's coins that beat Bitcoin over the same days. */
export function altSeason(coins: GroupCoin[]): AltSeason | null {
  const btc = coins.find((c) => c.symbol === 'BTC')?.returns;
  if (!btc || btc.length < 60) return null;
  const base = new Map(btc);
  const rows = coins.flatMap((c) => {
    if (c.symbol === 'BTC') return [];
    const shared = c.returns.filter(([t]) => base.has(t));
    // A coin with a shorter history would be judged on other days.
    if (shared.length < btc.length * 0.95) return [];
    const own = shared.reduce((s, [, r]) => s + r, 0);
    return [{ symbol: c.symbol, pct: Math.expm1(own) * 100, ahead: own > shared.reduce((s, [t]) => s + base.get(t)!, 0) }];
  });
  if (rows.length < 10) return null;
  const best = rows.reduce((a, b) => (b.pct > a.pct ? b : a));
  return { ahead: rows.filter((r) => r.ahead).length, of: rows.length, days: btc.length, best: { symbol: best.symbol, pct: best.pct } };
}

export function describeAltSeason({ ahead, of }: Pick<AltSeason, 'ahead' | 'of'>): string {
  const share = ahead / of;
  if (share >= ALT_SEASON) return 'Alt season';
  if (share <= 1 - ALT_SEASON) return 'Bitcoin season';
  return 'Neither season';
}
