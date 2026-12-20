import { NextResponse } from 'next/server';

import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { parseWatchKeys } from '@/lib/watchlist';
import { getWatchReadings } from '@/services/watch';
import type { ApiErrorBody, WatchResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Own bucket: a reader refreshing their watchlist never uses up their search allowance. */
const WATCH_LIMIT_PER_MINUTE = 12;

/**
 * GET /api/watch?keys=cmc:1,cmc:5426,dex:solana:<pair>
 *
 * Compact readings for the keys a reader saved in their own browser. At most
 * 12 keys (6 DEX pools); unknown key shapes are rejected, never guessed.
 * CoinMarketCap ids already in the cached top-100 pool cost nothing; the rest
 * are one batched quotes call.
 */
export async function GET(request: Request): Promise<NextResponse<WatchResponse | ApiErrorBody>> {
  const limit = checkRateLimit(`watch:${clientKeyFromHeaders(request.headers)}`, WATCH_LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many refreshes. Wait a moment and try again.' } },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } }
    );
  }

  const keys = parseWatchKeys(new URL(request.url).searchParams.get('keys'));
  if (keys.cmcIds.length === 0 && keys.dexPairs.length === 0) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'No valid watchlist keys were given.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const body = await getWatchReadings(keys);
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120' }
  });
}
