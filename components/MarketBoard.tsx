import Link from 'next/link';

import { ScoreBar } from '@/components/ScoreBar';
import { Sparkline } from '@/components/Sparkline';
import { changeColor, TileHead } from '@/components/ui';
import { formatPercent, formatPrice } from '@/lib/format';
import { BENCHMARKS, breadth, rankByScore, type BoardRow } from '@/lib/market-board';
import type { BiasSide } from '@/types';
import type { Board } from '@/services/board';

const SIDE_TEXT: Record<BiasSide, string> = { bullish: 'text-pos', neutral: 'text-ink', bearish: 'text-neg' };
const SIDE_FILL: Record<BiasSide, string> = { bullish: 'bg-pos', neutral: 'bg-ink-3', bearish: 'bg-neg' };
const SIDE_WORD: Record<BiasSide, string> = { bullish: 'up', neutral: 'no trend', bearish: 'down' };

const FLIPS_SHOWN = 5;

const day = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dossier = (symbol: string) => `/?q=${encodeURIComponent(symbol)}`;
const signed = (score: number) => `${score > 0 ? '+' : ''}${score}`;

export function MarketBoard({ board }: { board: Board }) {
  const rows = rankByScore(board.rows);
  const benchmarks = BENCHMARKS.map((s) => rows.find((r) => r.symbol === s)).filter((r): r is BoardRow => r !== undefined);
  const counts = breadth(rows);
  const flipped = rows.filter((r) => r.flipped !== null).sort((a, b) => b.flipped!.t - a.flipped!.t);

  if (rows.length === 0) {
    return <p className="tile text-18 text-ink-2">Daily history could not be loaded just now, so there is no board to show. Try again in a few minutes.</p>;
  }

  return (
    <>
      {benchmarks.length ? (
        <section aria-labelledby="bench-title">
          <h2 id="bench-title" className="sr-only">
            Benchmarks
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {benchmarks.map((r) => (
              <article key={r.symbol} className={`tile ${r.side === 'bullish' ? 'tile-up' : r.side === 'bearish' ? 'tile-down' : ''}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-24 font-bold tracking-[-0.03em] text-ink">
                      <Link href={dossier(r.symbol)} className="link">
                        {r.name}
                      </Link>
                    </h3>
                    <p className="num mt-1 text-18 text-ink-2">{formatPrice(r.price)}</p>
                    <p className="num mt-1 flex flex-wrap gap-x-3 text-14 text-ink-3">
                      <span className="whitespace-nowrap">
                        <span className={changeColor(r.change7d)}>{formatPercent(r.change7d)}</span> 7d
                      </span>
                      <span className="whitespace-nowrap">
                        <span className={changeColor(r.change30d)}>{formatPercent(r.change30d)}</span> 30d
                      </span>
                    </p>
                  </div>
                  <Sparkline values={r.closes} width={150} height={56} />
                </div>
                <p className={`display mt-8 text-44 sm:text-60 ${SIDE_TEXT[r.side]}`}>{r.label}</p>
                <ScoreBar score={r.score} />
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
        <section className="tile" aria-labelledby="breadth-title">
          <TileHead id="breadth-title" title={`Which way ${rows.length} coins lean`} />
          <p className="display num mt-6 text-60 text-ink">
            {counts.bullish}
            <span className="ml-2 text-18 font-medium tracking-normal text-ink-2">trending up</span>
          </p>
          <div className="mt-5 flex h-4 gap-1" aria-hidden="true">
            {(['bullish', 'neutral', 'bearish'] as BiasSide[]).map((s) =>
              counts[s] ? <span key={s} className={`rounded-full ${SIDE_FILL[s]}`} style={{ flexGrow: counts[s] }} /> : null
            )}
          </div>
          <p className="mt-4 text-16 text-ink-2">
            <span className="num font-semibold text-ink">{counts.neutral}</span> with no clear trend, <span className="num font-semibold text-neg">{counts.bearish}</span> trending down.
          </p>
        </section>

        <section className="tile" aria-labelledby="flip-title">
          <TileHead id="flip-title" title="Changed side this week" />
          {flipped.length ? (
            <>
            <ul className="mt-4 divide-y divide-line">
              {flipped.slice(0, FLIPS_SHOWN).map((r) => (
                <li key={r.symbol} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-16">
                  <Link href={dossier(r.symbol)} className="link font-semibold">
                    {r.symbol}
                  </Link>
                  <span className="text-ink-2">
                    went from {SIDE_WORD[r.flipped!.from]} to <span className={SIDE_TEXT[r.side]}>{SIDE_WORD[r.side]}</span>
                  </span>
                  <span className="num ml-auto text-14 text-ink-3">{day(r.flipped!.t)}</span>
                </li>
              ))}
            </ul>
            {flipped.length > FLIPS_SHOWN ? <p className="mt-2 text-14 text-ink-3">Earlier this week: {flipped.slice(FLIPS_SHOWN).map((r) => r.symbol).join(', ')}.</p> : null}
            </>
          ) : (
            <p className="mt-4 text-16 text-ink-2">No coin on the board changed side this week.</p>
          )}
        </section>
      </div>

      <section className="tile" aria-labelledby="board-title">
        <TileHead id="board-title" title="Every coin on the board" note="Strongest uptrend first" />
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
                    <span className="text-16 font-semibold">{r.symbol}</span>
                    <span className="hidden text-12 text-ink-3 sm:block">{r.name}</span>
                  </Link>
                </th>
                <td className="py-3 pr-3 text-14 sm:text-16">
                  <span className={SIDE_TEXT[r.side]}>{r.label}</span>
                  <span className="num ml-2 text-12 text-ink-3">{signed(r.score)}</span>
                </td>
                <td className="num hidden py-3 text-right text-16 text-ink md:table-cell">{formatPrice(r.price)}</td>
                <td className={`num py-3 text-right text-14 sm:text-16 ${changeColor(r.change7d)}`}>{formatPercent(r.change7d)}</td>
                <td className={`num hidden py-3 text-right text-16 sm:table-cell ${changeColor(r.change30d)}`}>{formatPercent(r.change30d)}</td>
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

      <p className="max-w-prose px-1 text-14 text-ink-3">
        {board.missing.length ? `No usable history right now for ${board.missing.join(', ')}. ` : ''}
        Daily candles from Coinbase Exchange, read at {new Date(board.fetchedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC and
        refreshed every 15 minutes. Today&apos;s candle is still forming, so a reading can change before the day closes.
      </p>
    </>
  );
}
