/**
 * Long-window study of the resilience reading, published on /methodology.
 *
 *   node --experimental-strip-types scripts/study-resilience.ts [cache-dir]
 *
 * Every week it takes the 30 most traded Coinbase USD pairs known on that day,
 * delisted ones included, ranks them by the same dailyVolatility() the site
 * uses, and asks whether the calmest and wildest fifths beat or trailed the
 * median coin over the next seven days. The rule was chosen on data up to the
 * end of 2023; everything after that was only looked at once it was fixed.
 * Writes lib/resilience-study.ts. The first run downloads about 480 coins and
 * takes several minutes; pass a cache directory to keep them. Not a test.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GROUP_MIN_DAYS, GROUP_SIZE, NOT_IN_GROUP, PEG_VOLATILITY, dailyVolatility } from '../lib/resilience.ts';
import type { Candle } from '../types/index.ts';

const DAY = 86_400;
const HOLD_DAYS = 7;
const MIN_COINS = 10;
const API = 'https://api.exchange.coinbase.com';
const dir = process.argv[2] ?? join(tmpdir(), 'moving-resilience');
mkdirSync(dir, { recursive: true });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function get<T>(url: string): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'user-agent': 'moving-study' } }).catch(() => null);
    if (response?.ok) return (await response.json()) as T;
    if (response?.status === 404) return null;
    if (attempt === 6) throw new Error(`${url}: ${response?.status ?? 'network error'}`);
    await sleep(1500 * attempt);
  }
}

async function download(): Promise<void> {
  const products = (await get<Array<{ id: string; base_currency: string; quote_currency: string }>>(`${API}/products`)) ?? [];
  const end = Math.floor(Date.now() / 1000 / DAY) * DAY - DAY;
  const floor = Date.UTC(2016, 0, 1) / 1000;
  const queue = products.filter((p) => p.quote_currency === 'USD' && !NOT_IN_GROUP.has(p.base_currency) && !existsSync(join(dir, `${p.base_currency}.json`)));
  const worker = async () => {
    for (let p = queue.pop(); p; p = queue.pop()) {
      const rows = new Map<number, number[]>();
      for (let to = end, empty = 0; to > floor && empty < 4; to -= DAY * 300) {
        const iso = (t: number) => new Date(t * 1000).toISOString();
        const page = await get<number[][]>(`${API}/products/${p.id}/candles?granularity=${DAY}&start=${iso(to - DAY * 299)}&end=${iso(to)}`);
        await sleep(250);
        if (!page?.length) empty += 1;
        else for (const row of page) rows.set(row[0], row);
      }
      writeFileSync(join(dir, `${p.base_currency}.json`), JSON.stringify([...rows.values()].sort((a, b) => a[0] - b[0])));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

interface Coin {
  symbol: string;
  candles: Candle[];
  index: Map<number, number>;
}

function load(): Coin[] {
  const coins: Coin[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const symbol = file.slice(0, -5);
    const rows = JSON.parse(readFileSync(join(dir, file), 'utf8')) as number[][];
    if (NOT_IN_GROUP.has(symbol) || rows.length < 120) continue;
    const candles = rows.map(([t, l, h, o, c, v]) => ({ t, o, h, l, c, v: v * c }));
    coins.push({ symbol, candles, index: new Map(candles.map((c, i) => [c.t, i])) });
  }
  return coins;
}

interface Week {
  calmBeats: number;
  wildLags: number;
  /** Calm coins' mean return minus the group's, percent. */
  excess: number;
  rose: boolean;
}

/** One rebalance: the group as known on `day`, and what the next seven days did. */
function week(coins: Coin[], day: number): Week | null {
  const eligible: Array<{ vol: number; dollars: number; next: number | null }> = [];
  for (const { candles, index } of coins) {
    const i = index.get(day);
    if (i === undefined || i + 1 < GROUP_MIN_DAYS) continue;
    let dollars = 0;
    let days = 0;
    for (let j = i; j >= 0 && candles[j].t > day - 30 * DAY; j--, days++) dollars += candles[j].v ?? 0;
    const vol = dailyVolatility(candles, i);
    if (days < 25 || vol === null) continue;
    const later = index.get(day + HOLD_DAYS * DAY);
    // A coin that stops trading inside the week counts at its last price.
    const exit = later ?? candles.findLastIndex((c) => c.t <= day + HOLD_DAYS * DAY);
    eligible.push({ vol, dollars: dollars / days, next: exit > i ? candles[exit].c / candles[i].c - 1 : null });
  }
  const group = eligible
    .sort((a, b) => b.dollars - a.dollars)
    .slice(0, GROUP_SIZE)
    .filter((c): c is { vol: number; dollars: number; next: number } => c.next !== null && c.vol >= PEG_VOLATILITY)
    .sort((a, b) => a.vol - b.vol);
  if (group.length < MIN_COINS) return null;
  const sorted = group.map((c) => c.next).sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const n = Math.floor(group.length / 5);
  const mean = (list: number[]) => list.reduce((s, v) => s + v, 0) / list.length;
  const calm = group.slice(0, n).map((c) => c.next);
  const wild = group.slice(-n).map((c) => c.next);
  return {
    calmBeats: mean(calm.map((r) => (r > median ? 1 : 0))),
    wildLags: mean(wild.map((r) => (r < median ? 1 : 0))),
    excess: (mean(calm) - mean(sorted)) * 100,
    rose: median > 0
  };
}

const round = (v: number, digits = 1) => Math.round(v * 10 ** digits) / 10 ** digits;
const mean = (list: number[]) => list.reduce((s, v) => s + v, 0) / Math.max(1, list.length);
const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

/** Weeks do not overlap; the seven weekday starts are averaged so no lucky start is picked. */
function period(coins: Coin[], from: number, to: number) {
  const starts = Array.from({ length: 7 }, (_, offset) => {
    const weeks: Week[] = [];
    for (let day = from + offset * DAY; day + HOLD_DAYS * DAY <= to; day += HOLD_DAYS * DAY) {
      const w = week(coins, day);
      if (w) weeks.push(w);
    }
    return weeks;
  });
  const share = (pick: (w: Week) => number, keep: (w: Week) => boolean = () => true) => starts.map((weeks) => mean(weeks.filter(keep).map(pick)) * 100);
  const calm = share((w) => w.calmBeats);
  const wild = share((w) => w.wildLags);
  return {
    from: iso(from),
    to: iso(to),
    weeks: Math.round(mean(starts.map((s) => s.length))),
    calmBeats: round(mean(calm)),
    calmRange: [round(Math.min(...calm)), round(Math.max(...calm))],
    wildLags: round(mean(wild)),
    wildRange: [round(Math.min(...wild)), round(Math.max(...wild))],
    calmWhenFell: round(mean(share((w) => w.calmBeats, (w) => !w.rose))),
    calmWhenRose: round(mean(share((w) => w.calmBeats, (w) => w.rose))),
    calmExcessPerWeek: round(mean(starts.map((s) => mean(s.map((w) => w.excess)))), 2)
  };
}

await download();
const coins = load();
const utc = (y: number) => Date.UTC(y, 0, 1) / 1000;
const lastDay = Math.max(...coins.map((c) => c.candles[c.candles.length - 1].t));
const study = {
  coins: coins.length,
  chosenOn: period(coins, utc(2017), utc(2024) - DAY),
  checkedOn: period(coins, utc(2024), lastDay)
};
writeFileSync(
  new URL('../lib/resilience-study.ts', import.meta.url),
  `// Generated by scripts/study-resilience.ts. Do not edit by hand.\nexport const RESILIENCE_STUDY = ${JSON.stringify(study, null, 2)} as const;\n`
);
console.log(JSON.stringify(study, null, 2));
