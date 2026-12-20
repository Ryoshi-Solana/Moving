import { ImageResponse } from 'next/og';

import { analyze } from '@/analysis/engine';
import { sanitizeQuery } from '@/lib/asset-input';
import { historySourceFor } from '@/lib/history';
import { formatPercent, formatPrice } from '@/lib/format';
import { checkRateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { resolveAsset } from '@/services/resolve-asset';
import { getSignal } from '@/services/bias';
import type { AssetSnapshot, DriverTone, SignalResponse } from '@/types';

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
 * A 1200×630 share card for one asset: price, the engine's reading, the bias,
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
  try {
    const query = sanitizeQuery(new URL(request.url).searchParams.get('q'));
    asset = await resolveAsset(query);
    const analysis = analyze(asset);
    reading = { title: analysis.primary.title, tone: analysis.primary.tone };
    const source = historySourceFor(asset);
    if (source && asset.price !== null) {
      signal = await Promise.race([getSignal(source, asset.price), new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]);
    }
  } catch {
    asset = null;
    reading = null;
  }

  const image = asset && reading ? assetCard(asset, reading, signal) : brandCard();
  return new ImageResponse(image, {
    ...SIZE,
    headers: { 'Cache-Control': asset ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'public, max-age=0, s-maxage=60' }
  });
}

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36">
      <defs>
        <linearGradient id="g" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#C4B8FF" />
          <stop offset="1" stopColor="#7B67FF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#g)" />
      <path d="M8 27.5V11l8.5 10.5L27 9" fill="none" stroke="#14102E" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 8.5h8v8" fill="none" stroke="#14102E" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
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
  background: 'radial-gradient(circle at 88% 0%, #2a2358 0%, #0A0A12 55%)',
  color: INK,
  fontFamily: 'Geist'
};

function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Mark size={44} />
      <div style={{ display: 'flex', fontSize: 30, letterSpacing: 6, fontWeight: 600 }}>MOVING</div>
    </div>
  );
}

function brandCard() {
  return (
    <div style={frame}>
      <Brand />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', fontSize: 92, lineHeight: 1.02, letterSpacing: -3 }}>Why is this coin moving?</div>
        <div style={{ display: 'flex', fontSize: 30, color: INK2 }}>The price, the evidence, and what it cannot tell you.</div>
      </div>
      <div style={{ display: 'flex', fontSize: 24, color: INK3, letterSpacing: 3 }}>WHYMOVING.FUN</div>
    </div>
  );
}

function assetCard(asset: AssetSnapshot, reading: { title: string; tone: DriverTone }, signal: SignalResponse | null) {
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
          <div style={{ display: 'flex', fontSize: 76, fontWeight: 600, letterSpacing: -2 }}>{asset.symbol}</div>
          <div style={{ display: 'flex', fontSize: 34, color: INK2 }}>{asset.name.length > 28 ? `${asset.name.slice(0, 27)}…` : asset.name}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
          <div style={{ display: 'flex', fontSize: 64, letterSpacing: -2 }}>{formatPrice(asset.price)}</div>
          <div style={{ display: 'flex', fontSize: 40, color: change === null ? INK3 : change >= 0 ? TONE.positive : TONE.negative }}>
            {change === null ? '24h n/a' : `${formatPercent(change)} 24h`}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 28 }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 8, padding: '22px 26px', borderRadius: 18, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ display: 'flex', fontSize: 20, letterSpacing: 4, color: INK3 }}>READING</div>
          <div style={{ display: 'flex', fontSize: 40, color: TONE[reading.tone] }}>{reading.title}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 8, padding: '22px 26px', borderRadius: 18, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ display: 'flex', fontSize: 20, letterSpacing: 4, color: INK3 }}>BIAS</div>
          <div style={{ display: 'flex', fontSize: 40, color: biasColor }}>{bias ? `${bias.label}  ${bias.score > 0 ? '+' : ''}${bias.score}` : 'No verified history'}</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: INK3 }}>
        <div style={{ display: 'flex' }}>{`${asset.dataSource ?? 'CoinMarketCap'} · ${stamp}`}</div>
        <div style={{ display: 'flex', letterSpacing: 3 }}>WHYMOVING.FUN</div>
      </div>
    </div>
  );
}
