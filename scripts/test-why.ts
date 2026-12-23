import { BURST_STUDY } from '@/lib/burst-study';
import { DAY_BARS, STEP, findBurst, toSeries, volumeMultiple } from '@/lib/burst';
import { ownMovers } from '@/lib/market-link';
import { peersOf } from '@/lib/sectors';
import { RELEASES, newYork, releaseAt } from '@/lib/us-releases';
import { duration, explain, readOpenInterest, readPremium, readWallets, type WhyInput } from '@/lib/why';
import { parseFeed, relevant } from '@/lib/feed';
import type { Candle, GroupCoin } from '@/types';

let failed = 0;
let passed = 0;
function assert(name: string, condition: boolean, detail: unknown = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL: ${name}`, detail);
  }
}
const near = (a: number | null | undefined, b: number, eps = 1e-6) => typeof a === 'number' && Math.abs(a - b) < eps;

/* a repeatable noisy day */
let seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const noise = (size: number) => Array.from({ length: DAY_BARS + 1 }, (_, i) => (i === 0 ? 0 : (rnd() - 0.5) * 2 * size));
const T0 = Date.UTC(2026, 11, 1, 0, 0) / 1000;
const seriesOf = (returns: number[], t0 = T0) => {
  let p = 100;
  return { t0, close: returns.map((r) => (p *= Math.exp(r))), volume: returns.map(() => 10) };
};
const add = (base: number[], from: number, to: number, total: number) => base.map((r, i) => (i >= from && i < to ? r + total / (to - from) : r));

/* series */
const candle = (t: number, c: number): Candle => ({ t, o: c, h: c, l: c, c, v: 5 });
const gappy = toSeries(Array.from({ length: 200 }, (_, i) => i).filter((i) => i !== 50).map((i) => candle(T0 + i * STEP, 100 + i)));
assert('a day has one bar to measure from', gappy?.close.length === DAY_BARS + 1);
const hole = gappy ? Math.round((T0 + 50 * STEP - gappy.t0) / STEP) : 0;
assert('a bar without trades repeats the last price and has no volume', gappy?.close[hole] === 149 && gappy.volume[hole] === 0);
assert('too few candles give nothing', toSeries([candle(T0, 1)]) === null && toSeries([]) === null);

/* finding the moment */
const jump = findBurst(add(noise(0.001), 100, 101, 0.03));
assert('one-bar jump is found', jump?.isDistinct === true && jump.from === 100, jump);
const run = findBurst(add(noise(0.001), 150, 174, -0.04));
assert('steady run down is found', run?.isDistinct === true && run.direction === -1 && Math.abs(run.from - 150) <= 4 && Math.abs(run.to - 174) <= 4, run);
let alarms = 0;
for (let i = 0; i < 120; i++) if (findBurst(noise(0.001))?.isDistinct) alarms += 1;
assert('pure noise rarely has a moment', alarms <= 12, alarms);
assert('flat price has none', findBurst(new Array(289).fill(0)) === null);
const same = add(noise(0.001), 40, 60, 0.02);
assert('same data, same answer', JSON.stringify(findBurst(same)) === JSON.stringify(findBurst(same)));
assert('volume multiple', near(volumeMultiple([...new Array(90).fill(1), ...new Array(10).fill(5)], 90, 100), 5));
assert('no multiple when there is no rest of the day', volumeMultiple([1, 1, 1], 0, 2) === null);

/* release clock */
assert('winter: 08:30 in New York is 13:30 UTC', newYork('2026-12-10', 510) === Date.UTC(2026, 11, 10, 13, 30) / 1000);
assert('summer: 08:30 in New York is 12:30 UTC', newYork('2026-06-10', 510) === Date.UTC(2026, 5, 10, 12, 30) / 1000);
assert('clocks change on 8 March 2026', newYork('2026-03-06', 510) % 86400 === 13.5 * 3600 && newYork('2026-03-11', 510) % 86400 === 12.5 * 3600);
assert('no release on a weekend, none twice', RELEASES.every((r) => ![0, 6].includes(new Date(r.t * 1000).getUTCDay())) && new Set(RELEASES.map((r) => r.kind + r.t)).size === RELEASES.length);
const cpi = newYork('2026-12-10', 510);
assert('release window', releaseAt(cpi + 600)?.kind === 'cpi' && releaseAt(cpi + 3600) === null && releaseAt(cpi - 1200) === null);

/* futures */
const hours = (quiet: number, during: number) => [...Array.from({ length: 200 }, (_, i) => ({ t: T0 - (199 - i) * 3600, premium: quiet * (1 + (i % 7) / 10) })), { t: T0 + 3600, premium: during }];
assert('premium far above its past is leverage', readPremium(hours(-0.0001, 0.002), T0, T0 + 3600, 1)?.kind === 'leverage');
assert('futures below spot in a rise is spot buying', readPremium(hours(0.0001, -0.0004), T0, T0 + 3600, 1)?.kind === 'spot');
assert('an ordinary premium says nothing', readPremium(hours(0.0004, 0.0004), T0, T0 + 3600, 1) === null);
assert('too little history says nothing', readPremium([{ t: T0 + 3600, premium: 0.01 }], T0, T0 + 3600, 1) === null);
assert('open interest change', near(readOpenInterest([{ t: T0, coins: 100 }, { t: T0 + 3600, coins: 90 }], T0, T0 + 3600), -0.1));
assert('open interest without a start', readOpenInterest([{ t: T0 + 100, coins: 1 }], T0, T0 + 3600) === null);

/* wallets */
const trades = [
  { t: T0 + 10, wallet: 'whale', side: 1 as const, usd: 500 },
  { t: T0 + 20, wallet: 'flip', side: 1 as const, usd: 900 },
  { t: T0 + 30, wallet: 'flip', side: -1 as const, usd: 900 },
  { t: T0 - 50, wallet: 'early', side: 1 as const, usd: 9999 }
];
const wallets = readWallets(trades, false, T0, T0 + 60, 1, 2000);
assert('net buyer found, round trips and earlier trades ignored', wallets?.top.wallet === 'whale' && near(wallets.topShare, 0.25), wallets);
assert('a cut-off trade list gives no share', readWallets(trades.slice(0, 3), true, T0, T0 + 60, 1, 2000) === null);

/* the whole report */
const input = (over: Partial<WhyInput>): WhyInput => ({
  now: T0 + 400 * STEP, symbol: 'ABC', venue: 'Coinbase ABC-USD', venueUrl: 'https://www.coinbase.com', isDex: false, series: seriesOf(noise(0.0005)), market: noise(0.0003), link: null, dayChanges: null,
  premium: null, openInterest: null, btcPremium: null, btcOpenInterest: null, headlines: [], trades: null, tradesCapped: false, promotions: null, releases: [], ...over
});
const quiet = explain(input({ series: seriesOf(new Array(289).fill(0).map((_, i) => (i % 2 ? 0.0002 : -0.0002))) }));
assert('quiet day', quiet.cause === 'quiet' && quiet.move === null && quiet.findings.length === 0, quiet.headline);
const alone = explain(input({ series: seriesOf(add(noise(0.0005), 100, 106, 0.09)) }));
assert('alone', alone.cause === 'own' && /jumped on its own at 08:/.test(alone.headline), alone.headline);
assert('alone and unexplained says so', alone.summary.includes('None of the checks here explains it'));
const together = explain(input({ series: seriesOf(add(noise(0.0005), 100, 112, -0.05)), market: add(noise(0.0003), 100, 112, -0.045) }));
assert('with the market', together.cause === 'market' && together.headline.startsWith('The whole market fell'), together.headline);
const start = T0 + 160 * STEP;
const onRelease = { series: seriesOf(add(noise(0.0005), 160, 172, 0.05)), market: add(noise(0.0003), 160, 172, 0.045), releases: [{ kind: 'cpi' as const, t: start }] };
const released = explain(input(onRelease));
assert('release at the start of a market move', released.cause === 'release' && released.findings[0].grade === 'timing', released.headline);
assert('a release does not explain a move the market skipped', explain(input({ ...onRelease, market: noise(0.0003) })).cause === 'own');
const wrongTime = explain(input({ ...onRelease, releases: [{ kind: 'cpi', t: start - 6 * 3600 }] }));
assert('a release hours earlier is ruled out by name', wrongTime.cause === 'market' && wrongTime.checked.some((c) => c.includes('CPI')), wrongTime.checked);
const whale = explain(input({ isDex: true, series: { ...seriesOf(add(noise(0.0005), 100, 106, 0.3)) }, trades: [{ t: T0 + 102 * STEP, wallet: 'ABCDEFGHIJKLMNOP', side: 1, usd: 40 }], promotions: [{ t: T0 + 90 * STEP, type: 'tokenProfile' }] }));
assert('wallet and paid promotion on a pool', whale.cause === 'wallet' && whale.findings.some((f) => f.id === 'promotion' && f.title.includes('before the move began')), whale.findings);
const zec = explain(input({ symbol: 'ZEC', series: seriesOf(add(noise(0.0005), 100, 112, 0.3)), dayChanges: new Map([['ZEC', 34], ['DASH', 9], ['ZEN', 11], ['ROSE', 8], ['BTC', 1], ['ETH', 1], ['SOL', 1], ['ADA', 1], ['XRP', 1], ['LTC', 1]]) }));
assert('sector lead', zec.cause === 'sector' && zec.headline === 'ZEC led a rise in privacy coins', zec.headline);
const news = explain(input({ series: seriesOf(add(noise(0.0005), 100, 106, 0.09)), headlines: [{ title: 'ABC does a thing', url: 'https://dailyhodl.com/a', source: 'The Daily Hodl', t: T0 + 99 * STEP }, { title: 'ABC much later', url: 'https://dailyhodl.com/b', source: 'The Daily Hodl', t: T0 + 200 * STEP }] }));
assert('only the headline near the move is shown', news.findings.filter((f) => f.id.startsWith('headline')).length === 1);
for (const r of [quiet, alone, together, released, whale, zec, news]) assert('no broken numbers in the text', !/NaN|undefined|null|Infinity|—/.test(JSON.stringify([r.headline, r.summary, r.findings, r.checked, r.short])), r.summary);
assert('chart ends on the day change', near(alone.line[alone.line.length - 1], alone.dayPct, 0.01) && alone.line.length === DAY_BARS + 1);

const early = explain(input({ now: T0 + 289 * STEP - 120, series: seriesOf(add(noise(0.0005), 283, 289, 0.09)) }));
assert('no time shown lies in the future', early.asOf === T0 + 289 * STEP - 120 && early.move !== null && early.move.end <= early.asOf && early.move.isRunning, early.move);

const blind = explain(input({ series: seriesOf(add(noise(0.0005), 100, 106, 0.09)), market: null }));
assert('without the market it never claims the coin moved alone', !/alone|on its own/.test(blind.short + blind.headline) && !blind.summary.includes('None of the checks') && blind.checked.some((c) => c.includes('could not be read')), [blind.short, blind.headline]);

/* text and lists */
assert('durations', duration(300) === '5 min' && duration(3600) === '1h' && duration(8400) === '2h 20m');
assert('peers leave the coin out', peersOf('zec')?.peers.includes('ZEC') === false && peersOf('BTC') === null);
const feed = parseFeed('<rss><item><title><![CDATA[Zcash &amp; friends]]></title><link>https://dailyhodl.com/x</link><pubDate>Mon, 21 Dec 2026 17:03:21 +0000</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Mon, 21 Dec 2026 17:03:21 +0000</pubDate></item><item><title>Paid</title><link>https://dailyhodl.com/y</link><category><![CDATA[Press Releases]]></category><pubDate>Mon, 21 Dec 2026 17:03:21 +0000</pubDate></item><item><title>Elsewhere</title><link>https://evil.example/x</link><pubDate>Mon, 21 Dec 2026 17:03:21 +0000</pubDate></item></rss>', 'The Daily Hodl', 'dailyhodl.com');
assert('feed: decoded, unsafe, paid and foreign links dropped', feed.length === 1 && feed[0].title === 'Zcash & friends', feed);
assert('headline must name the coin', relevant(feed, 'Zcash').length === 1 && relevant(feed, 'Cash').length === 0 && relevant(feed, 'a(b').length === 0);

/* moving on their own */
const wave = Array.from({ length: 90 }, (_, i): [number, number] => [i * 86400, Math.sin(i) * 0.03]);
const group: GroupCoin[] = Array.from({ length: 20 }, (_, i) => ({ symbol: `C${i}`, volatility: 0.03, change24h: 2, returns: wave }));
assert('nobody stands out when all move alike', ownMovers(group).length === 0);
const odd = ownMovers([...group, { symbol: 'ODD', volatility: 0.03, change24h: -10, returns: wave }]);
assert('the odd one out is listed with its own part', odd.length === 1 && odd[0].symbol === 'ODD' && near(odd[0].own, -12), odd);

/* published record */
assert('study covers real days', BURST_STUDY.daysRead > 1000 && BURST_STUDY.falseAlarms < 10 && BURST_STUDY.withMainMove > BURST_STUDY.falseAlarms);
assert('releases beat ordinary days', BURST_STUDY.cpi.firstFiveMinutes > BURST_STUDY.ordinaryMorning.firstFiveMinutes && BURST_STUDY.fed.firstFiveMinutes > BURST_STUDY.ordinaryAfternoon.firstFiveMinutes);

console.log(`\nWhy it moved: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
