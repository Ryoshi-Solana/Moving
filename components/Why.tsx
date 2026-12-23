import Link from 'next/link';

import { WhyChart } from '@/components/WhyChart';
import type { WhyState } from '@/components/useWhy';
import { changeColor } from '@/components/ui';
import { formatPercent, roundPercent } from '@/lib/format';
import { duration } from '@/lib/why';
import type { AssetSnapshot, WhyMove, WhyReport } from '@/types';

const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const GRADE = { measured: 'Measured', timing: 'Timing only' } as const;

/**
 * The answer to the question on the front page: when the coin moved, what else
 * moved with it, and which checks explain it. See lib/why.ts for the method.
 */
export function Why({ asset, state }: { asset: AssetSnapshot; state: WhyState }) {
  if (state.status === 'loading') {
    return (
      <div aria-busy="true" className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <div className="tile lg:col-span-8">
          <h2 id="why-title" className="display text-32 text-ink-3 sm:text-44">
            Finding the moment it moved
          </h2>
          <div className="skeleton mt-6 h-[520px] w-full" role="status" aria-label="Checking what moved it" />
        </div>
        <div className="tile skeleton min-h-[400px] lg:col-span-4" />
      </div>
    );
  }

  if (state.status !== 'done') {
    return (
      <div className="tile">
        <h2 id="why-title" className="display text-32 text-ink sm:text-44">
          No minute-by-minute record
        </h2>
        <p className="mt-4 max-w-prose text-18 text-ink-2">
          {state.status === 'error' ? 'The price record could not be loaded just now. Try again in a minute.' : `No venue MOVING can check has a recent five-minute record for ${asset.name}.`} Without one there is no honest way to say when it moved or what it moved with. The reading below uses the
          reported 24-hour figures instead.
        </p>
        <Searches asset={asset} move={null} />
      </div>
    );
  }

  const { why } = state;
  const { move } = why;
  const lead = move?.isDistinct ? move.pct : why.dayPct;
  return (
    <div className="fade grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
      <div className="tile lg:col-span-8">
        <p className={`display num flex flex-wrap items-baseline gap-x-3 gap-y-2 text-88 ${changeColor(lead)}`}>
          {roundPercent(lead)}
          <span className="whitespace-nowrap text-18 font-medium tracking-normal text-ink-3">{move?.isDistinct ? `in ${duration(move.end - move.start)}` : 'in 24h'}</span>
        </p>
        <h2 id="why-title" className="display mt-4 text-32 text-ink sm:text-44">
          {why.headline}
        </h2>
        <p className="mt-4 max-w-prose text-18 text-ink-2">{why.summary}</p>
        <div className="mt-8">
          <WhyChart why={why} />
        </div>
        {move ? <MoveFacts move={move} /> : null}
      </div>
      <div className="tile flex flex-col lg:col-span-4">
        <h3 className="text-24 font-bold tracking-[-0.03em] text-ink">What the checks found</h3>
        {why.findings.length > 0 ? (
          <ol className="mt-5 space-y-6">
            {why.findings.map((f) => (
              <li key={f.id}>
                <p className="text-18 font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{f.title}</p>
                <p className="mt-1.5 text-16 text-ink-2">{f.detail}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 text-14">
                  <span className={`rounded-full px-3 py-1 font-medium ${f.grade === 'measured' ? 'bg-accent/15 text-accent' : 'bg-overlay text-ink-2'}`}>{GRADE[f.grade]}</span>
                  {f.source ? (
                    <a href={f.source.url} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-[32px] items-center">
                      {f.source.label}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-5 text-16 text-ink-2">Nothing to explain: the day stayed within {asset.symbol}&apos;s usual noise.</p>
        )}
        <div className="mt-auto pt-6">
          <Searches asset={asset} move={move} />
          {why.checked.length > 0 ? <p className="mt-4 text-14 text-ink-3">Also checked: {why.checked.join('; ')}.</p> : null}
          <p className="mt-3 text-14 text-ink-3">
            {why.venue}, five-minute prices to {clock(why.asOf)} UTC. A match in time is not proof of a cause.{' '}
            <Link href="/methodology#why" className="link">
              How this works
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function MoveFacts({ move }: { move: WhyMove }) {
  const facts: Array<{ label: string; value: string; className?: string }> = [
    { label: move.isDistinct ? 'Main move' : 'Strongest stretch', value: formatPercent(move.pct), className: changeColor(move.pct) },
    { label: 'When, UTC', value: `${clock(move.start)}–${clock(move.end)}` },
    { label: 'How long', value: duration(move.end - move.start) },
    { label: 'Volume', value: move.volume === null ? 'Not enough data' : `${move.volume.toFixed(1)}× rest of day` }
  ];
  return (
    <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {facts.map((f) => (
        <div key={f.label} className="rounded-[16px] bg-raised/60 px-4 py-3">
          <dt className="text-13 text-ink-3">{f.label}</dt>
          <dd className={`num mt-0.5 text-16 font-semibold ${f.className ?? 'text-ink'}`}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Where to read what was said, cut to the hours of the move where the search
 * allows it. Links only: publishers' feeds grant no wider reuse.
 */
function Searches({ asset, move }: { asset: AssetSnapshot; move: WhyReport['move'] }) {
  const window = move?.isDistinct ? { since: move.start - 3600, until: move.end + 1800 } : null;
  const onX = `$${asset.symbol}${window ? ` since_time:${window.since} until_time:${window.until}` : ''}`;
  const links = [
    { label: window ? `Posts on X from ${clock(window.since)} to ${clock(window.until)} UTC` : `Posts on X: $${asset.symbol}`, href: `https://x.com/search?q=${encodeURIComponent(onX)}&f=${window ? 'live' : 'top'}` },
    { label: `Google News: ${asset.name}, last day`, href: `https://news.google.com/search?q=${encodeURIComponent(`"${asset.name}" crypto when:1d`)}&hl=en-US&gl=US&ceid=US:en` }
  ];
  return (
    <div className="no-print mt-4 flex flex-col items-start">
      <p className="text-16 font-semibold text-ink">See what was being said</p>
      {links.map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-[40px] items-center text-16">
          {l.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}
