/**
 * Long-window study behind the odds and the Fear & Greed record.
 *
 *   node --experimental-strip-types scripts/study-odds.ts [cache-dir]
 *
 * Takes every Coinbase USD pair, delisted ones included, on every seventh day,
 * groups it with the same oddsCase() the site uses, and counts how often the
 * next seven days traded 10% below and above that close. The groups were set on
 * days up to the end of 2023; the days after are the check. Then does the same
 * for Bitcoin after each Fear & Greed label. Writes lib/odds-study.ts. The first
 * run downloads about 480 coins and takes several minutes. Not a test.
 */
import { writeFileSync } from 'node:fs';

import { ODDS_DAYS, ODDS_MOVE, VOL_STEPS, oddsCase } from '../lib/odds.ts';
import { dailyVolatility } from '../lib/resilience.ts';
import { DAY, download, load } from './coinbase-history.ts';
import type { OddsWeek } from '../types/index.ts';

const SPLIT = Date.UTC(2024, 0, 1) / 1000;
/** A group needs this many cases, from this many different weeks, in both periods. */
const MIN_CASES = 60;
const MIN_WEEKS = 15;

interface Tally { cases: number; drop: number; rise: number; weeks: Set<number> }
const tally = (): Tally => ({ cases: 0, drop: 0, rise: 0, weeks: new Set() });
const pct = (part: number, whole: number) => Math.round((part / whole) * 100);

await download();
const coins = load();
const WEEKS: OddsWeek[] = ['usual', 'surge', 'slide'];
const grid = Object.fromEntries(WEEKS.map((w) => [w, Array.from({ length: VOL_STEPS.length + 1 }, () => [tally(), tally()])])) as Record<OddsWeek, Tally[][]>;
let first = Infinity;
let last = 0;

for (const { candles } of coins) {
  for (let i = 30; i < candles.length; i++) {
    const { t, c } = candles[i];
    if ((t / DAY) % ODDS_DAYS !== 0) continue;
    const now = oddsCase(candles, dailyVolatility(candles, i), i);
    const next = candles.slice(i + 1, i + 1 + ODDS_DAYS).filter((d) => d.t <= t + ODDS_DAYS * DAY);
    if (!now || next.length < ODDS_DAYS) continue;
    const cell = grid[now.week][now.step][t < SPLIT ? 0 : 1];
    cell.cases += 1;
    cell.weeks.add(t);
    if (Math.min(...next.map((d) => d.l)) <= c * (1 - ODDS_MOVE)) cell.drop += 1;
    if (Math.max(...next.map((d) => d.h)) >= c * (1 + ODDS_MOVE)) cell.rise += 1;
    first = Math.min(first, t);
    last = Math.max(last, t);
  }
}

const table: Record<string, unknown> = {};
const errors: number[] = [];
for (const week of WEEKS) {
  table[week] = grid[week].map(([a, b], step) => {
    console.log(week, step, [a, b].map((x) => `n${x.cases} w${x.weeks.size} drop ${pct(x.drop, x.cases)} rise ${pct(x.rise, x.cases)}`).join(' | '));
    if ([a, b].some((x) => x.cases < MIN_CASES || x.weeks.size < MIN_WEEKS)) return null;
    const cases = a.cases + b.cases;
    errors.push(Math.abs(pct(a.drop, a.cases) - pct(b.drop, b.cases)), Math.abs(pct(a.rise, a.cases) - pct(b.rise, b.cases)));
    return {
      drop: pct(a.drop + b.drop, cases), rise: pct(a.rise + b.rise, cases), cases,
      before: { drop: pct(a.drop, a.cases), rise: pct(a.rise, a.cases) }, since: { drop: pct(b.drop, b.cases), rise: pct(b.rise, b.cases) }
    };
  });
}

/* Bitcoin after each Fear & Greed label. */
const HOLD = 30;
const btc = coins.find((c) => c.symbol === 'BTC')!;
const readings = ((await (await fetch('https://api.alternative.me/fng/?limit=0')).json()) as { data: Array<{ value: string; value_classification: string; timestamp: string }> }).data
  .map((r) => ({ t: Number(r.timestamp), label: r.value_classification }))
  .sort((a, b) => a.t - b.t);
const after = readings.flatMap(({ t, label }) => {
  // A reading published at midnight is met at that day's open, the close before it.
  const from = btc.index.get(t - DAY);
  const to = btc.index.get(t - DAY + HOLD * DAY);
  return from === undefined || to === undefined ? [] : [{ t, label, up: btc.candles[to].c > btc.candles[from].c }];
});
const labels = Object.fromEntries(
  ['Extreme Fear', 'Fear', 'Neutral', 'Greed', 'Extreme Greed'].map((label) => {
    const days = after.filter((r) => r.label === label);
    // Overlapping months say the same thing twice, so spells are counted a month apart.
    let spells = 0;
    let until = 0;
    for (const d of days) if (d.t >= until) (spells += 1), (until = d.t + HOLD * DAY);
    const half = (test: (t: number) => boolean) => { const x = days.filter((d) => test(d.t)); return x.length ? pct(x.filter((d) => d.up).length, x.length) : null; };
    return [label, { up: pct(days.filter((d) => d.up).length, days.length), days: days.length, spells, before: half((t) => t < SPLIT), since: half((t) => t >= SPLIT) }];
  })
);

const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const study = {
  coins: coins.length, from: iso(first), to: iso(last),
  /** Average gap between the two periods, in points. */
  drift: Math.round((errors.reduce((s, e) => s + e, 0) / errors.length) * 10) / 10,
  table,
  fearGreed: { days: HOLD, from: iso(after[0].t), to: iso(after[after.length - 1].t), any: pct(after.filter((r) => r.up).length, after.length), labels }
};
console.log(JSON.stringify(study.fearGreed, null, 1), study.drift);
writeFileSync(new URL('../lib/odds-study.ts', import.meta.url), `// Generated by scripts/study-odds.ts. Do not edit by hand.\nexport const ODDS_STUDY = ${JSON.stringify(study, null, 2)} as const;\n`);
