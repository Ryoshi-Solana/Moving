/**
 * What a ready-to-post card and caption say about one story. Pure; every
 * figure comes from the story itself.
 */
import type { Story } from '@/types';

/** Below this the day has nothing to post about. */
export const MIN_POST_PCT = 2;

const signed = (pct: number) => `${pct > 0 ? '+' : ''}${(Math.round(pct * 10) / 10).toFixed(1)}%`;
const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
const day = (t: number) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function span(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)}h ${rest}m` : `${Math.floor(minutes / 60)}h`;
}

export interface PostFacts {
  /** The figure the card leads with. */
  pct: string;
  up: boolean;
  /** "in 40 min" for one clear stretch, otherwise "in 24 hours". */
  window: string;
  /** Null when the market was not measured for this stretch. */
  market: string | null;
  when: string;
}

export function postFacts(story: Story, asOf: number): PostFacts {
  const { move } = story;
  const pct = move ? move.pct : story.dayPct;
  return {
    pct: signed(pct),
    up: pct >= 0,
    window: move ? `in ${span(move.end - move.start)}` : 'in 24 hours',
    market: move && move.marketPct !== null ? signed(move.marketPct) : null,
    when: move ? `${day(move.start)}, from ${clock(move.start)} UTC` : `${day(asOf)}, ${clock(asOf)} UTC`
  };
}

export const worthPosting = (story: Story) => Math.abs(story.move ? story.move.pct : story.dayPct) >= MIN_POST_PCT;

export function postCaption(story: Story, asOf: number, site: string): string {
  const facts = postFacts(story, asOf);
  const lines = [`$${story.symbol} ${facts.pct} ${facts.window} (${facts.when}).`];
  if (facts.market) lines.push(`The typical large coin moved ${facts.market} in the same stretch.`);
  lines.push(`${story.headline}.`, `${site}/?q=${encodeURIComponent(story.symbol)}`);
  return lines.join('\n\n');
}
