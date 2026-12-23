'use client';

import { CoinLogo } from '@/components/CoinLogo';
import { TileChart } from '@/components/TileChart';
import { changeColor, stagger } from '@/components/ui';
import { useStories } from '@/components/useStories';
import { formatPrice, roundPercent } from '@/lib/format';
import { headlinePct } from '@/lib/stories';
import { duration } from '@/lib/why';
import type { Story } from '@/types';

const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const logo = (story: Story) => (story.id === null ? null : `https://s2.coinmarketcap.com/static/img/coins/64x64/${story.id}.png`);

/** Two solid tiles in the colour of their direction, one inverted, the rest quiet. */
const solid = (story: Story) => (story.dayPct < 0 ? 'tile-down' : 'tile-up');
const skin = (story: Story, slot: number, last: boolean) => (slot === 1 || slot === 2 ? solid(story) : last ? 'tile-paper' : '');

const LEAD_BOX = 'min-h-[520px] sm:min-h-[608px] lg:row-span-2';
const SMALL_BOX = 'min-h-[272px] sm:min-h-[296px] lg:col-span-4';

/**
 * The answer, before anyone searches: today's largest moves, each with what
 * the checks in lib/why.ts found. Every tile opens the full dossier.
 */
export function Stories({ onPick }: { onPick: (symbol: string) => void }) {
  const state = useStories();

  if (state.status === 'error') {
    return (
      <section aria-label="Today's moves" className="tile flex min-h-[160px] items-center">
        <p className="text-18 text-ink-2">Today&apos;s moves could not be read just now. Search any coin above and it will be explained on its own.</p>
      </section>
    );
  }

  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-12" role="status" aria-label="Loading today's moves">
        <div className={`tile skeleton sm:col-span-2 lg:col-span-8 ${LEAD_BOX}`} />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`tile skeleton ${SMALL_BOX} ${i === 5 ? 'sm:max-lg:col-span-2' : ''}`} />
        ))}
        {/* The note under the tiles. */}
        <div className="h-[60px] sm:col-span-2 sm:h-10 lg:col-span-12 lg:h-5" />
      </div>
    );
  }

  const { stories, from, asOf } = state.data;
  const [lead, ...rest] = stories;
  const open = (symbol: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onPick(symbol);
  };

  return (
    <section aria-label="Today's moves" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-12">
      <a
        href={`/?q=${encodeURIComponent(lead.symbol)}`}
        onClick={open(lead.symbol)}
        style={stagger(0)}
        className={`tile tile-link enter flex flex-col overflow-hidden !pb-0 sm:col-span-2 ${rest.length ? 'lg:col-span-8' : 'lg:col-span-12'} ${LEAD_BOX}`}
      >
        <Coin story={lead} size={36} />
        <p className={`display num mt-5 text-88 lg:text-132 ${changeColor(headlinePct(lead))}`}>{roundPercent(headlinePct(lead))}</p>
        <h2 className="mt-3 max-w-[24ch] text-24 font-semibold tracking-[-0.025em] sm:text-32">{lead.headline}</h2>
        <p className="mt-3 text-16 text-ink-2 sm:text-18">
          {lead.move ? (
            <>
              In {duration(lead.move.end - lead.move.start)}, from {clock(lead.move.start)} UTC.{lead.move.marketPct === null ? '' : ` The market did ${roundPercent(lead.move.marketPct)}.`} Over 24 hours it is {roundPercent(lead.dayPct)}.
            </>
          ) : (
            'Over 24 hours.'
          )}
        </p>
        <span className="relative -mx-5 mt-6 min-h-[180px] flex-1 sm:-mx-7">
          <TileChart line={lead.line} up={headlinePct(lead) >= 0} className="absolute inset-0 h-full" />
        </span>
      </a>
      {rest.map((story, i) => {
        const last = i === rest.length - 1;
        return (
          <a
            key={story.symbol}
            href={`/?q=${encodeURIComponent(story.symbol)}`}
            onClick={open(story.symbol)}
            style={stagger(i + 1)}
            className={`tile tile-link enter flex flex-col overflow-hidden !pb-0 ${SMALL_BOX} ${skin(story, i + 1, last && rest.length > 2)} ${last && rest.length % 2 ? 'sm:max-lg:col-span-2' : ''}`}
          >
            <Coin story={story} size={30} />
            <p className={`display num mt-3 text-60 ${changeColor(story.dayPct)}`}>
              {roundPercent(story.dayPct)}
              <span className="ml-2 text-16 font-medium tracking-normal text-ink-3">24h</span>
            </p>
            <h2 className="mt-2 max-w-[26ch] text-18 font-semibold leading-6 tracking-[-0.015em]">{story.headline}</h2>
            <span className="relative -mx-5 mt-4 min-h-[72px] flex-1 sm:-mx-7">
              <TileChart line={story.line} up={story.dayPct >= 0} className="absolute inset-0 h-full" />
            </span>
          </a>
        );
      })}
      <p className="text-13 text-ink-3 sm:col-span-2 lg:col-span-12">
        The largest moves among {from} well-known coins, plus Bitcoin. Read from five-minute Coinbase prices at {clock(asOf)} UTC. A match in time is not proof of a cause.
      </p>
    </section>
  );
}

function Coin({ story, size }: { story: Story; size: number }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <CoinLogo url={logo(story)} symbol={story.symbol} size={size} />
      <span className="truncate text-18 font-semibold tracking-[-0.01em]">{story.name}</span>
      <span className="num shrink-0 text-16 text-ink-3">{formatPrice(story.price)}</span>
    </span>
  );
}
