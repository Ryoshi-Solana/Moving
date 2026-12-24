import { altSeason, describeAltSeason, describeFunding, isCurrent, parseFearGreed, readFunding } from '@/lib/mood';
import { describeOdds, MIN_DOLLARS, oddsCase, readOdds, stepOf, VOL_STEPS, weekOf, type OddsTable } from '@/lib/odds';
import { ODDS_STUDY } from '@/lib/odds-study';
import type { Candle, GroupCoin } from '@/types';

let failed = 0;
let passed = 0;
function assert(name: string, condition: boolean, detail = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL: ${name} ${detail}`);
  }
}

const DAY = 86_400;
const days = (closes: number[], v = 5 * MIN_DOLLARS): Candle[] => closes.map((c, i) => ({ t: i * DAY, o: c, h: c, l: c, c, v }));

/* groups */
assert('a step opens at its own number', stepOf(0.0299) === 0 && stepOf(0.03) === 1 && stepOf(0.5) === VOL_STEPS.length);
assert('weeks are told apart', weekOf(0.3) === 'surge' && weekOf(-0.2) === 'slide' && weekOf(0.29) === 'usual' && weekOf(-0.19) === 'usual');
const flat = Array.from({ length: 40 }, () => 100);
const up = days([...flat.slice(1), 135]);
assert('the week runs from the close seven days back', Math.abs(oddsCase(up, 0.045)!.weekPct - 35) < 1e-9 && oddsCase(up, 0.045)!.week === 'surge' && oddsCase(up, 0.045)!.step === 2);
assert('an earlier day does not see later ones', oddsCase(up, 0.045, 38)!.weekPct === 0);
assert('no volatility, no group', oddsCase(up, null) === null);
assert('a pegged token has no group', oddsCase(up, 0.001) === null);
assert('a thin pair has no group', oddsCase(days(flat, MIN_DOLLARS / 2), 0.04) === null);
assert('missing volume counts as none', oddsCase(days(flat).map((c) => ({ ...c, v: null })), 0.04) === null);
assert('a missing day a week back gives no group', oddsCase(up.filter((_, i) => i !== up.length - 8), 0.04) === null);
assert('too short gives no group', oddsCase(days([1, 2, 3]), 0.04) === null);

const table: OddsTable = { usual: [null, { drop: 30, rise: 31, cases: 9 }, null, null, null, null], surge: [null, { drop: 60, rise: 61, cases: 5 }, null, null, null, null], slide: [] };
assert('the matching cell is read', readOdds(days(flat), 0.035, table)?.drop === 30);
assert('an empty cell gives nothing', readOdds(days(flat), 0.045, table) === null && readOdds(up, 0.045, table) === null);
assert('an unusual week comes with the ordinary one', readOdds(up, 0.035, table)?.usual?.drop === 30 && readOdds(days(flat), 0.035, table)?.usual === null);

/* words */
assert('one side clearly ahead', describeOdds({ drop: 50, rise: 42, week: 'usual' }).includes('drop') && describeOdds({ drop: 40, rise: 60, week: 'usual' }).includes('rise') && describeOdds({ drop: 40, rise: 60, week: 'slide' }).includes('bounce'));
assert('close calls stay open', describeOdds({ drop: 44, rise: 40, week: 'usual' }) === 'Open, both ways' && describeOdds({ drop: 20, rise: 24, week: 'usual' }) === 'Usually a quiet week' && describeOdds({ drop: 60, rise: 55, week: 'surge' }) === 'Wild, both ways');

/* the published table */
const cells = Object.values(ODDS_STUDY.table).flatMap((row) => [...row]).filter((c) => c !== null);
assert('every usual step is covered', ODDS_STUDY.table.usual.every((c) => c !== null) && ODDS_STUDY.table.usual.length === VOL_STEPS.length + 1);
assert('shares are shares', cells.every((c) => c.drop >= 0 && c.drop <= 100 && c.rise >= 0 && c.rise <= 100 && c.cases >= 120));
assert('the pooled share lies between the periods', cells.every((c) => c.drop >= Math.min(c.before.drop, c.since.drop) && c.drop <= Math.max(c.before.drop, c.since.drop)));
assert('wilder coins fall 10% more often', ODDS_STUDY.table.usual.every((c, i, all) => i === 0 || c!.drop >= all[i - 1]!.drop));

/* fear and greed */
const t0 = 1_798_070_400;
const index = { data: Array.from({ length: 31 }, (_, i) => ({ value: String(13 + i), value_classification: i ? 'Fear' : 'Extreme Fear', timestamp: String(t0 - i * DAY) })) };
const fear = parseFearGreed(index)!;
assert('newest reading and its label', fear.value === 13 && fear.label === 'Extreme Fear' && fear.weekAgo === 20);
assert('thirty days, oldest first', fear.line.length === 30 && fear.line[29] === 13 && fear.line[0] === 42);
assert('a broken answer is refused', parseFearGreed({}) === null && parseFearGreed({ data: [] }) === null && parseFearGreed({ data: [{ value: 'x' }] }) === null && parseFearGreed(null) === null);
assert('an old reading is not today’s', isCurrent(fear, (t0 + DAY) * 1000) && !isCurrent(fear, (t0 + 3 * DAY) * 1000));

/* funding */
const market = (name: string, funding: string, openInterest: string, isDelisted = false) => ({ u: { name, isDelisted }, c: { funding, openInterest, markPx: '1' } });
const book = [market('BTC', '0.0000125', '30000000'), market('kPEPE', '0.00005', '10000000'), market('SMALL', '0.01', '100'), market('OLD', '0.01', '90000000', true), market('SUI', '-0.00001', '10000000')];
const rates = readFunding([{ universe: book.map((m) => m.u) }, book.map((m) => m.c)])!;
assert('small and delisted markets are left out', rates.markets === 3 && rates.open === 50_000_000);
assert('the average is weighted by open positions', Math.abs(rates.yearly - (10.95 * 3 + 43.8 - 8.76) / 5) < 1e-6, String(rates.yearly));
assert('furthest from rest first, plain names', rates.extremes.map((r) => r.symbol).join() === 'PEPE,SUI');
assert('a broken answer gives nothing', readFunding(null) === null && readFunding([{}, []]) === null && readFunding([{ universe: [] }, []]) === null);
assert('funding in words', describeFunding(-1).includes('Shorts') && describeFunding(11).includes('Neither') && describeFunding(30).includes('crowded') && describeFunding(2).includes('Few'));

/* alt season */
const walk = (r: number, n = 90): Array<[number, number]> => Array.from({ length: n }, (_, i) => [i * DAY, r]);
const coin = (symbol: string, returns: Array<[number, number]>): GroupCoin => ({ symbol, volatility: 0.04, change24h: 0, returns });
const group = [coin('BTC', walk(0.001)), ...Array.from({ length: 12 }, (_, i) => coin(`A${i}`, walk(i < 9 ? 0.002 : -0.001))), coin('NEW', walk(0.01).slice(60))];
const season = altSeason(group)!;
assert('counts coins ahead of bitcoin', season.ahead === 9 && season.of === 12 && season.days === 90);
assert('a short history is not counted', season.best?.symbol !== 'NEW' && Math.abs(season.best!.pct - Math.expm1(0.18) * 100) < 1e-9);
assert('no bitcoin or too few coins, no season', altSeason(group.slice(1)) === null && altSeason(group.slice(0, 5)) === null);
assert('seasons in words', describeAltSeason({ ahead: 9, of: 12 }) === 'Alt season' && describeAltSeason({ ahead: 3, of: 12 }) === 'Bitcoin season' && describeAltSeason({ ahead: 6, of: 12 }) === 'Neither season');

console.log(`Odds and mood: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
