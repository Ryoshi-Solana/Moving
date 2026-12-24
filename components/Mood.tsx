'use client';

import { TileChart } from '@/components/TileChart';
import { changeColor, TileHead } from '@/components/ui';
import { useMood } from '@/components/useMood';
import { roundPercent } from '@/lib/format';
import { ALT_SEASON, describeAltSeason } from '@/lib/mood';
import { ODDS_STUDY } from '@/lib/odds-study';
import type { AltSeason, FearGreed } from '@/types';

const BOX = 'tile flex min-h-[360px] flex-col';
const record = ODDS_STUDY.fearGreed;

/** How the crowd feels, and who leads: Bitcoin or the rest. */
export function Mood() {
  const state = useMood();
  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2" role="status" aria-label="Loading market mood">
        {[0, 1].map((i) => (
          <div key={i} className={`${BOX} skeleton`} />
        ))}
      </div>
    );
  }
  const { fearGreed = null, altSeason = null } = state.status === 'done' ? state.data : {};
  return (
    <section id="mood" aria-label="Market mood" className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
      {fearGreed ? <Fear reading={fearGreed} /> : <Missing title="Fear & Greed" />}
      {altSeason ? <Season season={altSeason} /> : <Missing title="Alt season" />}
    </section>
  );
}

function Missing({ title }: { title: string }) {
  return (
    <div className={BOX}>
      <h2 className="text-24 font-bold tracking-[-0.03em] text-ink">{title}</h2>
      <p className="mt-4 text-16 text-ink-2">This could not be read just now. Try again in a few minutes.</p>
    </div>
  );
}

function Fear({ reading }: { reading: FearGreed }) {
  const past = (record.labels as Record<string, { up: number; spells: number; before: number | null; since: number | null } | undefined>)[reading.label];
  // A record that points one way before 2024 and the other way after is no record.
  const flipped = !!past && past.before !== null && past.since !== null && Math.min(Math.abs(past.before - record.any), Math.abs(past.since - record.any)) >= 4 && past.before > record.any !== past.since > record.any;
  const skin = reading.label === 'Extreme Fear' ? 'tile-down' : reading.label === 'Extreme Greed' ? 'tile-up' : '';
  return (
    <div className={`${BOX} overflow-hidden !pb-0 ${skin}`}>
      <TileHead id="fear-title" title="Fear & Greed" />
      <p className="mt-5 flex flex-wrap items-baseline gap-x-3">
        <span className="display num text-88 text-ink">{reading.value}</span>
        <span className="text-24 font-semibold tracking-[-0.02em] text-ink">{reading.label}</span>
      </p>
      {past ? (
        <p className="mt-3 text-16 text-ink-2">
          Bitcoin was higher {record.days} days after such readings {past.up}% of the time, against {record.any}% after any day{flipped ? `, but the pattern reversed after 2023 (${past.since}%)` : ''}. That is only {past.spells} separate months, so treat it as a hint.
        </p>
      ) : null}
      <p className="mt-3 text-13 text-ink-3">
        0 is fear, 100 is greed.{reading.weekAgo === null ? '' : ` A week ago: ${reading.weekAgo}.`} Index by{' '}
        <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noreferrer noopener" className="link underline">
          alternative.me
        </a>
      </p>
      <span className="relative -mx-5 mt-4 min-h-[64px] flex-1 sm:-mx-7">
        <TileChart line={reading.line} up={reading.value >= 50} className="absolute inset-0 h-full" />
      </span>
    </div>
  );
}

function Season({ season }: { season: AltSeason }) {
  const { ahead, of, days, best } = season;
  return (
    <div className={BOX}>
      <TileHead id="season-title" title="Alt season" />
      <p className="mt-5 flex flex-wrap items-baseline gap-x-3">
        <span className="display num text-88 text-ink">{ahead}</span>
        <span className="text-18 font-medium text-ink-2">of {of} beat Bitcoin</span>
      </p>
      <p className="mt-3 text-24 font-semibold tracking-[-0.02em] text-ink">{describeAltSeason(season)}</p>
      <div className="relative mt-5 h-4 rounded-full bg-overlay" aria-hidden="true">
        <span className="block h-full rounded-full bg-pos" style={{ width: `${(ahead / of) * 100}%` }} />
        <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${ALT_SEASON * 100}%` }} />
      </div>
      <p className="mt-3 text-14 text-ink-3">The mark is {ALT_SEASON * 100}%, where people start calling it alt season.</p>
      <p className="mt-auto pt-5 text-16 text-ink-2">
        Over the last {days} days, among today&apos;s most traded coins.
        {best ? (
          <>
            {' '}
            The best was {best.symbol}, <span className={`num font-semibold ${changeColor(best.pct)}`}>{roundPercent(best.pct)}</span>.
          </>
        ) : null}
      </p>
    </div>
  );
}
