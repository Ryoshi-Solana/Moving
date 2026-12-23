import { NextResponse } from 'next/server';

import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getStories } from '@/services/front-stories';
import type { StoriesResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const LIMIT_PER_MINUTE = 30;

/**
 * GET /api/stories
 *
 * The front page's explained moves. The same for every visitor, so the CDN
 * answers most requests.
 */
export async function GET(request: Request): Promise<NextResponse<StoriesResponse | { error: string }>> {
  const limit = checkRateLimit(`stories:${clientKeyFromHeaders(request.headers)}`, LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json({ error: 'Too many requests right now.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } });
  }
  const stories = await getStories();
  if (!stories) return NextResponse.json({ error: 'Stories are unavailable right now.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(stories, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=180, stale-while-revalidate=300' } });
}
