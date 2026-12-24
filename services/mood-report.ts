import 'server-only';

import { altSeason, isCurrent, parseFearGreed, readFunding } from '@/lib/mood';
import { getResilienceBoard } from '@/services/resilience-board';
import { sharedCache } from '@/services/shared-cache';
import type { MoodResponse } from '@/types';

const TIMEOUT_MS = 6000;

async function json(url: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** Thrown rather than cached, so a bad answer is asked for again. */
function required<T>(value: T | null): T {
  if (value === null) throw new Error('Unusable answer');
  return value;
}

/** Published once a day, free with attribution beside it. */
const fearGreed = sharedCache('mood-fear-greed-v1', 1800, 6 * 3600, async () => required(parseFearGreed(await json('https://api.alternative.me/fng/?limit=31'))));

const funding = sharedCache('mood-funding-v1', 600, 1800, async () =>
  required(readFunding(await json('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'metaAndAssetCtxs' }) })))
);

async function optional<T>(name: string, load: () => Promise<T | null>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.warn('[mood] source unavailable', { name, detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/** Each part stands alone: one source failing leaves the others. */
export async function getMood(): Promise<MoodResponse> {
  const [index, rates, board] = await Promise.all([optional('fear and greed', fearGreed), optional('funding', funding), optional('group', getResilienceBoard)]);
  return { fearGreed: index && isCurrent(index) ? index : null, funding: rates, altSeason: board ? altSeason(board.coins) : null };
}
