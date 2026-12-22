import Link from 'next/link';

import { WhyChart } from '@/components/WhyChart';
import type { WhyState } from '@/components/useWhy';
import { changeColor } from '@/components/ui';
import { formatPercent } from '@/lib/format';
import { duration } from '@/lib/why';
import type { AssetSnapshot, WhyMove, WhyReport } from '@/types';

const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const GRADE = { measured: 'Measured', timing: 'Timing only' } as const;

/**
 * The answer to the question on the front page: when the coin moved, what else
 * moved with it, and which checks explain it. See lib/why.ts for the method.
 */
export function Why({ asset, state }: { asset: AssetSnapshot; state: WhyState }) {
  const title = (text: string, className = 'text-ink') => (
    <>
      <p className="over">01 · Why it moved</p>
      <h2 id="why-title" className={`display mt-4 text-44 sm:text-60 ${className}`}>
        {text}
      </h2>
    </>
  );

  if (state.status === 'loading') {
    return (
      <div aria-busy="true">
        {title('Finding the moment it moved', 'text-ink-3')}
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8" role="status" aria-label="Checking what moved it">
          <div className="skeleton h-[290px] w-full sm:h-[350px] lg:col-span-7" />
          <div className="skeleton h-[290px] w-full sm:h-[350px] lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (state.status !== 'done') {
    return (
      <>
        {title('No minute-by-minute record')}
        <p className="mt-6 max-w-prose text-16 text-ink-2">
          {state.status === 'error' ? 'The price record could not be loaded just now. Try again in a minute.' : `No venue MOVING can check has a recent five-minute record for ${asset.name}.`} Without one there is no honest way to say when it moved or what it moved with. The reading below uses the
          reported 24-hour figures instead.
        </p>
        <Searches asset={asset} move={null} />
      </>
    );
  }

  const { why } = state;
  const { move } = why;
  return (
    <div className="fade">
      {title(why.headline)}
      <p className="mt-6 max-w-prose text-18 text-ink">{why.summary}</p>
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-7">
          <WhyChart why={why} />
          {move ? <MoveFacts move={move} /> : null}
        </div>
        <div className="min-w-0 lg:col-span-5">
          <h3 className="over border-b border-line pb-3">What the checks found</h3>
          {why.findings.length > 0 ? (
            <ol>
              {why.findings.map((f) => (
                <li key={f.id} className="border-b border-line py-4">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="min-w-0 text-16 font-medium text-ink [overflow-wrap:anywhere]">{f.title}</span>
                    <span className={`text-12 ${f.grade === 'measured' ? 'text-accent' : 'text-caution'}`}>{GRADE[f.grade]}</span>
                  </p>
                  <p className="mt-1.5 text-14 text-ink-2">{f.detail}</p>
                  {f.source ? (
                    <a href={f.source.url} target="_blank" rel="noreferrer noopener" className="link mt-1 inline-flex min-h-[32px] items-center text-13">
                      {f.source.label}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="border-b border-line py-4 text-14 text-ink-2">Nothing to explain: the day stayed within {asset.symbol}&apos;s usual noise.</p>
          )}
          {why.checked.length > 0 ? <p className="mt-4 text-13 text-ink-3">Also checked: {why.checked.join('; ')}.</p> : null}
          <p className="mt-3 text-13 text-ink-3">
            {why.venue}, five-minute prices to {clock(why.asOf)} UTC. A match in time is not proof of a cause.{' '}
            <Link href="/methodology#why" className="link">
              How this works
            </Link>
          </p>
        </div>
      </div>
      <Searches asset={asset} move={move} />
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
    <dl className="mt-6 grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-4">
      {facts.map((f) => (
        <div key={f.label} className="bg-canvas py-3 pr-3 even:pl-4 sm:[&:not(:first-child)]:pl-4">
          <dt className="text-13 text-ink-3">{f.label}</dt>
          <dd className={`num mt-1 text-14 ${f.className ?? 'text-ink'}`}>{f.value}</dd>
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
    <div className="no-print mt-8 flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-line pt-5">
      <p className="text-14 text-ink-2">See what was being said:</p>
      {links.map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-[32px] items-center text-14">
          {l.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}
