import { NextResponse } from 'next/server';

import { parseHistorySource } from '@/lib/history';
import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { getSignal } from '@/services/bias';
import type { SignalResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIGNAL_LIMIT_PER_MINUTE = 30;

/**
 * GET /api/signal?provider=coinbase&product=SOL-USD&ref=106.03
 * GET /api/signal?provider=geckoterminal&network=solana&pool=…&ref=0.00002
 *
 * The bias reading and its backtest for one asset. Same source description and
 * strict validation as /api/history; `ref` is the quote already on screen and
 * is used only to confirm the venue describes the same asset. Failures come
 * back as a status, not an error, so the page shows an honest empty state.
 */
export async function GET(request: Request): Promise<NextResponse<SignalResponse | { error: string }>> {
  const { searchParams } = new URL(request.url);
  const source = parseHistorySource(searchParams);
  const ref = Number(searchParams.get('ref'));
  if (!source || !Number.isFinite(ref) || ref <= 0) {
    return NextResponse.json({ error: 'Invalid signal request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const limit = checkRateLimit(`signal:${clientKeyFromHeaders(request.headers)}`, SIGNAL_LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests right now.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } }
    );
  }

  const signal = await getSignal(source, ref);
  return NextResponse.json(signal, {
    headers: { 'Cache-Control': signal.status === 'ok' ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'no-store' }
  });
}
