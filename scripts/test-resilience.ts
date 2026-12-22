/**
 * Offline tests for the resilience reading and the fixes shipped with it:
 *   lib/resilience.ts       volatility, group ranking, bands, placing a coin
 *   lib/resilience-study.ts the published record is complete and consistent
 *   services/price-history  Coinbase volume parsing
 *   lib/recent.ts           recent investigations, old and new storage format
 *   lib/format.ts           rounding at zero and at unit boundaries
 *   lib/asset-input.ts      queries that name exactly one asset
 */
import { directIdFrom, directQuery, sanitizeQuery } from '@/lib/asset-input';
import { formatCompactNumber, formatCompactUsd, formatPercent } from '@/lib/format';
import { addRecent, parseRecent, RECENT_MAX } from '@/lib/recent';
import { bandFor, closedOnly, dailyVolatility, describeSize, GROUP_SIZE, groupSymbol, placeInGroup, rankGroup, timesNormal, VOL_DAYS } from '@/lib/resilience';
import { RESILIENCE_STUDY } from '@/lib/resilience-study';
import { reopenQuery } from '@/lib/watchlist';
import { parseDollarVolumes } from '@/services/price-history';
import type { AssetSnapshot, Candle, ResilienceBoard } from '@/types';

let passed = 0;
let failed = 0;
function assert(label: string, cond: boolean, detail = ''): void {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${detail ? `: ${detail}` : ''}`);
  }
}
const near = (a: number | null, b: number, eps = 1e-9) => a !== null && Math.abs(a - b) < eps;

const DAY = 86_400;
const T0 = 1_700_006_400;
const candle = (i: number, c: number): Candle => ({ t: T0 + i * DAY, o: c, h: c, l: c, c, v: 1 });
/** Closes that alternate +x / -x in log terms. */
const zigzag = (n: number, x: number) => Array.from({ length: n }, (_, i) => candle(i, i % 2 ? 100 * Math.exp(x) : 100));

/* volatility */
const z = zigzag(60, 0.04);
// 15 returns of +0.04 and 15 of -0.04: mean 0, sample variance 30·0.04²/29.
const expected = Math.sqrt((30 * 0.04 ** 2) / 29);
assert('known volatility', near(dailyVolatility(z), expected), String(dailyVolatility(z)));
assert('only the last 30 days count', near(dailyVolatility([...zigzag(40, 0.5).map((c) => ({ ...c, t: c.t - 40 * DAY })), ...zigzag(31, 0.04)]), expected));
assert('flat price is zero', dailyVolatility(zigzag(40, 0)) === 0);
assert('too short is null', dailyVolatility(zigzag(20, 0.04)) === null && dailyVolatility([]) === null);
assert('a few missing days are allowed', dailyVolatility(z.filter((_, i) => i !== 45)) !== null);
assert('many missing days are not', dailyVolatility(z.filter((_, i) => i < 40 || i % 3 !== 0)) === null);
assert('no look-ahead', near(dailyVolatility([...z, candle(60, 9999)], 59), expected));
const nowMid = T0 + 59 * DAY + 3600;
assert('a forming candle is dropped', closedOnly(z, nowMid).length === 59 && closedOnly(z, T0 + 60 * DAY).length === 60);

/* the group */
const many = Array.from({ length: 40 }, (_, i) => ({ symbol: `C${i}`, volatility: 0.02 + ((i * 7) % 40) / 1000, dollarVolume: 1000 - i }));
const group = rankGroup([...many, { symbol: 'PEG', volatility: 0.001, dollarVolume: 1e9 }]);
assert('group is the most traded', group.length === GROUP_SIZE && group.every((c) => Number(c.symbol.slice(1)) < GROUP_SIZE));
assert('pegged token is excluded', !group.some((c) => c.symbol === 'PEG'));
assert('calmest first', group.every((c, i) => i === 0 || group[i - 1].volatility <= c.volatility));
assert('fifths of 30 are 6 and 6', [1, 6].every((r) => bandFor(r, 30) === 'calm') && [7, 24].every((r) => bandFor(r, 30) === 'middle') && [25, 30].every((r) => bandFor(r, 30) === 'wild'));

const board: ResilienceBoard = { coins: Array.from({ length: 30 }, (_, i) => ({ symbol: `S${i}`, volatility: 0.02 + i / 1000, change24h: 0, returns: [] })), fetchedAt: '2026-01-01T00:00:00Z' };
const member = placeInGroup('S0', 0.02, board);
assert('member is not compared with itself', member.rank === 1 && member.total === 30 && member.others === 29 && member.wilder === 29 && member.inGroup && member.band === 'calm');
const outsider = placeInGroup('NEW', 0.5, board);
assert('outsider is placed and marked', outsider.rank === 31 && outsider.wilder === 0 && outsider.others === 30 && !outsider.inGroup && outsider.band === 'wild');

assert('only a Coinbase source can be a member', groupSymbol({ provider: 'coinbase', product: 'PEPE-USD' }) === 'PEPE' && groupSymbol({ provider: 'geckoterminal', network: 'solana', pool: 'x' }) === null && groupSymbol(null) === null);
assert('same-ticker DEX token is an outsider', placeInGroup(null, 0.02, board).inGroup === false);

/* today's size */
assert('move size', near(timesNormal(-6, 0.03), 2) && timesNormal(null, 0.03) === null && timesNormal(3, null) === null && timesNormal(3, 0) === null);
assert('size wording', describeSize(0.5).startsWith('inside') && describeSize(1.4).startsWith('larger') && describeSize(3).startsWith('far outside'));

/* published record */
for (const [name, p] of Object.entries({ chosenOn: RESILIENCE_STUDY.chosenOn, checkedOn: RESILIENCE_STUDY.checkedOn })) {
  assert(`${name}: average lies in its range`, p.calmBeats >= p.calmRange[0] && p.calmBeats <= p.calmRange[1] && p.wildLags >= p.wildRange[0] && p.wildLags <= p.wildRange[1]);
  assert(`${name}: enough weeks`, p.weeks > 100);
}
assert('periods do not overlap', RESILIENCE_STUDY.chosenOn.to < RESILIENCE_STUDY.checkedOn.from);
// The page says these things in words; regenerate the copy if the data stops supporting them.
assert('copy still true: both ends better than chance', RESILIENCE_STUDY.checkedOn.calmBeats > 50 && RESILIENCE_STUDY.checkedOn.wildLags > 50);
assert('copy still true: advantage is in falling weeks', RESILIENCE_STUDY.checkedOn.calmWhenFell > 50 && RESILIENCE_STUDY.checkedOn.calmWhenRose < 50 && RESILIENCE_STUDY.chosenOn.calmWhenRose < 50);
assert('window is 30 days', VOL_DAYS === 30);

/* Coinbase volumes */
const stats = { 'BTC-USD': { stats_30day: { volume: '10' }, stats_24hour: { last: '100' } }, 'ETH-USD': { stats_30day: { volume: '500' }, stats_24hour: { last: '10' } }, 'BTC-EUR': { stats_30day: { volume: '9e9' }, stats_24hour: { last: '1' } }, 'BAD-USD': { stats_30day: {} }, 'NUL-USD': null };
assert('volumes sorted, USD only, bad rows dropped', JSON.stringify(parseDollarVolumes(stats).map((v) => v.symbol)) === '["ETH","BTC"]');
assert('junk is empty', parseDollarVolumes(null).length === 0 && parseDollarVolumes('x').length === 0);

/* recents */
assert('old string format loads', JSON.stringify(parseRecent('["BTC"]')) === '[{"query":"BTC","label":"BTC"}]');
assert('bad storage is empty', parseRecent('{').length === 0 && parseRecent('{"a":1}').length === 0 && parseRecent(null).length === 0 && parseRecent('[1,null,{"query":""}]').length === 0);
let list = parseRecent('["BTC","ETH"]');
list = addRecent(list, { query: 'cmc-9', label: 'eth' });
assert('newest first, one per label', list.length === 2 && list[0].query === 'cmc-9' && list[1].label === 'BTC');
for (let i = 0; i < 20; i++) list = addRecent(list, { query: `Q${i}`, label: `Q${i}` });
assert('capped', list.length === RECENT_MAX);

/* formatting */
assert('no signed zero', formatPercent(-0.0001) === '0%' && formatPercent(0.0001) === '0%' && formatPercent(0) === '0%', formatPercent(-0.0001));
assert('unit boundary', formatCompactUsd(999_999.9) === '$1M' && formatCompactNumber(999_999.9) === '1M' && !formatCompactUsd(999_000).includes('M'), formatCompactUsd(999_999.9));

/* direct queries */
assert('round trip', directIdFrom(directQuery(5426)) === 5426 && directIdFrom('CMC-7') === 7);
assert('not ids', ['cmc-', 'cmc-0', 'cmc-01', 'cmc-1x', 'BTC'].every((q) => directIdFrom(q) === null));
assert('survives sanitizing', directIdFrom(sanitizeQuery(directQuery(5426))) === 5426);
const asset = { id: 42, symbol: 'PEPE', dataSource: 'CoinMarketCap', primaryContract: null } as unknown as AssetSnapshot;
assert('typed ticker reopens by ticker', reopenQuery(asset, '$pepe') === 'PEPE');
assert('anything else reopens by id', reopenQuery(asset, 'Pepe Classic') === 'cmc-42' && reopenQuery(asset, 'cmc-42') === 'cmc-42');
const dex = { ...asset, dataSource: 'DexScreener', primaryContract: { address: 'So1anaAddr' } } as unknown as AssetSnapshot;
assert('DEX token reopens by contract', reopenQuery(dex, 'whatever') === 'So1anaAddr');

console.log(`\nResilience and fixes: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
