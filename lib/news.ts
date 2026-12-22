/**
 * Headlines that name a coin, from the GDELT Project's open news index
 * (free for any use with a citation). Pure helpers, so the rules are testable.
 * A headline near a move is not its cause, and the page says so.
 */
import type { NewsItem } from '@/types';

export const NEWS_MAX = 5;
export const NEWS_DAYS = 3;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} .\-]{1,39}$/u;
const SYMBOL = /^[A-Za-z0-9$.]{1,15}$/;

export function validNewsInput(name: string, symbol: string): boolean {
  return NAME.test(name) && SYMBOL.test(symbol);
}

export function newsUrl(name: string): string {
  const term = /[ .\-]/.test(name) ? `"${name}"` : name;
  const params = new URLSearchParams({
    query: `${term} (crypto OR cryptocurrency OR token) sourcelang:eng`,
    mode: 'artlist',
    maxrecords: '75',
    timespan: `${NEWS_DAYS}d`,
    sort: 'datedesc',
    format: 'json'
  });
  return `https://api.gdeltproject.org/api/v2/doc/doc?${params.toString()}`;
}

/** GDELT titles arrive tokenised ("$1 . 1B", "Year - End"). */
export function cleanTitle(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/(\d) ?([.,]) (\d)/g, '$1$2$3')
    .replace(/(\p{L}|\d) - (\p{L}|\d)/gu, '$1-$2')
    .replace(/ ([,.:;!?%)])/g, '$1')
    .replace(/([($]) /g, '$1')
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Keeps headlines that name the coin, newest first, one per story. */
export function parseNews(raw: unknown, name: string, symbol: string): NewsItem[] {
  const articles = (raw as { articles?: unknown } | null)?.articles;
  if (!Array.isArray(articles)) return [];
  const byName = new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name)}($|[^\\p{L}\\p{N}])`, 'iu');
  // A ticker only counts in capitals, and never a two-letter one.
  const bySymbol = symbol.length >= 3 ? new RegExp(`(^|[^\\p{L}\\p{N}])${escape(symbol.toUpperCase())}($|[^\\p{L}\\p{N}])`, 'u') : null;
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const a of articles as Array<Record<string, unknown>>) {
    if (typeof a?.title !== 'string' || typeof a.url !== 'string' || typeof a.domain !== 'string' || typeof a.seendate !== 'string') continue;
    const title = cleanTitle(a.title);
    const stamp = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(a.seendate);
    if (!stamp || !/^https?:\/\//i.test(a.url)) continue;
    if (!byName.test(title) && !bySymbol?.test(title)) continue;
    const key = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    const [, y, mo, d, h, mi, s] = stamp;
    out.push({ title: title.slice(0, 180), url: a.url, source: a.domain.slice(0, 60), seenAt: `${y}-${mo}-${d}T${h}:${mi}:${s}Z` });
  }
  return out.sort((x, y) => y.seenAt.localeCompare(x.seenAt)).slice(0, NEWS_MAX);
}
