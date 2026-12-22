import Link from 'next/link';

import { ScoreBar } from '@/components/ScoreBar';
import { Sparkline } from '@/components/Sparkline';
import { changeColor } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { BENCHMARKS, breadth, rankByScore, type BoardRow } from '@/lib/market-board';
import type { BiasSide } from '@/types';
import type { Board } from '@/services/board';

const SIDE_TEXT: Record<BiasSide, string> = { bullish: 'text-pos', neutral: 'text-ink-2', bearish: 'text-neg' };
const SIDE_FILL: Record<BiasSide, string> = { bullish: 'bg-pos', neutral: 'bg-ink-3', bearish: 'bg-neg' };
const SIDE_WORD: Record<BiasSide, string> = { bullish: 'up', neutral: 'no trend', bearish: 'down' };

const day = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dossier = (symbol: string) => `/?q=${encodeURIComponent(symbol)}`;
const signed = (score: number) => `${score > 0 ? '+' : ''}${score}`;

export function MarketBoard({ board }: { board: Board }) {
  const rows = rankByScore(board.rows);
  const benchmarks = BENCHMARKS.map((s) => rows.find((r) => r.symbol === s)).filter((r): r is BoardRow => r !== undefined);
  const counts = breadth(rows);
  const flipped = rows.filter((r) => r.flipped !== null).sort((a, b) => b.flipped!.t - a.flipped!.t);

  if (rows.length === 0) {
    return <p className="mt-10 max-w-prose text-16 text-ink-2">Daily history could not be loaded just now, so there is no board to show. Try again in a few minutes.</p>;
  }

  return (
    <>
      {benchmarks.length ? (
        <section className="mt-12" aria-labelledby="bench-title">
          <h2 id="bench-title" className="over">
            Benchmarks
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {benchmarks.map((r) => (
              <article key={r.symbol} className="panel p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-16 font-medium text-ink">
                      <Link href={dossier(r.symbol)} className="link">
                        {r.name}
                      </Link>
                    </h3>
                    <p className="num mt-1 text-14 text-ink-2">{formatPrice(r.price)}</p>
                    <p className="num mt-1 flex flex-wrap gap-x-3 text-13 text-ink-3">
                      <span className="whitespace-nowrap">
                        <span className={changeColor(r.change7d)}>{formatPercent(r.change7d)}</span> 7d
                      </span>
                      <span className="whitespace-nowrap">
                        <span className={changeColor(r.change30d)}>{formatPercent(r.change30d)}</span> 30d
                      </span>
                    </p>
                  </div>
                  <Sparkline values={r.closes} />
                </div>
                <p className={`display mt-6 text-44 ${SIDE_TEXT[r.side]}`}>{r.label}</p>
                <ScoreBar score={r.score} />
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-12" aria-labelledby="breadth-title">
        <h2 id="breadth-title" className="over">
          Breadth across {rows.length} coins
        </h2>
        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          {(['bullish', 'neutral', 'bearish'] as BiasSide[]).map((s) =>
            counts[s] ? <span key={s} className={SIDE_FILL[s]} style={{ flexGrow: counts[s] }} /> : null
          )}
        </div>
        <p className="mt-3 text-14 text-ink-2">
          <span className="num text-pos">{counts.bullish}</span> trending up, <span className="num text-ink">{counts.neutral}</span> with no clear trend,{' '}
          <span className="num text-neg">{counts.bearish}</span> trending down.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="flip-title">
        <h2 id="flip-title" className="over">
          Changed side in the last 7 days
        </h2>
        {flipped.length ? (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {flipped.map((r) => (
              <li key={r.symbol} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-14">
                <Link href={dossier(r.symbol)} className="link font-medium">
                  {r.symbol}
                </Link>
                <span className="text-ink-2">
                  went from {SIDE_WORD[r.flipped!.from]} to <span className={SIDE_TEXT[r.side]}>{SIDE_WORD[r.side]}</span>
                </span>
                <span className="num ml-auto text-13 text-ink-3">{day(r.flipped!.t)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-14 text-ink-2">No coin on the board changed side this week.</p>
        )}
      </section>

      <section className="mt-12" aria-labelledby="board-title">
        <h2 id="board-title" className="over">
          All coins, strongest uptrend first
        </h2>
        <table className="mt-4 w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over py-3 font-normal">Coin</th>
              <th scope="col" className="over py-3 font-normal">Trend</th>
              <th scope="col" className="over hidden py-3 text-right font-normal md:table-cell">Price</th>
              <th scope="col" className="over py-3 text-right font-normal">7d</th>
              <th scope="col" className="over hidden py-3 text-right font-normal sm:table-cell">30d</th>
              <th scope="col" className="over hidden py-3 pl-6 text-right font-normal lg:table-cell">Last 30 days</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.symbol}>
                <th scope="row" className="py-1 pr-3 font-normal">
                  <Link href={dossier(r.symbol)} className="link flex min-h-[44px] flex-col justify-center">
                    <span className="text-14 font-medium">{r.symbol}</span>
                    <span className="hidden text-12 text-ink-3 sm:block">{r.name}</span>
                  </Link>
                </th>
                <td className="py-3 pr-3 text-14">
                  <span className={SIDE_TEXT[r.side]}>{r.label}</span>
                  <span className="num ml-2 text-12 text-ink-3">{signed(r.score)}</span>
                </td>
                <td className="num hidden py-3 text-right text-14 text-ink md:table-cell">{formatPrice(r.price)}</td>
                <td className={`num py-3 text-right text-14 ${changeColor(r.change7d)}`}>{formatPercent(r.change7d)}</td>
                <td className={`num hidden py-3 text-right text-14 sm:table-cell ${changeColor(r.change30d)}`}>{formatPercent(r.change30d)}</td>
                <td className="hidden py-3 pl-6 lg:table-cell">
                  <span className="flex justify-end">
                    <Sparkline values={r.closes} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="mt-8 max-w-prose text-13 text-ink-3">
        {board.missing.length ? `No usable history right now for ${board.missing.join(', ')}. ` : ''}
        Daily candles from Coinbase Exchange, read at {new Date(board.fetchedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC and
        refreshed every 15 minutes. Today&apos;s candle is still forming, so a reading can change before the day closes.
      </p>
    </>
  );
}
