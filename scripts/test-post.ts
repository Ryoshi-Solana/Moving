import { postCaption, postFacts, worthPosting } from '@/lib/post';

let passed = 0;
let failed = 0;
function assert(label: string, ok: boolean) {
  if (ok) passed++;
  else {
    failed++;
    console.error(`  FAIL: ${label}`);
  }
}

const start = Date.UTC(2026, 11, 26, 0, 30) / 1000;
const moved = { symbol: 'TAO', name: 'Bittensor', id: 1, price: 1, dayPct: 5.44, headline: 'TAO jumped on its own at 00:30 UTC', line: [0, 5], move: { start, end: start + 3900, pct: 3.59, marketPct: 0.48 } };
const quiet = { ...moved, dayPct: -5.17, move: null };

const facts = postFacts(moved, start + 7200);
assert('a clear stretch leads', facts.pct === '+3.6%' && facts.window === 'in 1h 5m' && facts.market === '+0.5%' && facts.when === 'Dec 26, from 00:30 UTC');
assert('otherwise the day', postFacts(quiet, start).pct === '-5.2%' && postFacts(quiet, start).window === 'in 24 hours' && postFacts(quiet, start).market === null);
const caption = postCaption(moved, start, 'https://example.com');
assert('caption states the move and links the coin', caption.includes('$TAO +3.6% in 1h 5m') && caption.includes('https://example.com/?q=TAO'));
assert('one cashtag only', (caption.match(/\$[A-Z]/g) ?? []).length === 1);
assert('caption fits a post on X', caption.replace(/https:\S+/, 'x'.repeat(23)).length <= 280);
assert('no market line when unmeasured', !postCaption(quiet, start, 'https://example.com').includes('typical'));
assert('small days are left out', worthPosting(moved) && !worthPosting({ ...quiet, dayPct: 1.9 }));

console.log(`Post: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
