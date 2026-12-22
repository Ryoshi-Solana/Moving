import 'server-only';

import { unstable_cache } from 'next/cache';

import { newsUrl, parseNews } from '@/lib/news';
import type { NewsItem } from '@/types';

/** GDELT is slow and allows one request every few seconds, so answers are shared for half an hour. */
const load = unstable_cache(
  async (name: string, symbol: string): Promise<NewsItem[]> => {
    const response = await fetch(newsUrl(name), {
      headers: { accept: 'application/json', 'user-agent': 'MOVING-news-reader/1.0' },
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(`GDELT HTTP ${response.status}`);
    // An error arrives as plain text with status 200; json() then throws.
    return parseNews(await response.json(), name, symbol);
  },
  ['headlines-v1'],
  { revalidate: 1800 }
);

/** Null means the news index could not be read, which is not the same as no news. */
export async function getHeadlines(name: string, symbol: string): Promise<NewsItem[] | null> {
  try {
    return await load(name, symbol);
  } catch (err) {
    console.warn('[headlines] upstream unavailable', { detail: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
