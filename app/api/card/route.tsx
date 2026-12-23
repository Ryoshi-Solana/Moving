import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ImageResponse } from 'next/og';

import { analyze } from '@/analysis/engine';
import { sanitizeQuery } from '@/lib/asset-input';
import { MAX_PRICE_GAP, POOL_PRICE_GAP, historySourceFor } from '@/lib/history';
import { formatPercent, formatPrice } from '@/lib/format';
import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { resolveAsset } from '@/services/resolve-asset';
import { getSignal } from '@/services/bias';
import { getWhy } from '@/services/why-report';
import type { AssetSnapshot, SignalResponse, WhyReport } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CARD_LIMIT_PER_MINUTE = 20;
const SIZE = { width: 1200, height: 630 };

const INK = '#EEF4FC';
const INK2 = '#B8C7DD';
const INK3 = '#9EAFCB';
const UP = '#7CC0FF';
const DOWN = '#FF927C';

/**
 * GET /api/card?q=SOL
 *
 * A 1200×630 share card for one asset: price, what moved it, the trend,
 * and where the numbers came from. It goes through the same resolver, engine
 * and history gate as the dossier, so a card can never say something the page
 * would not. Anything that fails renders the plain brand card instead of an
 * error image, so a shared link always previews.
 */
export async function GET(request: Request): Promise<Response> {
  const limit = checkRateLimit(`card:${clientKeyFromHeaders(request.headers)}`, CARD_LIMIT_PER_MINUTE);
  if (!limit.ok) {
    return new Response('Too many requests right now.', { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } });
  }

  let asset: AssetSnapshot | null = null;
  let reading: { title: string } | null = null;
  let signal: SignalResponse | null = null;
  let why: WhyReport | null = null;
  try {
    const query = sanitizeQuery(new URL(request.url).searchParams.get('q'));
    asset = await resolveAsset(query);
    const analysis = analyze(asset);
    reading = { title: analysis.primary.title };
    const source = historySourceFor(asset);
    if (source && asset.price !== null) {
      const inTime = <T,>(work: Promise<T>) => Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]);
      const [read, report] = await Promise.all([
        inTime(getSignal(source, asset.price)),
        inTime(getWhy({ source, symbol: asset.symbol, name: asset.name, token: asset.primaryContract?.address ?? null }))
      ]);
      signal = read;
      // The same identity check as the page: another coin's move is never shown.
      const gap = source.provider === 'coinbase' ? MAX_PRICE_GAP : POOL_PRICE_GAP;
      if (report?.status === 'ok' && Math.abs(report.lastPrice / asset.price - 1) <= gap) why = report;
    }
  } catch {
    asset = null;
    reading = null;
  }

  const image = asset && reading ? assetCard(asset, reading, signal, why) : brandCard();
  return new ImageResponse(image, {
    ...SIZE,
    fonts: await loadFonts(),
    headers: { 'Cache-Control': asset ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'public, max-age=0, s-maxage=60' }
  });
}

/** Read once per instance. The files are traced into the build from this literal path. */
let fonts: Promise<Array<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }>> | null = null;
function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/Geist-Regular.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/Geist-Bold.ttf'))
  ]).then(([regular, bold]) => [
    { name: 'Geist', data: regular, weight: 400, style: 'normal' },
    { name: 'Geist', data: bold, weight: 700, style: 'normal' }
  ]);
  return fonts;
}

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36">
      <defs>
        <linearGradient id="g" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B5D9FD" />
          <stop offset="1" stopColor="#1A8DFF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#g)" />
      <path d="M8 27.5V11l8.5 10.5L27 9" fill="none" stroke="#07162B" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 8.5h8v8" fill="none" stroke="#07162B" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const frame = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column' as const,
  justifyContent: 'space-between',
  padding: '56px 64px',
  background: '#09111F',
  color: INK,
  fontFamily: 'Geist'
};

function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Mark size={44} />
      <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, letterSpacing: 3 }}>MOVING</div>
    </div>
  );
}

function brandCard() {
  return (
    <div style={frame}>
      <Brand />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', flexDirection: 'column', fontWeight: 700, fontSize: 136, lineHeight: 0.98, letterSpacing: -7 }}>
          <span>Why is this</span>
          <span>coin moving?</span>
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: INK2 }}>The price, the evidence, and what it cannot tell you.</div>
      </div>
      <div style={{ display: 'flex', fontSize: 24, color: INK3, letterSpacing: 0 }}>whymoving.fun</div>
    </div>
  );
}

function Cell({ label, value, color, ink = INK }: { label: string; value: string; color?: string; ink?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 6, padding: '24px 30px', borderRadius: 32, color: ink, background: color ?? '#13203A' }}>
      <div style={{ display: 'flex', fontSize: 22, opacity: 0.8 }}>{label}</div>
      <div style={{ display: 'flex', fontWeight: 700, letterSpacing: -1.5, fontSize: value.length > 22 ? 34 : 44, lineHeight: 1.1 }}>{value}</div>
    </div>
  );
}

function assetCard(asset: AssetSnapshot, reading: { title: string }, signal: SignalResponse | null, why: WhyReport | null) {
  const change = asset.percentChange24h;
  const bias = signal?.status === 'ok' ? signal.reading : null;
  const trendTile = bias && bias.score >= 15 ? UP : bias && bias.score <= -15 ? DOWN : undefined;
  const quoted = asset.lastUpdated ? new Date(asset.lastUpdated) : null;
  const stamp = quoted && !Number.isNaN(quoted.getTime()) ? `${quoted.toISOString().slice(0, 16).replace('T', ' ')} UTC` : 'time not reported';
  return (
    <div style={frame}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Brand />
        <div style={{ display: 'flex', fontSize: 24, color: INK3 }}>{asset.rank ? `Rank #${asset.rank}` : (asset.chain ?? '')}</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 20 }}>
          <div style={{ display: 'flex', fontWeight: 700, fontSize: asset.name.length > 14 ? 72 : 100, lineHeight: 1, letterSpacing: -5 }}>{asset.name.length > 20 ? `${asset.name.slice(0, 19)}…` : asset.name}</div>
          <div style={{ display: 'flex', fontSize: 34, color: INK2 }}>{asset.symbol}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
          <div style={{ display: 'flex', fontSize: 60, letterSpacing: -2 }}>{formatPrice(asset.price)}</div>
          <div style={{ display: 'flex', fontWeight: 700, fontSize: 60, letterSpacing: -2, color: change === null ? INK3 : change >= 0 ? UP : DOWN }}>
            {change === null ? '24h n/a' : `${formatPercent(change)} 24h`}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24 }}>
        {why ? <Cell label="Why it moved" value={why.short} /> : <Cell label="Reading" value={reading.title} />}
        <Cell label="Trend" value={bias ? `${bias.label} ${bias.score > 0 ? '+' : ''}${bias.score}` : 'No verified history'} color={trendTile} ink={trendTile ? '#071428' : INK} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: INK3 }}>
        <div style={{ display: 'flex' }}>{`${asset.dataSource ?? 'CoinMarketCap'} · ${stamp}`}</div>
        <div style={{ display: 'flex', letterSpacing: 0 }}>whymoving.fun</div>
      </div>
    </div>
  );
}
