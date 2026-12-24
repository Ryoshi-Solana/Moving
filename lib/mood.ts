/**
 * Market mood: Fear & Greed, and how many coins are ahead of Bitcoin. Pure functions over what services/mood-report.ts reads.
 */
import type { AltSeason, FearGreed, GroupCoin } from '@/types';

const DAY = 86_400;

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
