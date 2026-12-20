/** Offline tests for lib/alerts.ts: direction, triggering, storage parsing, caps. */

import { addAlert, ALERT_KEYS_MAX, ALERT_MAX, directionFor, dueAlerts, makeAlert, markTriggered, parseAlerts, pendingKeys, removeAlert } from '@/lib/alerts';
import type { PriceAlert } from '@/types';

let passed = 0;
let failed = 0;
function assert(label: string, cond: boolean, detail = ''): void {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const SOL = { key: 'cmc:5426' as const, symbol: 'SOL', name: 'Solana' };
const NOW = '2026-12-20T10:00:00.000Z';

assert('a level above price is an "above" alert', directionFor(70, 60) === 'above');
assert('a level below price is a "below" alert', directionFor(50, 60) === 'below');

const up = makeAlert(SOL, 64.2, 59.5, 'Resistance', NOW)!;
const down = makeAlert(SOL, 55, 59.5, 'Support', NOW)!;
assert('alert is created pending', up.triggeredAt === null && up.direction === 'above');
assert('level equal to price is refused', makeAlert(SOL, 59.5, 59.5, 'Custom', NOW) === null);
assert('non-positive level is refused', makeAlert(SOL, 0, 59.5, 'Custom', NOW) === null && makeAlert(SOL, -1, 59.5, 'Custom', NOW) === null);
assert('NaN level is refused', makeAlert(SOL, NaN, 59.5, 'Custom', NOW) === null);
assert('ids differ by level and direction', up.id !== down.id);

// triggering
assert('price below an "above" level does not trigger', dueAlerts([up], { 'cmc:5426': 63 }).length === 0);
assert('price at the level triggers', dueAlerts([up], { 'cmc:5426': 64.2 }).length === 1);
assert('price past the level triggers', dueAlerts([up], { 'cmc:5426': 70 }).length === 1);
assert('a "below" alert triggers on a drop', dueAlerts([down], { 'cmc:5426': 54.9 }).length === 1);
assert('a "below" alert ignores a rise', dueAlerts([down], { 'cmc:5426': 80 }).length === 0);
assert('a missing price never triggers', dueAlerts([up, down], {}).length === 0);
assert('a null price never triggers', dueAlerts([up], { 'cmc:5426': null }).length === 0);
assert('another asset\'s price does not trigger', dueAlerts([up], { 'cmc:1': 999 }).length === 0);

const due = dueAlerts([up, down], { 'cmc:5426': 65 });
const marked = markTriggered([up, down], due, { 'cmc:5426': 65 }, NOW);
assert('only the due alert is marked', marked[0].triggeredAt === NOW && marked[0].triggeredPrice === 65 && marked[1].triggeredAt === null);
assert('a triggered alert never fires twice', dueAlerts(marked, { 'cmc:5426': 70 }).length === 0);

// list operations
assert('adding the same alert twice keeps one', addAlert(addAlert([], up), up).length === 1);
assert('remove drops by id', removeAlert([up, down], up.id).length === 1 && removeAlert([up, down], up.id)[0].id === down.id);
assert('pending keys skip triggered alerts', pendingKeys(marked).length === 1 && pendingKeys(marked)[0] === 'cmc:5426');
assert('pending keys are distinct', pendingKeys([up, makeAlert(SOL, 80, 59.5, 'Custom', NOW)!]).length === 1);

let many: PriceAlert[] = [];
for (let i = 1; i <= ALERT_MAX + 5; i++) many = addAlert(many, makeAlert({ key: `cmc:${i}`, symbol: `C${i}`, name: `Coin ${i}` }, 100 + i, 50, 'Custom', NOW)!);
assert('the list is capped', many.length === ALERT_MAX);
let manyKeys: PriceAlert[] = [];
for (let i = 1; i <= ALERT_KEYS_MAX + 4; i++) manyKeys = addAlert(manyKeys, makeAlert({ key: `cmc:${i}`, symbol: `C${i}`, name: `Coin ${i}` }, 100 + i, 50, 'Custom', NOW)!);
assert('one poll prices at most the per-call key cap', pendingKeys(manyKeys).length === ALERT_KEYS_MAX);

// full list drops a triggered alert before a pending one
const full = Array.from({ length: ALERT_MAX }, (_, i) => makeAlert({ key: `cmc:${i + 1}`, symbol: 'X', name: 'X' }, 100 + i, 50, 'Custom', NOW)!);
full[ALERT_MAX - 1] = { ...full[ALERT_MAX - 1], triggeredAt: NOW, triggeredPrice: 1 };
const after = addAlert(full, makeAlert({ key: 'cmc:999', symbol: 'N', name: 'New' }, 10, 5, 'Custom', NOW)!);
assert('adding to a full list evicts a triggered alert first', after.length === ALERT_MAX && after.every((a) => a.triggeredAt === null));

// storage
assert('round trip through JSON', parseAlerts(JSON.stringify([up, down])).length === 2);
assert('garbage is ignored', parseAlerts('nope').length === 0 && parseAlerts('{"a":1}').length === 0 && parseAlerts(null).length === 0);
assert('an entry with a bad key is dropped', parseAlerts(JSON.stringify([{ ...up, key: 'cmc:0' }])).length === 0);
assert('an entry with a bad direction is dropped', parseAlerts(JSON.stringify([{ ...up, direction: 'sideways' }])).length === 0);
assert('an entry with a negative level is dropped', parseAlerts(JSON.stringify([{ ...up, level: -3 }])).length === 0);
assert('an oversized stored list is truncated', parseAlerts(JSON.stringify(Array.from({ length: 60 }, () => up))).length === ALERT_MAX);
assert('DEX keys are accepted', parseAlerts(JSON.stringify([{ ...up, key: 'dex:solana:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' }])).length === 1);

console.log(`Alerts: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
