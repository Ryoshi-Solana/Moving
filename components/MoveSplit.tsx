'use client';

import Link from 'next/link';

import type { ResilienceState, SignalState } from '@/components/useReadings';
import { changeColor, TileHead } from '@/components/ui';
import { formatPercent } from '@/lib/format';
import { LINK_DAYS, LINK_MIN_R2, MARKET_MIN_COINS, describeSplit, linkTo, marketReturns, median, splitMove, type MoveSource } from '@/lib/market-link';
import { LINK_STUDY } from '@/lib/link-study';
import type { AssetSnapshot } from '@/types';

const HEADLINE: Record<MoveSource, (symbol: string) => string> = {
  small: () => 'A small move either way',
  market: () => 'Mostly the market',
  own: (s) => `Mostly ${s} itself`,
  against: (s) => `${s} is pulling against the market`,
  both: (s) => `Part market, part ${s}`
};

/**
 * How much of today's move goes with the market. An estimate from how the coin
 * has moved with the other most traded coins, not a proven cause.
 */
export function MoveSplit({ asset, signal, group, member }: { asset: AssetSnapshot; member: string | null; signal: SignalState; group: ResilienceState }) {
  const shell = (body: React.ReactNode) => (
    <>
      <TileHead id="split-title" title={`Market or ${asset.symbol}?`} />
      {body}
    </>
  );
  if (signal.status === 'loading' || group.status === 'loading') return shell(<div className="skeleton mt-4 h-[340px] w-full" role="status" aria-label="Loading the market split" />);

  const change = asset.percentChange24h;
  const board = group.status === 'done' ? group.board : null;
  const others = board ? board.coins.filter((c) => c.symbol !== member) : [];
  const changes = others.flatMap((c) => (c.change24h === null ? [] : [c.change24h]));
  const market = changes.length >= MARKET_MIN_COINS ? median(changes) : null;
  const link = signal.status === 'done' && board ? linkTo(signal.data.returns, marketReturns(others.map((c) => c.returns))) : null;

  if (change === null || market === null || !link) {
    return shell(<p className="mt-3 max-w-prose text-16 text-ink-2">This needs about two months of verified daily history and a current market reading, which are not both available for {asset.symbol}.</p>);
  }
  const marketNote = (
    <>
      The typical coin among the most traded is <span className={`num ${changeColor(market)}`}>{formatPercent(market)}</span> over 24 hours.
    </>
  );
  if (link.r2 < LINK_MIN_R2 || link.beta <= 0) {
    return shell(
      <div className="fade">
        <p className="display mt-4 text-32 text-ink">It has not been following the market</p>
        <p className="mt-3 max-w-prose text-16 text-ink-2">
          {marketNote} Over the last {LINK_DAYS} days that explained only <span className="num">{Math.round(link.r2 * 100)}%</span> of {asset.symbol}&apos;s daily swings, too little to split this move honestly.
        </p>
      </div>
    );
  }

  const split = splitMove(change, market, link);
  const scale = Math.max(Math.abs(split.market), Math.abs(split.own), Math.abs(change), 0.01);
  const rows = [
    { label: 'Goes with the market', value: split.market },
    { label: `${asset.symbol}'s own`, value: split.own },
    { label: 'The whole move', value: change }
  ];
  return shell(
    <div className="fade">
      <div className="min-w-0">
        <p className="display mt-4 text-32 text-ink">{HEADLINE[describeSplit(change, split)](asset.symbol)}</p>
        <p className="mt-3 text-16 text-ink-2">
          {marketNote} On a day like that {asset.symbol} has usually moved about <span className="num">{link.beta.toFixed(1)}×</span> as far.
        </p>
      </div>
      <dl className="mt-6 min-w-0">
        {rows.map((r, i) => (
          <div key={r.label} className={`py-3 ${i === 2 ? 'mt-1 border-t border-line-strong pt-4' : ''}`}>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-16 text-ink-2">{r.label}</dt>
              <dd className={`num text-18 font-semibold ${changeColor(r.value)}`}>{formatPercent(r.value)}</dd>
            </div>
            <div className="relative mt-2 h-3 rounded-full bg-raised" aria-hidden="true">
              <span className={`absolute inset-y-0 rounded-full ${r.value < 0 ? 'bg-neg' : 'bg-pos'}`} style={{ width: `${(Math.abs(r.value) / scale) * 50}%`, [r.value < 0 ? 'right' : 'left']: '50%' }} />
              <span className="absolute -inset-y-1 left-1/2 w-px bg-ink-3" />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-14 text-ink-3">
        An estimate from the last {link.days} days, not proof of a cause. The market explained <span className="num">{Math.round(link.r2 * 100)}%</span> of {asset.symbol}&apos;s swings in that time. On past days since 2024, splits like this accounted
        for about <span className="num">{Math.round(LINK_STUDY.recent.explainedWhenSplit)}%</span> of the variation in daily moves.{' '}
        <Link href="/methodology#split" className="link">
          How this is worked out
        </Link>
      </p>
    </div>
  );
}
