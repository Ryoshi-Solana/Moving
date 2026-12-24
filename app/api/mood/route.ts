import { NextResponse } from 'next/server';

import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getMood } from '@/services/mood-report';
import type { MoodResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const LIMIT_PER_MINUTE = 30;

/**
 * GET /api/mood
 *
 * Fear & Greed, futures funding and alt season. The same for every visitor,
 * so the CDN answers most requests.
 */
export async function GET(request: Request): Promise<NextResponse<MoodResponse | { error: string }>> {
  const limit = checkRateLimit(`mood:${clientKeyFromHeaders(request.headers)}`, LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json({ error: 'Too many requests right now.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } });
  }
  const mood = await getMood();
  const parts = [mood.fearGreed, mood.funding, mood.altSeason].filter(Boolean).length;
  if (parts === 0) return NextResponse.json({ error: 'Market mood is unavailable right now.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  // A partial answer is worth showing, but not for long.
  return NextResponse.json(mood, { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${parts === 3 ? 300 : 30}, stale-while-revalidate=300` } });
}
