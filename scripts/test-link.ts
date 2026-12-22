import { LINK_STUDY } from '@/lib/link-study';
import { describeSplit, linkTo, marketReturns, median, splitMove } from '@/lib/market-link';
import { cleanTitle, newsUrl, parseNews, validNewsInput } from '@/lib/news';
import { dailyReturns } from '@/lib/resilience';
import { parseDayChanges } from '@/services/price-history';
import type { Candle } from '@/types';

let failed = 0;
let passed = 0;
function assert(name: string, condition: boolean, detail = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL: ${name} ${detail}`);
  }
}
const near = (a: number | null | undefined, b: number, eps = 1e-6) => typeof a === 'number' && Math.abs(a - b) < eps;
const DAY = 86_400;

/* returns */
const candle = (i: number, c: number): Candle => ({ t: i * DAY, o: c, h: c, l: c, c, v: 1 });
const series = dailyReturns([candle(1, 100), candle(2, 110), candle(4, 120), candle(5, 108)], 90);
assert('returns skip gaps', series.length === 2 && series[0][0] === 2 * DAY && near(series[0][1], Math.log(1.1), 1e-4));
assert('returns keep only the window', dailyReturns([candle(1, 1), candle(2, 2), candle(3, 3)], 1).length === 1 && dailyReturns([], 90).length === 0);

/* the market and the link to it */
assert('median', median([3, 1, 2]) === 2 && median([4, 1, 2, 3]) === 2.5 && median([]) === null);
const wave = Array.from({ length: 80 }, (_, i) => [i * DAY, Math.sin(i * 1.7) * 0.03] as [number, number]);
const market = marketReturns(Array.from({ length: 20 }, () => wave));
assert('market is the median', market.size === 80 && near(market.get(DAY), wave[1][1]));
assert('too few coins make no market', marketReturns([wave, wave]).size === 0);
const double = linkTo(wave.map(([t, r]) => [t, r * 2]), market);
assert('a coin moving twice as far', near(double?.beta, 2) && near(double?.r2, 1) && double?.days === 80);
assert('unrelated coin has low r2', (linkTo(wave.map(([t], i) => [t, Math.cos(i * 0.31) * 0.03]), market)?.r2 ?? 1) < 0.2);
assert('too little shared history', linkTo(wave.slice(0, 40), market) === null);
assert('flat coin has no link', linkTo(wave.map(([t]) => [t, 0]), market) === null);

/* splitting a move */
const split = splitMove(-6, -2, { beta: 1.5, r2: 0.6, days: 90 });
assert('split adds back to the move', near(split.market, -3) && near(split.own, -3));
assert('headline: market', describeSplit(-5, { market: -4, own: -1 }) === 'market');
assert('headline: own', describeSplit(9, { market: 1, own: 8 }) === 'own');
assert('headline: against', describeSplit(1, { market: -3, own: 4 }) === 'against');
assert('headline: both', describeSplit(-6, { market: -3, own: -3 }) === 'both');
assert('headline: small', describeSplit(0.2, { market: 0.5, own: -0.3 }) === 'small');

/* day changes */
const changes = parseDayChanges({ 'SOL-USD': { stats_24hour: { open: '100', last: '95' } }, 'ETH-EUR': { stats_24hour: { open: '1', last: '2' } }, 'X-USD': { stats_24hour: {} } });
assert('day change in percent', changes.size === 1 && near(changes.get('SOL'), -5));
assert('bad stats give nothing', parseDayChanges(null).size === 0);

/* news */
const art = (title: string, seendate = '20260101T100000Z', url = 'https://example.com/a') => ({ title, url, domain: 'example.com', seendate });
const items = parseNews(
  {
    articles: [
      art('Solana falls as traders retreat', '20260101T090000Z'),
      art('SOL ETF sees inflows', '20260101T110000Z'),
      art('Solana Falls as Traders Retreat !', '20260101T080000Z'),
      art('Bitcoin slips', '20260101T120000Z'),
      art('Sol of the party', '20260101T120000Z'),
      art('Solana scam', '20260101T120000Z', 'javascript:alert(1)'),
      art('Solana bad date', 'yesterday')
    ]
  },
  'Solana',
  'SOL'
);
assert('only headlines that name the coin, newest first, once each', items.length === 2 && items[0].title === 'SOL ETF sees inflows' && items[1].seenAt === '2026-01-01T09:00:00Z', JSON.stringify(items));
assert('a short ticker never matches alone', parseNews({ articles: [art('IP rights ruling')] }, 'Story', 'IP').length === 0);
assert('at most five', parseNews({ articles: Array.from({ length: 9 }, (_, i) => art(`Solana update number ${i}`)) }, 'Solana', 'SOL').length === 5);
assert('empty and broken answers', parseNews({}, 'Solana', 'SOL').length === 0 && parseNews(null, 'Solana', 'SOL').length === 0);
assert('tokenised titles are tidied', cleanTitle('Fight over $1 . 1B at Year - End , says Coinbase') === 'Fight over $1.1B at Year-End, says Coinbase', cleanTitle('Fight over $1 . 1B at Year - End , says Coinbase'));
assert('input is checked', validNewsInput('Shiba Inu', 'SHIB') && !validNewsInput('a" OR "b', 'X') && !validNewsInput('A', 'A') && !validNewsInput('Solana', 'S&L'));
assert('multi-word names are quoted', decodeURIComponent(newsUrl('Shiba Inu').replace(/\+/g, ' ')).includes('"Shiba Inu" (crypto'));

/* published record */
for (const [name, p] of Object.entries(LINK_STUDY)) {
  assert(`${name}: shares are percentages`, [p.explained, p.splitShare, p.explainedWhenSplit].every((v) => v > 0 && v <= 100));
  assert(`${name}: enough days`, p.coinDays > 10000);
}

console.log(`\nMarket link and news: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
