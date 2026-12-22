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
import type { AssetSnapshot, DriverTone, SignalResponse, WhyReport } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CARD_LIMIT_PER_MINUTE = 20;
const SIZE = { width: 1200, height: 630 };

const INK = '#F3F2F8';
const INK2 = '#B9B8CB';
const INK3 = '#9392A8';
const TONE: Record<DriverTone, string> = { positive: '#45D68F', negative: '#F2707A', caution: '#E9B44C', neutral: INK };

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
  let reading: { title: string; tone: DriverTone } | null = null;
  let signal: SignalResponse | null = null;
  let why: WhyReport | null = null;
  try {
    const query = sanitizeQuery(new URL(request.url).searchParams.get('q'));
    asset = await resolveAsset(query);
    const analysis = analyze(asset);
    reading = { title: analysis.primary.title, tone: analysis.primary.tone };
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
let fonts: Promise<Array<{ name: string; data: Buffer; weight: 400; style: 'normal' | 'italic' }>> | null = null;
function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/Geist-Regular.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/InstrumentSerif-Regular.ttf')),
    readFile(join(process.cwd(), 'assets/fonts/InstrumentSerif-Italic.ttf'))
  ]).then(([geist, serif, italic]) => [
    { name: 'Geist', data: geist, weight: 400, style: 'normal' },
    { name: 'Serif', data: serif, weight: 400, style: 'normal' },
    { name: 'Serif', data: italic, weight: 400, style: 'italic' }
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
  background: 'radial-gradient(circle at 88% 0%, #12233d 0%, #0A0A12 55%)',
  color: INK,
  fontFamily: 'Geist'
};

function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Mark size={44} />
      <div style={{ display: 'flex', fontSize: 30, letterSpacing: 6 }}>MOVING</div>
    </div>
  );
}

function brandCard() {
  return (
    <div style={frame}>
      <Brand />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', fontFamily: 'Serif', fontSize: 132, lineHeight: 1, letterSpacing: -3 }}>
          Why is this coin<span style={{ fontStyle: 'italic', color: '#8CC4FC', marginLeft: 30 }}>moving?</span>
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: INK2 }}>The price, the evidence, and what it cannot tell you.</div>
      </div>
      <div style={{ display: 'flex', fontSize: 24, color: INK3, letterSpacing: 3 }}>WHYMOVING.FUN</div>
    </div>
  );
}

function Cell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 4, padding: '20px 26px', borderRadius: 14, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
      <div style={{ display: 'flex', fontSize: 18, letterSpacing: 4, color: INK3 }}>{label}</div>
      <div style={{ display: 'flex', fontFamily: 'Serif', fontSize: value.length > 24 ? 40 : 48, lineHeight: 1.1, color }}>{value}</div>
    </div>
  );
}

function assetCard(asset: AssetSnapshot, reading: { title: string; tone: DriverTone }, signal: SignalResponse | null, why: WhyReport | null) {
  const change = asset.percentChange24h;
  const bias = signal?.status === 'ok' ? signal.reading : null;
  const biasColor = !bias ? INK3 : bias.score >= 15 ? TONE.positive : bias.score <= -15 ? TONE.negative : INK;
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
          <div style={{ display: 'flex', fontFamily: 'Serif', fontSize: 104, lineHeight: 1, letterSpacing: -2 }}>{asset.name.length > 20 ? `${asset.name.slice(0, 19)}…` : asset.name}</div>
          <div style={{ display: 'flex', fontSize: 34, color: INK2 }}>{asset.symbol}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
          <div style={{ display: 'flex', fontSize: 64, letterSpacing: -2 }}>{formatPrice(asset.price)}</div>
          <div style={{ display: 'flex', fontSize: 40, color: change === null ? INK3 : change >= 0 ? TONE.positive : TONE.negative }}>
            {change === null ? '24h n/a' : `${formatPercent(change)} 24h`}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 24 }}>
        {why ? <Cell label="WHY IT MOVED" value={why.short} color={INK} /> : <Cell label="READING" value={reading.title} color={TONE[reading.tone]} />}
        <Cell label="TREND" value={bias ? `${bias.label} ${bias.score > 0 ? '+' : ''}${bias.score}` : 'No verified history'} color={biasColor} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: INK3 }}>
        <div style={{ display: 'flex' }}>{`${asset.dataSource ?? 'CoinMarketCap'} · ${stamp}`}</div>
        <div style={{ display: 'flex', letterSpacing: 3 }}>WHYMOVING.FUN</div>
      </div>
    </div>
  );
}
