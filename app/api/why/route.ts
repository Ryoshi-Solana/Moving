import { NextResponse } from 'next/server';

import { parseHistorySource } from '@/lib/history';
import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getWhy } from '@/services/why-report';
import type { WhyResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WHY_LIMIT_PER_MINUTE = 30;
const SYMBOL = /^[^\s<>"'&]{1,20}$/;
const NAME = /^[^<>"&]{1,60}$/;
const TOKEN = /^[A-Za-z0-9:_-]{10,120}$/;

/**
 * GET /api/why?provider=coinbase&product=SOL-USD&symbol=SOL&name=Solana
 *
 * What moved the coin over the last 24 hours. The address holds nothing that
 * changes between visitors, so everyone looking at a coin shares one answer.
 * The page checks the returned price against its own quote before showing it.
 */
export async function GET(request: Request): Promise<NextResponse<WhyResponse | { error: string }>> {
  const { searchParams } = new URL(request.url);
  const source = parseHistorySource(searchParams);
  const asked = searchParams.get('symbol') ?? '';
  const name = searchParams.get('name') ?? '';
  const token = searchParams.get('token');
  if (!source || !SYMBOL.test(asked) || !NAME.test(name) || (token !== null && !TOKEN.test(token))) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const limit = checkRateLimit(`why:${clientKeyFromHeaders(request.headers)}`, WHY_LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json({ error: 'Too many requests right now.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } });
  }

  const symbol = source.provider === 'coinbase' ? source.product.replace(/-USD$/, '') : asked;
  const why = await getWhy({ source, symbol, name, token });
  return NextResponse.json(why, {
    headers: { 'Cache-Control': why.status === 'ok' ? 'public, max-age=0, s-maxage=180, stale-while-revalidate=300' : 'public, max-age=0, s-maxage=30' }
  });
}
