/**
 * Why a coin moved, assembled from things that can be measured.
 *
 * It finds the stretch that carried the day's move, then asks in turn: did the
 * whole market do this at the same minute, did the coin's group, did a
 * scheduled release or headline land just before, was it leverage or spot, and
 * did a few wallets do it. Each finding says whether it was measured or is only
 * a match in time. When nothing explains the move, that is the answer.
 *
 * Pure functions. services/why-report.ts does the fetching.
 */
import { BURST_STUDY } from '@/lib/burst-study';
import { STEP, findBurst, logReturns, sumOf, toPct, volumeMultiple, type Burst, type Series } from '@/lib/burst';
import { formatCompactUsd, formatPercent } from '@/lib/format';
import { LINK_MIN_R2, describeSplit, median, splitMove } from '@/lib/market-link';
import { peersOf } from '@/lib/sectors';
import { RELEASE_LABEL, releaseAt, type Release } from '@/lib/us-releases';
import type { MarketLink, WhyFinding, WhyReport } from '@/types';

/** One hourly reading of a perpetual future: how far it traded from spot. */
export interface PremiumHour {
  /** End of the hour, unix seconds. */
  t: number;
  /** Fraction above (+) or below (-) spot. */
  premium: number;
}

export interface OpenInterest {
  t: number;
  /** Open positions in coins at the start of the bar. */
  coins: number;
}

export interface Headline {
  title: string;
  url: string;
  source: string;
  t: number;
}

export interface PoolTrade {
  t: number;
  wallet: string;
  side: 1 | -1;
  usd: number;
}

export interface WhyInput {
  /** Unix seconds. The last bar may still be filling, so no time shown may lie past this. */
  now: number;
  symbol: string;
  venue: string;
  venueUrl: string;
  isDex: boolean;
  series: Series;
  /** Median 5-minute log return of the large coins, on the same bars as `series`. */
  market: number[] | null;
  link: MarketLink | null;
  /** 24h changes in percent for every listed coin. */
  dayChanges: Map<string, number> | null;
  premium: PremiumHour[] | null;
  openInterest: OpenInterest[] | null;
  /** Bitcoin's own futures readings, used when the whole market moved. */
  btcPremium: PremiumHour[] | null;
  btcOpenInterest: OpenInterest[] | null;
  headlines: Headline[] | null;
  trades: PoolTrade[] | null;
  /** The pool returned as many trades as it can, so older ones are missing. */
  tradesCapped: boolean;
  /** When a DexScreener profile or ad was paid for, unix seconds. */
  promotions: Array<{ t: number; type: string }> | null;
  releases: Release[];
}

/** A day smaller than this, with no larger swing inside it, needs no explaining. */
const QUIET_PCT = 1;
/** A sector has to beat the market by this many points to count as a group move. */
const SECTOR_LEAD = 2;
const SECTOR_MIN_PEERS = 3;
/** Smallest futures premium worth calling leverage (0.03%). */
const PREMIUM_MIN = 0.0003;
/** Chance of passing by luck, shared out over the hours looked at. */
const PREMIUM_LUCK = 0.05;
/** Fewest hours of history to rank a premium against. */
const PREMIUM_MIN_HOURS = 120;
/** A drop in open positions this large counts as positions being closed. */
const OI_MIN = 0.02;
const WALLET_TOP = 0.15;
const WALLET_THREE = 0.3;
const HOUR = 3600;

const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const points = (v: number) => formatPercent(v);
const verb = (direction: number, up: string, down: string) => (direction > 0 ? up : down);

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** "12 minutes before the move began" */
function offset(event: number, start: number): string {
  const minutes = Math.round((start - event) / 60);
  if (Math.abs(minutes) < 5) return 'as the move began';
  return `${duration(Math.abs(minutes) * 60)} ${minutes > 0 ? 'before' : 'after'} the move began`;
}

/** How a futures premium during the move compares with the hours before it. */
export function readPremium(hours: PremiumHour[] | null, start: number, end: number, direction: 1 | -1) {
  if (!hours) return null;
  const during = hours.filter((h) => h.t > start && h.t < end + HOUR);
  const before = hours.filter((h) => h.t <= start);
  if (during.length === 0 || before.length < PREMIUM_MIN_HOURS) return null;
  const along = (h: PremiumHour) => direction * h.premium;
  const peak = during.reduce((a, b) => (along(b) > along(a) ? b : a));
  const rank = before.filter((h) => along(h) < along(peak)).length / before.length;
  if (along(peak) >= PREMIUM_MIN && 1 - rank <= PREMIUM_LUCK / during.length) return { kind: 'leverage' as const, premium: peak.premium, rank, days: Math.round(before.length / 24) };
  if (during.every((h) => along(h) <= 0)) return { kind: 'spot' as const, premium: peak.premium, rank, days: Math.round(before.length / 24) };
  return null;
}

/** Change in open positions across the move, as a fraction. */
export function readOpenInterest(rows: OpenInterest[] | null, start: number, end: number): number | null {
  if (!rows || rows.length === 0) return null;
  const at = (t: number) => {
    let found: OpenInterest | null = null;
    for (const r of rows) if (r.t <= t) found = r;
    return found;
  };
  const a = at(start);
  const b = at(end);
  return a && b && a.coins > 0 && b.t > a.t ? b.coins / a.coins - 1 : null;
}

/** Net buying or selling per wallet inside the move, in the move's direction. */
export function readWallets(trades: PoolTrade[] | null, capped: boolean, start: number, end: number, direction: 1 | -1, volume: number) {
  if (!trades || trades.length === 0 || !(volume > 0)) return null;
  // With older trades cut off, the start of the move is unseen and shares would mislead.
  if (capped && Math.min(...trades.map((t) => t.t)) > start) return null;
  const net = new Map<string, number>();
  for (const t of trades) if (t.t >= start && t.t <= end) net.set(t.wallet, (net.get(t.wallet) ?? 0) + t.side * t.usd);
  const ranked = [...net].map(([wallet, usd]) => ({ wallet, usd: direction * usd })).filter((w) => w.usd > 0).sort((a, b) => b.usd - a.usd);
  if (ranked.length === 0) return null;
  const three = ranked.slice(0, 3).reduce((s, w) => s + w.usd, 0);
  return { top: ranked[0], topShare: Math.min(1, ranked[0].usd / volume), threeShare: Math.min(1, three / volume), wallets: ranked.length };
}

/** Which release study to quote for a kind of release. */
function releaseRecord(kind: Release['kind']): string {
  const record = BURST_STUDY[kind];
  const ordinary = kind === 'fed' ? BURST_STUDY.ordinaryAfternoon : BURST_STUDY.ordinaryMorning;
  return `Since 2024 Bitcoin has typically moved ${record.firstFiveMinutes}% in the five minutes after one, against ${ordinary.firstFiveMinutes}% at the same time on an ordinary weekday. The day's main move began with it on ${record.hits} of ${record.days} such days.`;
}

const PROMOTION: Record<string, string> = { tokenProfile: 'a token profile', tokenAd: 'an advert', trendingBarAd: 'a trending-bar advert', communityTakeover: 'a community takeover' };

function futuresFindings(who: string, premium: PremiumHour[] | null, openInterest: OpenInterest[] | null, start: number, end: number, direction: 1 | -1, isBehindMarket: boolean): WhyFinding[] {
  const out: WhyFinding[] = [];
  const prefix = isBehindMarket ? 'Behind the market move: ' : '';
  const cap = (s: string) => (prefix ? s : s[0].toUpperCase() + s.slice(1));
  const oi = readOpenInterest(openInterest, start, end);
  if (oi !== null && oi <= -OI_MIN) {
    out.push({
      id: 'closing',
      grade: 'measured',
      title: prefix + cap('futures positions were being closed'),
      detail: `Open ${who} futures positions on dYdX shrank ${(Math.abs(oi) * 100).toFixed(1)}% while the price ${verb(direction, 'rose', 'fell')}. That is what it looks like when ${verb(direction, 'traders betting on a fall buy back', 'traders betting on a rise sell or are forced out')}. dYdX is a small public venue, so read it as a sample.`,
      source: { label: `dYdX ${who}-USD`, url: `https://dydx.trade/trade/${who}-USD` }
    });
  }
  const read = readPremium(premium, start, end, direction);
  if (read) {
    const gap = `${(Math.abs(read.premium) * 100).toFixed(2)}%`;
    const source = { label: `Hyperliquid ${who}`, url: `https://app.hyperliquid.xyz/trade/${who}` };
    if (read.kind === 'leverage') {
      out.push({
        id: 'leverage',
        grade: 'measured',
        title: prefix + cap(verb(direction, 'leveraged buyers were paying up', 'leveraged sellers were pressing')),
        detail: `${who} futures traded ${gap} ${verb(direction, 'above', 'below')} spot during the move, further than in ${read.rank === 1 ? 'any hour' : `${Math.floor(read.rank * 100)}% of the hours`} of the ${read.days} days before. ${verb(direction, 'Someone was paying extra to buy with borrowed money, or to get out of a bet on a fall', 'Someone was accepting less to sell with borrowed money, or was being forced out of a bet on a rise')}.`,
        source
      });
    } else {
      out.push({
        id: 'spot',
        grade: 'measured',
        title: prefix + cap(verb(direction, 'spot buying led, not leverage', 'spot selling led, not short sellers')),
        detail: `${who} futures stayed ${verb(direction, 'at or below', 'at or above')} the spot price through the whole move. Had leveraged ${verb(direction, 'buyers', 'sellers')} started it, futures would normally have run ahead.`,
        source
      });
    }
  }
  return out;
}

export function explain(input: WhyInput): WhyReport {
  const { symbol, series, market } = input;
  const returns = logReturns(series.close);
  const n = returns.length;
  const dayPct = toPct(sumOf(returns));
  const burst = findBurst(returns, series.volume);
  const base = {
    status: 'ok' as const,
    symbol,
    venue: input.venue,
    venueUrl: input.venueUrl,
    asOf: Math.min(input.now, series.t0 + n * STEP),
    lastPrice: series.close[n - 1],
    t0: series.t0,
    step: STEP,
    dayPct,
    line: cumulative(returns),
    marketLine: market ? cumulative(market) : null
  };

  if (!burst || (Math.abs(dayPct) < QUIET_PCT && (!burst.isDistinct || Math.abs(toPct(burst.move)) < QUIET_PCT))) {
    return {
      ...base,
      cause: 'quiet',
      short: 'Barely moved',
      headline: `${symbol} has barely moved`,
      summary: `Over the last 24 hours ${symbol} is ${points(dayPct)}, and no stretch of it stands out from its usual noise.`,
      move: null,
      findings: [],
      checked: []
    };
  }

  const { isDistinct } = burst;
  // Without a clear moment the whole day is what needs explaining, not its busiest half hour.
  const from = isDistinct ? burst.from : 0;
  const to = isDistinct ? burst.to : n;
  const start = series.t0 + from * STEP;
  const end = Math.min(input.now, series.t0 + to * STEP);
  const move = sumOf(returns, from, to);
  const direction: 1 | -1 = move >= 0 ? 1 : -1;
  const movePct = toPct(move);
  const marketPct = market ? toPct(sumOf(market, from, to)) : null;
  const volume = volumeMultiple(series.volume, burst.from, burst.to);
  const after = sumOf(returns, burst.to);
  const kept = 1 + after / burst.move;
  const isRunning = burst.to >= n - 1;
  const split = marketPct === null ? null : splitMove(movePct, marketPct, usable(input.link));
  const parts = split ? describeSplit(movePct, split) : null;
  // Two parts under a point each still add up to a move worth describing.
  const how = parts === 'small' ? 'both' : parts;
  // Bitcoin leads the rest: when both went the same way, that is a market move.
  const byMarket = how === 'market' || (symbol === 'BTC' && how === 'both');

  const findings: WhyFinding[] = [];
  const checked: string[] = [];

  /* 1. A scheduled release, for anything the whole market took part in. */
  const marketBurst = market ? findBurst(market) : null;
  const marketStart = marketBurst && marketBurst.direction === direction && marketBurst.from < burst.to && marketBurst.to > burst.from ? series.t0 + marketBurst.from * STEP : null;
  const shared = byMarket || how === 'both';
  // Timing only means something when the move has a clear start.
  const release = shared && isDistinct ? (releaseAt(start, input.releases) ?? (marketStart === null ? null : releaseAt(marketStart, input.releases))) : null;
  if (release) {
    findings.push({
      id: 'release',
      grade: 'timing',
      title: `A ${RELEASE_LABEL[release.kind]} came out ${offset(release.t, start)}`,
      detail: `It was published at ${clock(release.t)} UTC. ${releaseRecord(release.kind)}`,
      source:
        release.kind === 'fed'
          ? { label: 'Federal Reserve calendar', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' }
          : { label: 'US statistics calendar', url: 'https://www.bls.gov/schedule/' }
    });
  } else {
    const sameDay = input.releases.filter((r) => r.t > series.t0 && r.t <= end);
    for (const r of sameDay) checked.push(`the ${RELEASE_LABEL[r.kind]} at ${clock(r.t)} UTC, which the move did not start with`);
    if (sameDay.length === 0) checked.push('no major US economic release that day');
  }

  /* 2. The market over the same minutes. */
  if (marketPct !== null && how !== null) {
    const same = `The typical large coin moved ${points(marketPct)} in the same ${isDistinct ? duration(end - start) : '24 hours'}, against ${points(movePct)} for ${symbol}.`;
    const lag = isDistinct && market && marketStart !== null && marketBurst?.isDistinct ? headStart(returns, market, burst, marketBurst) : null;
    const order =
      lag === null ? '' : lag > 0 ? ` ${symbol} started ${duration(lag)} before the rest.` : ` The rest had already been moving for ${duration(-lag)}.`;
    findings.push({
      id: 'market',
      grade: 'measured',
      title: byMarket ? 'Everything moved together' : how === 'both' ? 'The market did part of it' : how === 'against' ? 'It went against the market' : 'The market does not account for it',
      detail: same + order
    });
  }

  /* 3. The coin's group. */
  const sector = byMarket ? null : sectorFinding(input, movePct);
  if (sector) findings.push({ id: sector.id, grade: sector.grade, title: sector.title, detail: sector.detail });
  const sectorFound = sector?.id === 'sector' ? sector : null;

  /* 4. A few wallets, or paid promotion (DEX pools). */
  if (input.isDex) {
    const wallets = readWallets(input.trades, input.tradesCapped, start, end, direction, sumOf(series.volume, from, to));
    if (wallets && (wallets.topShare >= WALLET_TOP || wallets.threeShare >= WALLET_THREE)) {
      const one = wallets.topShare >= WALLET_TOP;
      findings.push({
        id: 'wallet',
        grade: 'measured',
        title: one ? `One wallet did ${Math.round(wallets.topShare * 100)}% of the trading in the move` : `Three wallets did ${Math.round(wallets.threeShare * 100)}% of the trading in the move`,
        detail: `${one ? `Wallet ${wallets.top.wallet.slice(0, 4)}…${wallets.top.wallet.slice(-4)}` : 'Together they'} ${verb(direction, 'bought', 'sold')} a net ${formatCompactUsd(one ? wallets.top.usd : wallets.threeShare * sumOf(series.volume, from, to))} in this pool ${isDistinct ? `between ${clock(start)} and ${clock(end)} UTC` : 'over the 24 hours'}. A move this narrow can reverse when ${one ? 'that wallet does' : 'they do'}.`,
        source: { label: 'Pool trades', url: input.venueUrl }
      });
    } else if (wallets) checked.push('no single wallet behind it');
    const paid = (input.promotions ?? []).filter((p) => p.t >= start - 6 * HOUR && p.t <= end).sort((a, b) => Math.abs(a.t - start) - Math.abs(b.t - start))[0];
    if (paid && isDistinct) {
      findings.push({
        id: 'promotion',
        grade: 'timing',
        title: `Someone paid to promote it ${offset(paid.t, start)}`,
        detail: `DexScreener recorded a payment for ${PROMOTION[paid.type] ?? 'a promotion'} at ${clock(paid.t)} UTC. Paid placement brings attention, and attention moves small coins.`,
        source: { label: 'DexScreener', url: input.venueUrl }
      });
    } else if (input.promotions && !paid) checked.push('no paid DexScreener promotion near it');
  }

  /* 5. Headlines that name the coin (or the market, when the market moved). */
  const near = (isDistinct ? (input.headlines ?? []) : []).filter((h) => h.t >= start - 3 * HOUR && h.t <= end + HOUR).sort((a, b) => Math.abs(a.t - start) - Math.abs(b.t - start));
  for (const h of near.slice(0, 2)) {
    findings.push({ id: `headline-${h.t}`, grade: 'timing', title: h.title, detail: `Published by ${h.source} at ${clock(h.t)} UTC, ${offset(h.t, start)}.`, source: { label: `Read at ${h.source}`, url: h.url } });
  }
  if (input.headlines && isDistinct && near.length === 0) checked.push('no headline naming it from The Daily Hodl or the SEC');

  if (!market) checked.push('the rest of the market, which could not be read just now');

  /* 6. Leverage or spot. */
  const own = byMarket || !isDistinct ? [] : futuresFindings(symbol, input.premium, input.openInterest, start, end, direction, false);
  const behind = shared && isDistinct ? futuresFindings('BTC', input.btcPremium, input.btcOpenInterest, start, end, direction, symbol !== 'BTC') : [];
  findings.push(...(own.length > 0 ? own : behind));

  const closing = findings.some((f) => f.id === 'closing') && findings.some((f) => f.id === 'leverage');
  const has = (id: string) => findings.some((f) => f.id === id);
  const sectorName = sectorFound ? peersOf(symbol)?.name : undefined;
  const rose = verb(direction, 'rose', 'fell');
  let cause: WhyReport['cause'];
  let short: string;
  let headline: string;
  if (release) {
    cause = 'release';
    short = { cpi: 'US inflation report', jobs: 'US jobs report', fed: 'Fed decision' }[release.kind];
    headline = `It moved with the ${short}`;
  } else if (has('wallet')) {
    cause = 'wallet';
    short = 'A few wallets';
    headline = `A few wallets ${verb(direction, 'pushed', 'dragged')} ${symbol} ${verb(direction, 'up', 'down')}`;
  } else if (byMarket) {
    cause = 'market';
    short = 'The whole market';
    headline = symbol === 'BTC' ? (how === 'both' ? `Bitcoin led the whole market ${verb(direction, 'up', 'down')}` : `Bitcoin and the whole market ${rose} together`) : `The whole market ${rose}, and ${symbol} went with it`;
    if (closing) {
      short = verb(direction, 'Short sellers closing', 'Leverage unwinding');
      headline = verb(direction, 'The market rose as short sellers bought back', 'The market fell as leveraged bets were unwound');
    }
  } else if (sectorFound && sectorName) {
    cause = 'sector';
    short = sectorName;
    const typical = sectorFound.lead;
    headline = Math.abs(movePct) >= 2 * Math.abs(typical) ? `${symbol} led a ${verb(direction, 'rise', 'fall')} in ${lower(sectorName)}` : `${sectorName} ${rose} as a group`;
  } else if (closing && how !== 'both') {
    cause = 'leverage';
    short = verb(direction, 'Short sellers closing', 'Leverage unwinding');
    headline = verb(direction, `${symbol} rose as short sellers bought back`, `${symbol} fell as leveraged bets were unwound`);
  } else if (has('leverage') && how !== 'both') {
    cause = 'leverage';
    short = verb(direction, 'Leveraged buying', 'Leveraged selling');
    headline = `Leveraged ${verb(direction, 'buyers', 'sellers')} drove ${symbol} ${verb(direction, 'up', 'down')}`;
  } else if (how === 'both') {
    cause = 'both';
    short = 'Market and coin';
    headline = `Part market, part ${symbol}`;
  } else {
    cause = 'own';
    short = how === null ? 'Not clear yet' : `${symbol} alone`;
    headline = isDistinct
      ? `${symbol} ${verb(direction, 'jumped', 'dropped')}${how === null ? '' : ' on its own'} at ${clock(start)} UTC`
      : `${symbol} ${verb(direction, 'climbed', 'slid')}${how === null ? '' : ' on its own'}, with no single trigger`;
  }

  const turned = Math.sign(dayPct) !== direction && Math.abs(dayPct) >= QUIET_PCT;
  const vol = volume !== null && volume >= 1.5 ? `, on ${volume.toFixed(1)}× the volume of the rest of the day` : '';
  const since = isRunning ? ' It is still going.' : kept < 0 ? ' All of it has since been undone.' : kept < 0.7 ? ` It has since given back ${Math.round((1 - kept) * 100)}% of it.` : '';
  const unexplained = cause === 'own' && how !== null && !findings.some((f) => f.grade === 'timing' || f.id === 'leverage' || f.id === 'spot');
  const burstEnd = Math.min(input.now, series.t0 + burst.to * STEP);
  const span = `${clock(series.t0 + burst.from * STEP)} to ${clock(burstEnd)} UTC`;
  const summary =
    (isDistinct
      ? `${symbol} moved ${points(movePct)} in ${duration(end - start)}, from ${span}${vol}.${since}`
      : `${symbol} is ${points(dayPct)} over 24 hours. Its strongest stretch was ${points(toPct(burst.move))} from ${span}${vol}, but on a day this choppy a stretch like that can be chance. A sudden catalyst usually leaves a clearer mark.`) +
    (isDistinct && turned ? ` That is against the day as a whole (${points(dayPct)}).` : '') +
    (isDistinct && unexplained ? ' None of the checks here explains it, so something specific to the coin is the likeliest place to look. The searches below cover exactly those hours.' : '');

  return {
    ...base,
    cause,
    short,
    headline,
    summary,
    move: { start: series.t0 + burst.from * STEP, end: burstEnd, pct: toPct(burst.move), marketPct: market ? toPct(sumOf(market, burst.from, burst.to)) : null, volume, kept, isRunning, isDistinct },
    findings,
    checked
  };
}

/** Mid-sentence form; names that start with an acronym or a proper noun keep it. */
function lower(name: string): string {
  return /^(AI|DeFi|Ethereum)/.test(name) ? name : name[0].toLowerCase() + name.slice(1);
}

/** Share of a move that has to be done, and at most done by the other side, to call it first. */
const FIRST_DONE = 0.25;
const FIRST_OTHER = 0.1;

/**
 * Seconds the coin began before the market (+) or after it (-); null when they
 * began together. The start of a run is fuzzy, so one only counts as earlier
 * when it had done a quarter of its move while the other had barely begun.
 */
function headStart(returns: number[], market: number[], coin: Burst, rest: Burst): number | null {
  const bars = rest.from - coin.from;
  if (Math.abs(bars) < 3) return null;
  const [a, b] = bars > 0 ? [coin.from, rest.from] : [rest.from, coin.from];
  const coinDone = sumOf(returns, a, b) / coin.move;
  const restDone = sumOf(market, a, b) / rest.move;
  const [first, second] = bars > 0 ? [coinDone, restDone] : [restDone, coinDone];
  return first >= FIRST_DONE && second <= FIRST_OTHER ? bars * STEP : null;
}

/** The coin's own response where it is known; otherwise point for point. */
function usable(link: MarketLink | null): MarketLink {
  return link && link.r2 >= LINK_MIN_R2 && link.beta > 0 ? link : { beta: 1, r2: 0, days: 0 };
}

/** Did the coin's group do the same, beyond the market? */
function sectorFinding(input: WhyInput, movePct: number): (WhyFinding & { lead: number }) | null {
  const group = peersOf(input.symbol);
  if (!group || !input.dayChanges || input.isDex) return null;
  const own = input.dayChanges.get(input.symbol);
  const peers = group.peers.flatMap((s) => (input.dayChanges!.has(s) ? [{ s, v: input.dayChanges!.get(s) as number }] : []));
  const typical = median(peers.map((p) => p.v));
  const all = median([...input.dayChanges.values()]);
  if (peers.length < SECTOR_MIN_PEERS || typical === null || all === null) return null;
  const direction = Math.sign(movePct);
  const list = [...peers].sort((a, b) => direction * (b.v - a.v)).slice(0, 4).map((p) => `${p.s} ${points(p.v)}`).join(', ');
  // The day has to agree with the move, or 24h figures say nothing about it.
  if (own !== undefined && Math.sign(own) !== direction) return null;
  const isGroup = direction * (typical - all) >= SECTOR_LEAD && direction * typical > 0;
  return {
    id: isGroup ? 'sector' : 'peers',
    grade: 'measured',
    title: isGroup ? `${group.name} moved together` : `Other ${lower(group.name)} did not do the same`,
    lead: typical,
    detail: `The typical one is ${points(typical)} over 24 hours, against ${points(all)} for all coins on Coinbase. Furthest: ${list}.`
  };
}

/** Running total in percent, two decimals: enough to draw. */
function cumulative(returns: number[]): number[] {
  let s = 0;
  return returns.map((r) => {
    s += r;
    return Math.round(toPct(s) * 100) / 100;
  });
}
