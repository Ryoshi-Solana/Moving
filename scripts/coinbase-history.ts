/** Daily Coinbase history for the offline studies, delisted pairs included. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { NOT_IN_GROUP } from '../lib/resilience.ts';
import type { Candle } from '../types/index.ts';

export const DAY = 86_400;
const API = 'https://api.exchange.coinbase.com';
export const dir = process.argv[2] ?? join(tmpdir(), 'moving-resilience');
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

export async function download(): Promise<void> {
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

export interface Coin {
  symbol: string;
  candles: Candle[];
  index: Map<number, number>;
}

export function load(): Coin[] {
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
