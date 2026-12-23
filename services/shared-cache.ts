import 'server-only';

import { unstable_cache } from 'next/cache';

import { cached } from '@/lib/cache';

/**
 * A value shared between server instances that is never older than `maxAge`.
 *
 * The framework's cache serves an expired copy once more while it refreshes.
 * After a quiet hour that copy is an hour old, which is wrong for live prices.
 * Such a copy is skipped: the value is read again under a key of its own, so
 * the read stays inside the cache and never turns a static page dynamic.
 */
export function sharedCache<T>(key: string, seconds: number, maxAge: number, load: () => Promise<T>): () => Promise<T> {
  const stamped = async () => ({ at: Date.now(), value: await load() });
  const stored = unstable_cache(stamped, [key], { revalidate: seconds });
  const again = unstable_cache((slot: number) => (void slot, stamped()), [`${key}-again`], { revalidate: seconds });
  const isFresh = (hit: { at: number }) => Date.now() - hit.at <= maxAge * 1000;
  return () =>
    cached(`shared:${key}`, Math.min(seconds, 60), async () => {
      const hit = await stored();
      if (isFresh(hit)) return hit.value;
      return (await again(Math.floor(Date.now() / (maxAge * 1000)))).value;
    });
}
