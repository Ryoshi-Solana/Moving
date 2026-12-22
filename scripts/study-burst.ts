/**
 * How often a day has one clear moment, how often the detector sees one in pure
 * noise, and what scheduled US releases do to Bitcoin. Published on /methodology
 * and quoted when a move lines up with a release.
 *
 *   node --experimental-strip-types scripts/study-burst.ts [cache-dir]
 *
 * For each release day the 24 hours ending 8 hours after the release are read
 * exactly as the site reads them. The comparison is every other weekday at the
 * same New York time. Writes lib/burst-study.ts. Not a test.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DAY_BARS, findBurst, logReturns, toSeries } from '../lib/burst.ts';
import { median } from '../lib/market-link.ts';
import { RELEASES, newYork, releaseAt, type ReleaseKind } from '../lib/us-releases.ts';
import type { Candle } from '../types/index.ts';

const DAY = 86_400;
const FROM = Date.UTC(2024, 0, 1) / 1000;
const END = Math.floor(Date.now() / 1000 / DAY) * DAY;
const dir = process.argv[2] ?? join(tmpdir(), 'moving-burst');
const file = join(dir, 'BTC-5m.json');
mkdirSync(dir, { recursive: true });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function page(start: number): Promise<number[][]> {
  const iso = (t: number) => new Date(t * 1000).toISOString();
  const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300&start=${iso(start)}&end=${iso(start + 299 * 300)}`;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'user-agent': 'moving-study' } }).catch(() => null);
    if (response?.ok) return (await response.json()) as number[][];
    if (attempt === 6) throw new Error(`${url}: ${response?.status ?? 'network error'}`);
    await sleep(1500 * attempt);
  }
}

if (!existsSync(file)) {
  const starts: number[] = [];
  for (let t = FROM - DAY; t < END; t += 300 * 300) starts.push(t);
  const rows = new Map<number, number[]>();
  const worker = async () => {
    for (let t = starts.shift(); t !== undefined; t = starts.shift()) {
      for (const row of await page(t)) rows.set(row[0], row);
      await sleep(400);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  writeFileSync(file, JSON.stringify([...rows.values()].sort((a, b) => a[0] - b[0])));
}

const candles: Candle[] = (JSON.parse(readFileSync(file, 'utf8')) as number[][]).map(([t, l, h, o, c, v]) => ({ t, o, h, l, c, v: v * c }));
const at = new Map(candles.map((c, i) => [c.t, i]));

/** Start of the main move in the 24 hours ending at `end`; null = no single move; undefined = no data. */
function mainMove(end: number): number | null | undefined {
  const last = at.get(end);
  if (last === undefined || last < 300) return undefined;
  const series = toSeries(candles.slice(last - 300, last + 1));
  if (!series) return undefined;
  const burst = findBurst(logReturns(series.close), series.volume);
  return burst?.isDistinct ? series.t0 + burst.from * 300 : null;
}

const HOURS_AFTER = 8 * 3600;
const past = RELEASES.filter((r) => r.t >= FROM && r.t + HOURS_AFTER < END);
const releaseDays = new Set(past.map((r) => new Date(r.t * 1000).toISOString().slice(0, 10)));
const pct = (n: number, of: number) => Math.round((n / of) * 1000) / 10;

/** Bitcoin's move in the five minutes that start at `t`, in percent, either way. */
function firstFive(t: number): number | null {
  const before = at.get(t - 300);
  const bar = at.get(t);
  return before === undefined || bar === undefined ? null : Math.abs(candles[bar].c / candles[before].c - 1) * 100;
}
const typical = (moves: Array<number | null>) => Math.round((median(moves.filter((m) => m !== null)) ?? 0) * 100) / 100;

function releaseDaysOf(kind: ReleaseKind) {
  const firstFiveMinutes = typical(past.filter((r) => r.kind === kind).map((r) => firstFive(r.t)));
  let days = 0;
  let hits = 0;
  for (const r of past.filter((x) => x.kind === kind)) {
    const start = mainMove(r.t + HOURS_AFTER);
    if (start === undefined) continue;
    days += 1;
    if (start !== null && releaseAt(start, [r])) hits += 1;
  }
  return { days, hits, share: pct(hits, days), firstFiveMinutes };
}

/** The same test on weekdays with no release, at 08:30 and 14:00 New York time. */
function ordinary(minutes: number) {
  const moves: Array<number | null> = [];
  let days = 0;
  let hits = 0;
  for (let d = FROM + DAY; d < END - DAY; d += DAY) {
    const date = new Date(d * 1000).toISOString().slice(0, 10);
    const weekday = new Date(d * 1000).getUTCDay();
    if (weekday === 0 || weekday === 6 || releaseDays.has(date)) continue;
    const t = newYork(date, minutes);
    moves.push(firstFive(t));
    const start = mainMove(t + HOURS_AFTER);
    if (start === undefined) continue;
    days += 1;
    if (start !== null && releaseAt(start, [{ kind: 'cpi', t }])) hits += 1;
  }
  return { days, hits, share: pct(hits, days), firstFiveMinutes: typical(moves) };
}

let read = 0;
let found = 0;
for (let d = FROM + DAY; d < END; d += DAY) {
  const start = mainMove(d);
  if (start === undefined) continue;
  read += 1;
  if (start !== null) found += 1;
}

/** Days of pure noise with the fat tails real returns have (Student t, 4 degrees). */
function falseAlarms(days: number): number {
  const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const heavy = () => normal() / Math.sqrt((normal() ** 2 + normal() ** 2 + normal() ** 2 + normal() ** 2) / 4);
  let seen = 0;
  for (let i = 0; i < days; i++) if (findBurst(Array.from({ length: DAY_BARS + 1 }, () => heavy() * 0.001))?.isDistinct) seen += 1;
  return pct(seen, days);
}

const study = {
  from: '2024-01-01',
  to: new Date((END - DAY) * 1000).toISOString().slice(0, 10),
  daysRead: read,
  withMainMove: pct(found, read),
  falseAlarms: falseAlarms(4000),
  cpi: releaseDaysOf('cpi'),
  jobs: releaseDaysOf('jobs'),
  fed: releaseDaysOf('fed'),
  ordinaryMorning: ordinary(510),
  ordinaryAfternoon: ordinary(840)
};
writeFileSync(new URL('../lib/burst-study.ts', import.meta.url), `// Generated by scripts/study-burst.ts. Do not edit by hand.\nexport const BURST_STUDY = ${JSON.stringify(study, null, 2)} as const;\n`);
console.log(JSON.stringify(study, null, 2));
