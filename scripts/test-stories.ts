import { arrange, headlinePct, pickMovers, thin } from '@/lib/stories';
import type { Story } from '@/types';

let failed = 0;
let passed = 0;
function assert(name: string, condition: boolean, detail = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.error(`FAIL: ${name} ${detail}`);
  }
}

const coin = (symbol: string, change: number, dollarVolume = 1e9) => ({ symbol, change, dollarVolume });
const story = (symbol: string, dayPct: number, movePct: number | null = null): Story => ({
  symbol, name: symbol, id: 1, price: 1, dayPct, headline: '', line: [0, dayPct],
  move: movePct === null ? null : { start: 0, end: 300, pct: movePct, marketPct: null }
});
const names = (list: Story[]) => list.map((s) => s.symbol).join();

/* choosing coins */
assert('largest moves first, either direction', pickMovers([coin('A', 3), coin('B', -9), coin('C', 5)], 2).join() === 'B,C');
assert('bitcoin is added separately', !pickMovers([coin('BTC', 50), coin('A', 1)], 2).includes('BTC'));
assert('thin coins are left out', pickMovers([coin('A', 90, 1e6), coin('B', 1)], 2).join() === 'B');
assert('a missing change is left out', pickMovers([coin('A', NaN), coin('B', 1)], 2).join() === 'B');
assert('one seat for the other direction', pickMovers([coin('A', 9), coin('B', 8), coin('C', 7), coin('D', -2)], 3).join() === 'A,B,D');
assert('a tiny opposite move gets no seat', pickMovers([coin('A', 9), coin('B', 8), coin('D', -1)], 2).join() === 'A,B');
assert('no coins, no movers', pickMovers([], 3).length === 0);

/* order */
const six = [story('BTC', 3, 4), story('A', 30), story('B', 16, 38), story('C', -17, -12), story('D', 8, 9), story('E', 2)];
assert('clear move leads, then BTC, contrast, size', names(arrange(six)) === 'B,BTC,C,A,D,E', names(arrange(six)));
assert('without a clear move the largest day leads', arrange([story('BTC', 1, 5), story('A', 2), story('B', -4)])[0].symbol === 'B');
assert('a gap in the set falls back to three', arrange(six.slice(0, 5)).length === 3);
assert('two become one', arrange(six.slice(0, 2)).length === 1);
assert('bitcoin alone still leads', names(arrange([story('BTC', 1)])) === 'BTC');
assert('nothing in, nothing out', arrange([]).length === 0);
assert('no coin appears twice', new Set(arrange(six).map((s) => s.symbol)).size === 6);
assert('the lead figure is its move', headlinePct(story('B', 16, 38)) === 38 && headlinePct(story('E', 2)) === 2);

/* small charts */
const line = Array.from({ length: 288 }, (_, i) => (i === 101 ? 40 : i === 203 ? -9 : i / 100));
const small = thin(line);
assert('thinned', small.length <= 97 && small.length >= 90, String(small.length));
assert('ends and extremes survive', small[0] === 0 && small[small.length - 1] === 2.87 && Math.max(...small) === 40 && Math.min(...small) === -9);
assert('short lines are only rounded', thin([0, 1.23456]).join() === '0,1.23');

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
