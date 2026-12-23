/**
 * The front page's stories: which coins to explain today, which one leads,
 * and the order of the rest. Pure functions; services/front-stories.ts reads
 * the prices and asks lib/why.ts for each explanation.
 */
import type { Story } from '@/types';

export interface StoryCandidate {
  symbol: string;
  /** Percent over 24 hours. */
  change: number;
  /** Traded over 30 days, in dollars. */
  dollarVolume: number;
}

/** Stories on the page: one lead and five more. */
export const STORY_COUNT = 6;
/** About $1M a day. Below it a price is a handful of trades. */
const MIN_DOLLAR_VOLUME = 30_000_000;
/** A move against the crowd smaller than this is not a story. */
const MIN_CONTRAST = 1.5;
/** Points kept for a small chart. */
const LINE_POINTS = 96;

/**
 * The largest moves of the day, in either direction. When every one of them
 * went the same way, the last seat goes to the largest that did not.
 */
export function pickMovers(list: StoryCandidate[], count: number): string[] {
  const ranked = list.filter((c) => c.symbol !== 'BTC' && c.dollarVolume >= MIN_DOLLAR_VOLUME && Number.isFinite(c.change)).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const picked = ranked.slice(0, count);
  if (picked.length === count && picked.every((c) => Math.sign(c.change) === Math.sign(picked[0].change))) {
    const other = ranked.find((c) => Math.sign(c.change) === -Math.sign(picked[0].change) && Math.abs(c.change) >= MIN_CONTRAST);
    if (other) picked[count - 1] = other;
  }
  return picked.map((c) => c.symbol);
}

/** The change a story leads with: its one clear move, or the whole day. */
export function headlinePct(story: Story): number {
  return story.move ? story.move.pct : story.dayPct;
}

/**
 * Lead first, then Bitcoin, then the largest move against Bitcoin's direction,
 * then the rest by size. Only counts that fill the grid are returned.
 */
export function arrange(stories: Story[]): Story[] {
  const size = (s: Story) => Math.abs(s.dayPct);
  const others = stories.filter((s) => s.symbol !== 'BTC').sort((a, b) => size(b) - size(a));
  const btc = stories.find((s) => s.symbol === 'BTC');
  const clear = others.filter((s) => s.move);
  const lead = (clear.length ? clear : others).reduce<Story | undefined>((best, s) => (!best || Math.abs(headlinePct(s)) > Math.abs(headlinePct(best)) ? s : best), undefined) ?? btc;
  if (!lead) return [];
  const rest = others.filter((s) => s !== lead);
  const anchor = btc && btc !== lead ? [btc] : [];
  const contrast = anchor.length ? rest.find((s) => Math.sign(s.dayPct) === -Math.sign(anchor[0].dayPct)) : undefined;
  const ordered = [lead, ...anchor, ...(contrast ? [contrast] : []), ...rest.filter((s) => s !== contrast)];
  const fits = [STORY_COUNT, 3, 1].find((n) => ordered.length >= n) as number;
  return ordered.slice(0, fits);
}

/** Fewer points for a small chart. The first, the last and the extremes stay. */
export function thin(line: number[], points = LINE_POINTS): number[] {
  if (line.length <= points) return line.map((v) => Math.round(v * 100) / 100);
  const keep = new Set<number>([0, line.length - 1]);
  for (let i = 0; i < points; i++) keep.add(Math.round((i / (points - 1)) * (line.length - 1)));
  // The extreme replaces its nearest neighbour, so spacing stays even.
  const extremes = [line.indexOf(Math.max(...line)), line.indexOf(Math.min(...line))];
  const at = [...keep].sort((a, b) => a - b);
  const values = at.map((i) => line[i]);
  for (const e of extremes) {
    let near = 0;
    for (let i = 1; i < at.length; i++) if (Math.abs(at[i] - e) < Math.abs(at[near] - e)) near = i;
    if (near > 0 && near < at.length - 1) values[near] = line[e];
  }
  return values.map((v) => Math.round(v * 100) / 100);
}
