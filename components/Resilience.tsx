'use client';

import Link from 'next/link';

import { RecordBars, ResilienceStrip } from '@/components/ResilienceStrip';
import { SectionHead } from '@/components/ui';
import type { ResilienceState, SignalState } from '@/components/useReadings';
import { formatPercent } from '@/lib/format';
import { BAND_LABEL, describeSize, placeInGroup, timesNormal } from '@/lib/resilience';
import { RESILIENCE_STUDY } from '@/lib/resilience-study';
import type { AssetSnapshot, ResilienceBand, ResilienceBoard } from '@/types';

const { chosenOn, checkedOn } = RESILIENCE_STUDY;

/** What the record says about coins in each part of the group. */
const RECORD: Record<ResilienceBand, { text: string; rows: Array<{ label: string; value: number }> }> = {
  calm: {
    text: 'How often the calmest fifth beat the median coin over the next 7 days, since 2024:',
    rows: [
      { label: 'All weeks', value: checkedOn.calmBeats },
      { label: 'Weeks when most coins fell', value: checkedOn.calmWhenFell },
      { label: 'Weeks when most coins rose', value: checkedOn.calmWhenRose }
    ]
  },
  middle: {
    text: 'Only the two ends have a record. Over the next 7 days, since 2024:',
    rows: [
      { label: 'Calmest fifth beat the median coin', value: checkedOn.calmBeats },
      { label: 'Wildest fifth trailed the median coin', value: checkedOn.wildLags }
    ]
  },
  wild: {
    text: 'How often the wildest fifth trailed the median coin over the next 7 days:',
    rows: [
      { label: 'Since 2024', value: checkedOn.wildLags },
      { label: '2017 to 2023', value: chosenOn.wildLags }
    ]
  }
};

const CAVEAT: Record<ResilienceBand, string> = {
  calm: `Calm is relative: a calm coin still falls when the market does, usually by less. The average gain was small, ${formatPercent(checkedOn.calmExcessPerWeek)} a week before costs, and the pattern was weaker before 2024 (${chosenOn.calmBeats}%).`,
  middle: 'A coin in the middle has no lean either way on this measure.',
  wild: 'Wild coins also have the largest rallies. The record says they trailed more often than not, not that this one will.'
};

/**
 * Resilience: how calm this coin has been against the most traded coins, how
 * today's move compares with a normal day, and what calm and wild coins have
 * done next. The one reading that held up on data it was not chosen on.
 */
export function Resilience({ asset, signal, group, member }: { asset: AssetSnapshot; member: string | null; signal: SignalState; group: ResilienceState }) {
  return (
    <div>
      <SectionHead id="resilience-title" index="04" title="Resilience" aside="How calm this coin is next to the most traded coins" />
      <div className="pt-6">{body()}</div>
    </div>
  );

  function body() {
    if (signal.status === 'loading' || group.status === 'loading') return <div className="skeleton h-[640px] w-full sm:h-[480px] lg:h-[360px]" role="status" aria-label="Loading resilience" />;
    const volatility = signal.status === 'done' ? signal.data.volatility : null;
    if (volatility === null) return <p className="max-w-prose text-16 text-ink-2">This needs 30 days of verified daily history, which this asset does not have right now.</p>;
    if (!group.board) return <p className="max-w-prose text-16 text-ink-2">The comparison group could not be loaded just now. The rest of the dossier is unaffected.</p>;
    return <Loaded asset={asset} member={member} volatility={volatility} board={group.board} />;
  }
}

function Loaded({ asset, member, volatility, board }: { asset: AssetSnapshot; member: string | null; volatility: number; board: ResilienceBoard }) {
  const place = placeInGroup(member, volatility, board);
  const times = timesNormal(asset.percentChange24h, volatility);
  const record = RECORD[place.band];
  return (
    <div className="fade grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
      <div className="min-w-0 lg:col-span-5">
        <p className="display text-44 text-ink sm:text-60">{BAND_LABEL[place.band]}</p>
        <p className="mt-4 max-w-[44ch] text-16 text-ink-2">
          {asset.symbol} swings less than <span className="num text-ink">{place.wilder}</span> of the {place.others} {place.inGroup ? 'other ' : ''}most traded coins. A normal day moves it about{' '}
          <span className="num text-ink">±{(volatility * 100).toFixed(1)}%</span>.
        </p>
        {times !== null ? (
          <p className="mt-4 max-w-[44ch] text-16 text-ink-2">
            The last 24 hours moved it <span className="num text-ink">{formatPercent(asset.percentChange24h)}</span>, which is <span className="num text-ink">{times.toFixed(1)}×</span> that size:{' '}
            {describeSize(times)}.
          </p>
        ) : null}
        {place.inGroup ? null : (
          <p className="mt-4 max-w-[44ch] border-l-2 border-caution pl-4 text-14 text-ink-2">
            {asset.symbol} is not one of these {board.coins.length} coins, so the record beside this was measured on a different kind of coin. Read it with care.
          </p>
        )}
      </div>
      <div className="min-w-0 lg:col-span-7">
        <ResilienceStrip board={board} mark={{ symbol: asset.symbol, volatility, member }} />
        <p className="mb-4 mt-8 text-14 text-ink">{record.text}</p>
        <RecordBars rows={record.rows} />
        <p className="mt-6 max-w-prose text-13 text-ink-3">
          The line marks 50%, what chance alone would give. {CAVEAT[place.band]}{' '}
          <Link href="/methodology#resilience" className="link">
            How this was tested
          </Link>
        </p>
      </div>
    </div>
  );
}
