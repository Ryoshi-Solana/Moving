/**
 * Offline tests for the bias model (lib/signal.ts), its walk-forward backtest,
 * and the service gate (services/signal.ts) with a mocked Coinbase response.
 */

import { cacheClear } from '@/lib/cache';
import { BOARD_COINS, boardRow, breadth, rankByScore } from '@/lib/market-board';
import { atr, backtest, biasFromScore, biasTimeline, describeBacktest, HORIZON_DAYS, MIN_CANDLES, readSignal, rsi, scoreAt, sideOf, sma } from '@/lib/signal';
import { getSignal } from '@/services/bias';
import { parseTheme, resolveTheme } from '@/lib/theme';
import type { Candle } from '@/types';

let passed = 0;
let failed = 0;
function assert(label: string, cond: boolean, detail = ''): void {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

// Deterministic noise so the tests never flake.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const DAY = 86_400;
function series(n: number, drift: number, noise: number, seed = 1, start = 100, volume: number | null = 1_000_000): Candle[] {
  const rand = rng(seed);
  const t0 = Math.floor(Date.now() / 1000) - n * DAY;
  const out: Candle[] = [];
  let price = start;
  for (let i = 0; i < n; i++) {
    const open = price;
    price = Math.max(0.0001, price * (1 + drift + (rand() - 0.5) * noise));
    const hi = Math.max(open, price) * (1 + rand() * noise * 0.4);
    const lo = Math.min(open, price) * (1 - rand() * noise * 0.4);
    out.push({ t: t0 + i * DAY, o: open, h: hi, l: lo, c: price, v: volume === null ? null : volume * (1 + (rand() - 0.5) * 0.2) });
  }
  return out;
}

// ---- timeline ------------------------------------------------------------
{
  const c = series(200, 0, 0.06, 7);
  const tl = biasTimeline(c, 90)!;
  assert('timeline covers the last 90 days', tl.points.length === 90 && tl.points[89].t === c[199].t);
  assert('timeline ends on today\'s reading', tl.points[89].score === readSignal(c)!.score);
  const earlier = biasTimeline(c.slice(0, 180), 90)!;
  assert('a past day never changes with later data', earlier.points[89].score === tl.points.find((p) => p.t === c[179].t)!.score);
  const flips = tl.points.filter((p, i) => i > 0 && p.side !== tl.points[i - 1].side).length;
  assert('every side change is listed, newest first', flips <= tl.changes.length && tl.changes.length > 0 && tl.changes.every((x, i) => i === 0 || x.t < tl.changes[i - 1].t));
  assert('changes are real flips', tl.changes.every((x) => x.from !== x.to));
  const recent = tl.changes.filter((x) => x.t > c[199 - 7].t);
  assert('a week has not passed for recent changes', recent.every((x) => x.after === null));
  const old = tl.changes.find((x) => x.t <= c[199 - 7].t);
  const i = c.findIndex((x) => x.t === old?.t);
  assert('outcome is the close seven days later', !old || Math.abs(old.after! - (c[i + 7].c / c[i].c - 1) * 100) < 1e-9);
  assert('too little history has no timeline', biasTimeline(c.slice(0, 40)) === null);
}

// ---- market board --------------------------------------------------------
{
  const c = series(120, 0.01, 0.01, 3);
  const row = boardRow(BOARD_COINS[0], c)!;
  assert('board row matches the dossier reading', row.score === readSignal(c)!.score && row.symbol === 'BTC' && row.price === c[119].c);
  assert('7 and 30 day changes use closes', Math.abs(row.change7d - (c[119].c / c[112].c - 1) * 100) < 1e-9 && row.closes.length === 30);
  assert('an old venue is left off the board', boardRow(BOARD_COINS[0], c, c[119].t + 4 * DAY) === null);
  assert('a young coin is left off the board', boardRow(BOARD_COINS[0], series(40, 0, 0.02)) === null);
  const down = boardRow(BOARD_COINS[1], series(120, -0.01, 0.01, 4))!;
  const counts = breadth([row, down]);
  assert('breadth counts sides', counts.bullish === 1 && counts.bearish === 1 && counts.neutral === 0);
  assert('ranked most bullish first', rankByScore([down, row])[0].symbol === 'BTC');
}

// ---- theme ---------------------------------------------------------------
{
  assert('unknown stored theme follows the system', parseTheme('neon') === 'system' && parseTheme(null) === 'system');
  assert('explicit choice wins over the system', resolveTheme('dark', true) === 'dark' && resolveTheme('light', false) === 'light');
  assert('system choice follows the OS', resolveTheme('system', true) === 'light' && resolveTheme('system', false) === 'dark');
}

// ---- indicators ----------------------------------------------------------
{
  assert('sma of 1..5 over 3 ends at 4', sma([1, 2, 3, 4, 5], 3, 4) === 4);
  assert('sma null before the window fills', sma([1, 2], 3, 1) === null);
  const up = Array.from({ length: 40 }, (_, i) => 100 + i);
  assert('rsi is 100 on a pure rise', rsi(up, 14, 39) === 100);
  const down = Array.from({ length: 40 }, (_, i) => 100 - i);
  assert('rsi is 0 on a pure fall', Math.abs((rsi(down, 14, 39) as number) - 0) < 1e-9);
  const flat = Array.from({ length: 40 }, () => 100);
  assert('rsi is 50 when nothing moves', rsi(flat, 14, 39) === 50);
  const c = series(40, 0, 0.02);
  assert('atr is positive', (atr(c, 14, 39) as number) > 0);
  assert('atr null with too little data', atr(c, 14, 5) === null);
}

// ---- labels --------------------------------------------------------------
{
  assert('score 60 is bullish', biasFromScore(60) === 'bullish');
  assert('score 20 leans bullish', biasFromScore(20) === 'lean-bullish');
  assert('score 0 is neutral', biasFromScore(0) === 'neutral');
  assert('score -20 leans bearish', biasFromScore(-20) === 'lean-bearish');
  assert('score -60 is bearish', biasFromScore(-60) === 'bearish');
  assert('boundary 15 is a bullish side', sideOf(15) === 'bullish');
  assert('boundary -15 is a bearish side', sideOf(-15) === 'bearish');
  assert('14 is neutral', sideOf(14) === 'neutral');
}

// ---- readings ------------------------------------------------------------
{
  const up = readSignal(series(200, 0.012, 0.01, 3));
  assert('steady uptrend reads bullish', up !== null && up.score >= 40, `score ${up?.score}`);
  assert('uptrend has an invalidation below price', up !== null && up.levels.invalidation !== null && up.levels.invalidation < up.levels.price);
  assert('uptrend inputs mostly agree', up !== null && up.agreement.agreeing >= 3, JSON.stringify(up?.agreement));
  const down = readSignal(series(200, -0.012, 0.01, 4));
  assert('steady downtrend reads bearish', down !== null && down.score <= -40, `score ${down?.score}`);
  assert('downtrend invalidation is above price', down !== null && down.levels.invalidation !== null && down.levels.invalidation > down.levels.price);
  const flat = readSignal(series(200, 0, 0.004, 5));
  assert('flat market is not strongly directional', flat !== null && Math.abs(flat.score) < 60, `score ${flat?.score}`);
  if (flat && flat.bias === 'neutral') assert('neutral has no invalidation', flat.levels.invalidation === null);
  assert('support is at or below resistance', up !== null && up.levels.support <= up.levels.resistance);
  assert('support below price below resistance in a window', up !== null && up.levels.support <= up.levels.price && up.levels.price <= up.levels.resistance);
  assert('too little history gives no reading', readSignal(series(MIN_CANDLES - 1, 0.01, 0.01)) === null);
  assert('exactly the minimum gives a reading', readSignal(series(MIN_CANDLES, 0.01, 0.01)) !== null);
  const noVol = readSignal(series(200, 0.01, 0.01, 6, 100, null));
  assert('missing volume drops that input, not the reading', noVol !== null && noVol.components.length === 3 && !noVol.components.some((c) => c.key === 'volume'));
  const withVol = readSignal(series(200, 0.01, 0.01, 6));
  assert('volume input present when reported', withVol !== null && withVol.components.some((c) => c.key === 'volume'));
  assert('every component is within [-1, 1]', withVol !== null && withVol.components.every((c) => c.value >= -1 && c.value <= 1));
  assert('score is within [-100, 100]', withVol !== null && Math.abs(withVol.score) <= 100);
  const hot = readSignal(series(120, 0.03, 0.002, 7));
  assert('a relentless rally is flagged overbought', hot !== null && hot.stretched === 'overbought');
}

// ---- no look-ahead -------------------------------------------------------
{
  const a = series(220, 0.004, 0.02, 11);
  const b = a.map((c, i) => (i > 150 ? { ...c, o: c.o * 3, h: c.h * 3, l: c.l * 3, c: c.c * 3 } : c));
  const sa = scoreAt(a, 150);
  const sb = scoreAt(b, 150);
  assert('score at day i ignores every later candle', sa !== null && sb !== null && sa.score === sb.score);
  assert('scoring before warm-up returns null', scoreAt(a, 20) === null);
}

// ---- backtest ------------------------------------------------------------
{
  const c = series(260, 0.006, 0.03, 21);
  const reading = readSignal(c)!;
  const bt = backtest(c, reading.score)!;
  assert('backtest exists with enough history', bt !== null);
  assert('backtest counts every scored day once', bt.bullish.n + bt.bearish.n + bt.neutral.n === bt.days);
  assert('days = candles - warm-up - horizon', bt.days === c.length - 50 - HORIZON_DAYS + 1, `${bt.days}`);
  assert('hit rates are probabilities', [bt.bullish, bt.bearish, bt.neutral].every((b) => b.hitRate === null || (b.hitRate >= 0 && b.hitRate <= 1)));
  assert('effective windows are n / horizon rounded up', bt.bullish.effective === Math.ceil(bt.bullish.n / HORIZON_DAYS));
  assert('baseline up share is a probability', bt.baseline.upShare >= 0 && bt.baseline.upShare <= 1);
  assert('current side matches the reading', bt.currentSide === sideOf(reading.score));
  assert('too short a history gives no backtest', backtest(series(55, 0.01, 0.01), 20) === null);

  // A perfectly smooth rise: every bullish day must hit.
  const rise: Candle[] = Array.from({ length: 160 }, (_, i) => {
    const p = 100 * 1.01 ** i;
    return { t: i * DAY, o: p, h: p * 1.002, l: p * 0.998, c: p, v: 1_000_000 };
  });
  const rb = backtest(rise, 80)!;
  assert('on a smooth rise bullish days always hit', rb.bullish.n > 0 && rb.bullish.hitRate === 1, JSON.stringify(rb.bullish));
  assert('on a smooth rise the average forward return is positive', (rb.bullish.avgReturn as number) > 5);

  // Mirror: smooth fall, bearish days always hit (price lower after the horizon).
  const fall: Candle[] = Array.from({ length: 160 }, (_, i) => {
    const p = 100 * 0.99 ** i;
    return { t: i * DAY, o: p, h: p * 1.002, l: p * 0.998, c: p, v: 1_000_000 };
  });
  const fb = backtest(fall, -80)!;
  assert('on a smooth fall bearish days always hit', fb.bearish.n > 0 && fb.bearish.hitRate === 1, JSON.stringify(fb.bearish));

  const text = describeBacktest(bt, 'TEST');
  assert('description names the asset and the horizon', text.includes('TEST') && text.includes(`${HORIZON_DAYS}`));
  assert('description states the random-guess baseline for a directional reading', bt.currentSide === 'neutral' || text.includes('every single day'));
  assert('a clear edge is stated in points', describeBacktest({ ...rb, currentSide: 'bullish', reliable: true, baseline: { upShare: 0.5, avgReturn: 0 } }, 'X').includes('points better'));
  assert('no edge is said plainly', describeBacktest({ ...rb, currentSide: 'bullish', reliable: true, baseline: { upShare: 1, avgReturn: 0 } }, 'X').includes('No meaningful edge'));
  const fake = { ...rb, currentSide: 'bullish' as const, reliable: false };
  assert('few windows are called out as unreliable', describeBacktest(fake, 'X').includes('too few'));
}

// ---- service gate (mocked Coinbase) -------------------------------------
async function main(): Promise<void> {
  const realFetch = globalThis.fetch;
  const candles = series(260, 0.004, 0.02, 31);
  const rows = (cs: Candle[]) => [...cs].reverse().map((c) => [c.t, c.l, c.h, c.o, c.c, (c.v ?? 0) / c.c]);
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(JSON.stringify(rows(candles)), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;

  try {
    cacheClear();
    const price = candles[candles.length - 1].c;
    const ok = await getSignal({ provider: 'coinbase', product: 'TEST-USD' }, price);
    assert('verified venue yields a reading', ok.status === 'ok' && ok.reading !== null && ok.backtest !== null, ok.status);
    assert('response reports the candle count and venue', ok.candles === 260 && ok.venue.includes('TEST-USD'));
    const again = await getSignal({ provider: 'coinbase', product: 'TEST-USD' }, price);
    assert('second call is served from cache', calls === 1 && again.status === 'ok');

    const wrong = await getSignal({ provider: 'coinbase', product: 'TEST-USD' }, price * 2);
    assert('a venue that disagrees with the quote produces no bias', wrong.status === 'mismatch' && wrong.reading === null && wrong.backtest === null);

    cacheClear();
    globalThis.fetch = (async () => new Response(JSON.stringify(rows(series(40, 0.01, 0.01, 2))), { status: 200 })) as typeof fetch;
    const short = series(40, 0.01, 0.01, 2);
    const thin = await getSignal({ provider: 'coinbase', product: 'NEW-USD' }, short[short.length - 1].c);
    assert('a young asset is reported as insufficient history', thin.status === 'insufficient' && thin.reading === null, thin.status);

    cacheClear();
    globalThis.fetch = (async () => new Response('nope', { status: 500 })) as typeof fetch;
    const down = await getSignal({ provider: 'coinbase', product: 'DOWN-USD' }, 1);
    assert('an upstream outage degrades to unavailable', down.status === 'unavailable' && down.reading === null);

    cacheClear();
    globalThis.fetch = (async () => new Response('[]', { status: 200 })) as typeof fetch;
    const empty = await getSignal({ provider: 'coinbase', product: 'NONE-USD' }, 1);
    assert('no candles is unavailable, not a crash', empty.status === 'unavailable');
  } finally {
    globalThis.fetch = realFetch;
  }

  console.log(`Signal model: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void main();
