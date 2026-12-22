/**
 * Offline tests for the watchlist, comparison and market-pulse data paths:
 *   lib/watchlist.ts      key validation, storage parsing, "what changed"
 *   lib/compare.ts        comparison rows, data-quality notes, rebasing
 *   lib/pulse.ts          market breadth from the move field
 *   services/watch.ts     readings from mocked CoinMarketCap / DexScreener
 *   services/coinmarketcap fetchQuotesByIds: pool first, one batched call
 * No network, no API credits.
 */

process.env.CMC_API_KEY = 'test-key';

import { analyze } from '@/analysis/engine';
import { cacheClear, cacheSet } from '@/lib/cache';
import { COMPARE_MAX, compareQueries, compareRows, defaultBenchmark, parseCompareList, qualityNotes, rebase } from '@/lib/compare';
import { commandsFirst } from '@/lib/palette-order';
import { marketBreadth } from '@/lib/pulse';
import {
  addEntry,
  baselineFrom,
  describeChanges,
  parseBaselines,
  parseWatchKeys,
  parseWatchlist,
  removeEntry,
  watchKeyFor,
  WATCH_MAX
} from '@/lib/watchlist';
import { fetchQuotesByIds, resetCmcThrottle } from '@/services/coinmarketcap';
import { getWatchReadings, matchDexPairs, toWatchReading } from '@/services/watch';
import type { AnalyzeResponse, AssetSnapshot, CmcQuoteItem, FieldPoint, WatchReading } from '@/types';

let passed = 0;
let failed = 0;

function assert(label: string, cond: boolean, detail = ''): void {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function coin(overrides: Partial<AssetSnapshot> & { id: number; symbol: string }): AssetSnapshot {
  return {
    name: overrides.symbol,
    slug: overrides.symbol.toLowerCase(),
    rank: overrides.id,
    logoUrl: null,
    category: null,
    chain: null,
    primaryContract: null,
    contracts: [],
    websiteUrl: null,
    price: 1,
    percentChange1h: 0.2,
    percentChange24h: 1,
    percentChange7d: 1,
    percentChange30d: 1,
    marketCap: 1_000_000_000,
    fullyDilutedMarketCap: null,
    marketCapDominance: null,
    marketCapChange24h: 1,
    marketCapChangeIsDerived: true,
    volume24h: 10_000_000,
    volumeChange24h: 1,
    volumeToMarketCap: 0.01,
    cexVolume24h: null,
    dexVolume24h: null,
    circulatingSupply: null,
    totalSupply: null,
    maxSupply: null,
    numMarketPairs: 200,
    currency: 'USD',
    lastUpdated: new Date().toISOString(),
    dataSource: 'CoinMarketCap',
    ...overrides
  };
}

function response(asset: AssetSnapshot, history: AnalyzeResponse['history'] = null): AnalyzeResponse {
  return { asset, analysis: analyze(asset), generatedAt: new Date().toISOString(), history };
}

const PAIR = 'Gd3k8sYqWu1fVjv7bQ2hLxZ9nP4cR6tA5mE1oKzXyHs';

/* ---------------- watch keys ---------------- */
{
  assert('CMC asset key', watchKeyFor(coin({ id: 5426, symbol: 'SOL' })) === 'cmc:5426');
  const dex = coin({
    id: 99,
    symbol: 'NEW',
    dataSource: 'DexScreener',
    dex: {
      chainId: 'solana',
      dexId: 'raydium',
      pairAddress: PAIR,
      quoteSymbol: 'SOL',
      liquidityUsd: 1,
      pairCreatedAt: null,
      priceChange: { m5: null, h1: null, h6: null, h24: null },
      volume: { m5: null, h1: null, h6: null, h24: null },
      txns: { h1: null, h24: null }
    }
  });
  assert('DEX asset key uses the pool', watchKeyFor(dex) === `dex:solana:${PAIR}`);
  assert('DEX asset without pool has no key', watchKeyFor({ ...dex, dex: null }) === null);

  const parsed = parseWatchKeys(`cmc:1,cmc:1, cmc:5426,dex:solana:${PAIR},cmc:0,cmc:abc,dex:SOL ANA:x,../etc,cmc:1e3`);
  assert('valid CMC ids kept once', JSON.stringify(parsed.cmcIds) === '[1,5426]', JSON.stringify(parsed.cmcIds));
  assert('valid DEX pair kept', parsed.dexPairs.length === 1 && parsed.dexPairs[0].pair === PAIR);
  assert('bad keys rejected, not guessed', parsed.rejected.length === 5, JSON.stringify(parsed.rejected));
  assert('empty input', parseWatchKeys(null).cmcIds.length === 0 && parseWatchKeys('').rejected.length === 0);
  const many = Array.from({ length: 30 }, (_, i) => `cmc:${i + 1}`).join(',');
  assert('key list capped', parseWatchKeys(many).cmcIds.length === WATCH_MAX);
  const dexMany = Array.from({ length: 9 }, (_, i) => `dex:solana:${PAIR.slice(0, -1)}${i}`).join(',');
  assert('DEX keys capped at 6', parseWatchKeys(dexMany).dexPairs.length === 6);
}

/* ---------------- storage parsing ---------------- */
{
  const good = { key: 'cmc:1', symbol: 'BTC', name: 'Bitcoin', query: 'BTC', addedAt: '2026-01-01T00:00:00Z' };
  const stored = JSON.stringify([good, good, { ...good, key: 'cmc:<script>' }, { key: 'cmc:2' }, 'x', { ...good, key: 'cmc:3', query: '' }]);
  const list = parseWatchlist(stored);
  assert('only valid, unique entries survive', list.length === 1 && list[0].key === 'cmc:1');
  assert('corrupt JSON → empty', parseWatchlist('{oops').length === 0);
  assert('non-array → empty', parseWatchlist('{"a":1}').length === 0);
  assert('add is idempotent', addEntry(list, good).length === 1);
  assert('add prepends', addEntry(list, { ...good, key: 'cmc:2', symbol: 'ETH' })[0].key === 'cmc:2');
  assert('remove', removeEntry(list, 'cmc:1').length === 0);

  const baselines = parseBaselines(
    JSON.stringify({
      'cmc:1': { price: 100, readingKey: 'k', readingTitle: 'T', at: '2026-01-01T00:00:00Z' },
      'cmc:2': { price: 'NaN', at: 'not a date' },
      bogus: { price: 1, at: '2026-01-01T00:00:00Z' },
      'cmc:3': { price: Infinity, at: '2026-01-01T00:00:00Z' }
    })
  );
  assert('baseline kept', baselines['cmc:1']?.price === 100);
  assert('baseline with bad date dropped', !('cmc:2' in baselines));
  assert('baseline with bad key dropped', !('bogus' in baselines));
  assert('non-finite price becomes null, not zero', baselines['cmc:3']?.price === null);
}

/* ---------------- what changed ---------------- */
{
  const btc = toWatchReading('cmc:1', coin({ id: 1, symbol: 'BTC', price: 110, percentChange24h: 9, volumeChange24h: 150 }));
  const eth = toWatchReading('cmc:1027', coin({ id: 1027, symbol: 'ETH', price: 95 }));
  const sol = toWatchReading('cmc:5426', coin({ id: 5426, symbol: 'SOL', price: null }));
  const baselines = {
    'cmc:1': { price: 100, readingKey: 'something-else', readingTitle: 'Quiet', at: '2026-01-01T00:00:00Z' },
    'cmc:1027': { price: 100, readingKey: eth.reading.key, readingTitle: eth.reading.title, at: '2026-01-01T00:00:00Z' },
    'cmc:5426': { price: 20, readingKey: sol.reading.key, readingTitle: sol.reading.title, at: '2026-01-01T00:00:00Z' }
  };
  const changes = describeChanges([eth, sol, btc], baselines);
  assert('reading change sorts first', changes[0].symbol === 'BTC' && changes[0].readingChanged);
  assert('price change since baseline', Math.abs((changes[0].priceChangePct ?? 0) - 10) < 1e-9);
  assert('ETH -5%', Math.abs((changes.find((c) => c.symbol === 'ETH')?.priceChangePct ?? 0) + 5) < 1e-9);
  assert('missing price stays missing', changes.find((c) => c.symbol === 'SOL')?.priceChangePct === null);
  assert('no baseline → not compared', describeChanges([btc], {}).length === 0);
  const base = baselineFrom(btc, '2026-02-02T00:00:00Z');
  assert('baseline uses provider time when known', base.at === btc.lastUpdated);
  assert('baseline falls back to stored time', baselineFrom({ ...btc, lastUpdated: null }, 'NOW').at === 'NOW');
}

/* ---------------- watch reading = dossier reading ---------------- */
{
  const asset = coin({ id: 7, symbol: 'ABC', percentChange24h: 18, volumeChange24h: 220, volumeToMarketCap: 0.4 });
  const reading = toWatchReading('cmc:7', asset);
  const analysis = analyze(asset);
  assert('primary reading matches the engine', reading.reading.key === analysis.primary.key && reading.reading.title === analysis.primary.title);
  assert('confidence carried through', reading.confidence === analysis.confidence);
  assert('no timestamp invented', toWatchReading('cmc:7', { ...asset, lastUpdated: null }).lastUpdated === null);

  const req = [{ chainId: 'solana', pair: PAIR, key: `dex:solana:${PAIR}` }];
  const matched = matchDexPairs(req, [
    { chainId: 'base', pairAddress: PAIR, baseToken: { address: 'x', name: 'Wrong', symbol: 'W' }, priceUsd: '1' },
    { chainId: 'solana', pairAddress: PAIR.toLowerCase(), baseToken: { address: 'Mint1', name: 'Right', symbol: 'R' }, priceUsd: '2' }
  ]);
  assert('DEX pair matched by chain and address', matched.length === 1 && matched[0].symbol === 'R' && matched[0].source === 'DexScreener');
  assert('DEX pair without identity skipped', matchDexPairs(req, [{ chainId: 'solana', pairAddress: PAIR }]).length === 0);
}

/* ---------------- compare ---------------- */
{
  const a = response(coin({ id: 1, symbol: 'AAA', percentChange7d: null }), { provider: 'coinbase', product: 'AAA-USD' });
  const b = response(coin({ id: 2, symbol: 'BBB', dataSource: 'DexScreener', percentChange30d: null }), null);
  const rows = compareRows([a, b]);
  const r7 = rows.find((r) => r.label === 'Change, 7d');
  assert('missing value labelled, never zero', r7?.cells[0].text === 'Not reported' && r7.cells[0].value === null);
  assert('reported value formatted', (r7?.cells[1].text ?? '').includes('1'), r7?.cells[1].text);
  const d = response(coin({ id: 4, symbol: 'DDD' }));
  assert('one cell per asset, in order', compareRows([a, b, d]).every((r) => r.cells.length === 3));
  const notes = qualityNotes([a, b]);
  assert('source mismatch called out', notes.some((n) => n.includes('single DexScreener pool') && n.startsWith('BBB:')));
  assert('missing history called out', notes.some((n) => n.startsWith('BBB: no verified price-history')));
  assert('same-source set has no source note', !qualityNotes([a, a]).some((n) => n.includes('DexScreener')));
  const stale = response(coin({ id: 3, symbol: 'OLD', lastUpdated: '2020-01-01T00:00:00Z' }));
  assert('stale quote called out', qualityNotes([a, d, stale]).some((n) => n.startsWith('OLD:')));

  const rebased = rebase([
    { t: 1, o: 0, h: 0, l: 0, c: 0, v: null },
    { t: 2, o: 0, h: 0, l: 0, c: 50, v: null },
    { t: 3, o: 0, h: 0, l: 0, c: 75, v: null }
  ]);
  assert('rebase starts at first valid close', rebased.length === 2 && rebased[0].pct === 0 && rebased[1].pct === 50);
  assert('rebase of nothing', rebase([]).length === 0);
  const list = (q: string) => JSON.stringify(parseCompareList(new URLSearchParams(q)));
  assert('compare queries parsed in slot order', list('b=ETH&a=%20sol%20') === '["sol","ETH"]');
  assert('compare closes gaps and stops at four', list('a=&c=x&d=y&e=z') === '["x","y"]' && COMPARE_MAX === 4);
  assert('a lone coin gets a benchmark, a pair is left alone', compareQueries(new URLSearchParams('a=sol')).join() === 'sol,BTC' && compareQueries(new URLSearchParams('a=sol&b=eth')).join() === 'sol,eth' && compareQueries(new URLSearchParams('')).length === 0);
  assert('benchmark is BTC, or ETH beside BTC', defaultBenchmark('sol') === 'BTC' && defaultBenchmark(' Bitcoin ') === 'ETH');
}

/* ---------------- market breadth ---------------- */
{
  const pt = (id: number, price: number): FieldPoint => ({ id, symbol: `S${id}`, name: `S${id}`, rank: id, price: 1, priceChange24h: price, volumeChange24h: 0, turnover: null, marketCap: 1 });
  const breadth = marketBreadth([pt(1, 2), pt(2, -1), pt(3, 0), pt(4, 4), pt(5, -3)]);
  assert('breadth counts', breadth !== null && breadth.up === 2 && breadth.down === 2 && breadth.flat === 1 && breadth.total === 5);
  assert('median change', breadth?.median === 0);
  assert('breadth of nothing is null', marketBreadth([]) === null && marketBreadth(null) === null);
}

/* ---------------- services: mocked providers ---------------- */
async function run() {
  let cmcCalls = 0;
  let lastIds = '';
  (globalThis as any).fetch = async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.hostname === 'api.dexscreener.com') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          pairs: [{ chainId: 'solana', pairAddress: PAIR, baseToken: { address: 'Mint', name: 'Pool Token', symbol: 'POOL' }, priceUsd: '0.5', priceChange: { h24: 3 } }]
        })
      } as Response;
    }
    cmcCalls++;
    lastIds = url.searchParams.get('id') ?? '';
    const items = lastIds.split(',').filter((id) => id !== '404').map((id) => ({
      id: Number(id),
      name: `Coin ${id}`,
      symbol: `C${id}`,
      slug: `c${id}`,
      cmc_rank: 1,
      num_market_pairs: 10,
      last_updated: '2026-01-01T00:00:00.000Z',
      quote: [{ symbol: 'USD', price: 2, volume_24h: 1000, percent_change_24h: 1, market_cap: 100000, last_updated: '2026-01-01T00:00:00.000Z' }]
    }));
    return { ok: true, status: 200, json: async () => ({ status: { error_code: 0 }, data: items }) } as Response;
  };

  cacheClear();
  resetCmcThrottle();
  const poolItem = { id: 1, name: 'Bitcoin', symbol: 'BTC', slug: 'bitcoin', cmc_rank: 1, num_market_pairs: 1, quote: { USD: { price: 1 } } } as unknown as CmcQuoteItem;
  cacheSet('top-market-cap:100:USD', [poolItem], 300);
  const quotes = await fetchQuotesByIds([5, 1, 5, 7]);
  assert('pool hit costs no call for that id', lastIds === '5,7', lastIds);
  assert('one batched call for the rest', cmcCalls === 1, String(cmcCalls));
  assert('all ids returned', quotes.map((q) => q.id).sort().join(',') === '1,5,7');
  await fetchQuotesByIds([5, 7]);
  assert('batch is cached', cmcCalls === 1, String(cmcCalls));
  const onlyPool = await fetchQuotesByIds([1]);
  assert('pool-only request makes no call', cmcCalls === 1 && onlyPool.length === 1);
  assert('nothing requested, nothing fetched', (await fetchQuotesByIds([])).length === 0 && cmcCalls === 1);

  cacheClear();
  const watch = await getWatchReadings(parseWatchKeys(`cmc:7,cmc:404,dex:solana:${PAIR}`));
  assert('CMC reading returned', watch.readings.some((r) => r.key === 'cmc:7' && r.price === 2));
  assert('DEX reading returned', watch.readings.some((r) => r.key === `dex:solana:${PAIR}` && r.symbol === 'POOL'));
  assert('unknown id reported unavailable', JSON.stringify(watch.unavailable) === '["cmc:404"]', JSON.stringify(watch.unavailable));
  assert('requested order kept', watch.readings[0].key === 'cmc:7');

  (globalThis as any).fetch = async () => {
    throw new Error('network down');
  };
  cacheClear();
  resetCmcThrottle();
  const down = await getWatchReadings(parseWatchKeys('cmc:9'));
  assert('provider outage degrades to unavailable, no throw', down.readings.length === 0 && down.unavailable[0] === 'cmc:9');

  const sample: WatchReading = watch.readings[0];
  assert('reading has provider time or null', sample.lastUpdated === null || !Number.isNaN(Date.parse(sample.lastUpdated)));

  const labels = ['Light theme', 'Dark theme', 'Methodology and track record', 'Watchlist'];
  assert('a typed command wins Enter', commandsFirst('dark theme', labels, []) && commandsFirst('watchlist', labels, ['WATCH']) && commandsFirst('method', labels, []));
  assert('a coin name or short ticker wins over a command', !commandsFirst('eth', labels, []) && !commandsFirst('dark', labels, ['DARK']) && !commandsFirst('solana', labels, []));

  console.log(`\nFeatures (watchlist, compare, pulse): ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void run();
