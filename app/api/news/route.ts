import { NextResponse } from 'next/server';

import { validNewsInput } from '@/lib/news';
import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getHeadlines } from '@/services/headlines';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const LIMIT_PER_MINUTE = 20;

export async function GET(request: Request): Promise<NextResponse> {
  const limit = checkRateLimit(`news:${clientKeyFromHeaders(request.headers)}`, LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json({ error: 'Too many requests right now.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } });
  }
  const params = new URL(request.url).searchParams;
  const name = (params.get('name') ?? '').trim();
  const symbol = (params.get('symbol') ?? '').trim();
  if (!validNewsInput(name, symbol)) return NextResponse.json({ error: 'Invalid name or symbol' }, { status: 400 });

  const items = await getHeadlines(name, symbol);
  return NextResponse.json(
    { items },
    // A failure is never cached: the next visit tries again.
    { headers: { 'cache-control': items ? 'public, s-maxage=1800, stale-while-revalidate=86400' : 'no-store' } }
  );
}
