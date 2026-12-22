import { NextResponse } from 'next/server';

import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getResilienceBoard } from '@/services/resilience-board';
import type { ResilienceBoard } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const LIMIT_PER_MINUTE = 30;

/**
 * GET /api/resilience
 *
 * The reference group for the resilience reading: the most traded coins and
 * how much each swings on a normal day. The same for every visitor, so the CDN
 * answers most requests. `board` is null when the venue cannot be read.
 */
export async function GET(request: Request): Promise<NextResponse<{ board: ResilienceBoard | null } | { error: string }>> {
  const limit = checkRateLimit(`resilience:${clientKeyFromHeaders(request.headers)}`, LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests right now.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } }
    );
  }
  const board = await getResilienceBoard();
  return NextResponse.json({ board }, { headers: { 'Cache-Control': board ? 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600' : 'no-store' } });
}
