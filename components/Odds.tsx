'use client';

import Link from 'next/link';

import { TileHead } from '@/components/ui';
import type { SignalState } from '@/components/useReadings';
import { roundPercent } from '@/lib/format';
import { describeOdds } from '@/lib/odds';
import { ODDS_STUDY } from '@/lib/odds-study';
import type { AssetSnapshot, OddsReading } from '@/types';

/**
 * How often coins that swing like this one, after a week like this one, traded
 * 10% lower or higher within seven days. Counted, not predicted.
 */
export function Odds({ asset, signal }: { asset: AssetSnapshot; signal: SignalState }) {
  return (
    <div>
      <TileHead id="odds-title" title="Odds for the next 7 days" note="What similar coins did after a similar week" />
      <div className="pt-5">{body()}</div>
    </div>
  );

  function body() {
    if (signal.status === 'loading') return <div className="skeleton h-[300px] w-full" role="status" aria-label="Loading odds" />;
    const odds = signal.status === 'done' ? signal.data.odds : null;
    if (!odds) {
      return <p className="max-w-prose text-16 text-ink-2">These are counted for coins with a busy Coinbase market and a full month of daily prices. {asset.symbol} does not have that right now.</p>;
    }
    return <Loaded symbol={asset.symbol} odds={odds} />;
  }
}

function Loaded({ symbol, odds }: { symbol: string; odds: OddsReading }) {
  return (
    <div className="fade">
      <p className="display text-32 text-ink sm:text-44">{describeOdds(odds)}</p>
      <p className="mt-4 text-16 text-ink-2">
        {weekLine(symbol, odds)} Within 7 days of a close like that, this share of cases traded:
      </p>
      <dl className="mt-6 grid grid-cols-2 gap-6">
        <Side label="10% lower" share={odds.drop} usual={odds.usual?.drop} color="neg" />
        <Side label="10% higher" share={odds.rise} usual={odds.usual?.rise} color="pos" />
      </dl>
      <p className="mt-6 text-14 text-ink-3">
        Some weeks did both, some neither. Counted from {odds.cases.toLocaleString('en-US')} cases since {ODDS_STUDY.from.slice(0, 4)}, delisted coins included. It says how far prices tend to travel, not
        which way this one will go.{' '}
        <Link href="/methodology#odds" className="link">
          How this was counted
        </Link>
      </p>
    </div>
  );
}

function weekLine(symbol: string, { week, weekPct }: OddsReading): string {
  const moved = `${symbol} closed the last 7 days at ${roundPercent(weekPct)}`;
  if (week === 'surge') return `${moved}, a surge.`;
  if (week === 'slide') return `${moved}, a steep slide.`;
  return `${moved}.`;
}

function Side({ label, share, usual, color }: { label: string; share: number; usual?: number; color: 'pos' | 'neg' }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-3 text-16 text-ink-2">
        {label}
        {usual === undefined ? null : <span className="block text-14 text-ink-3">{usual}% after an ordinary week</span>}
      </dt>
      <dd>
        <span className={`display num block text-60 ${color === 'neg' ? 'text-neg' : 'text-pos'}`}>{share}%</span>
        <span className="mt-4 block h-3 rounded-full bg-overlay" aria-hidden="true">
          <span className={`block h-full rounded-full ${color === 'neg' ? 'bg-neg' : 'bg-pos'}`} style={{ width: `${share}%` }} />
        </span>
      </dd>
    </div>
  );
}
