'use client';

import { useEffect, useRef, useState } from 'react';

import { relativeTime } from '@/lib/format';
import { NEWS_DAYS, validNewsInput } from '@/lib/news';
import type { AssetSnapshot, NewsItem } from '@/types';

type State = { status: 'loading' } | { status: 'failed' } | { status: 'done'; items: NewsItem[] };

/** Recent headlines that name the coin. Fetched only once the reader gets near them. */
export function Headlines({ asset }: { asset: AssetSnapshot }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const possible = validNewsInput(asset.name, asset.symbol);

  useEffect(() => {
    const node = ref.current;
    if (!node || !possible) return;
    const controller = new AbortController();
    const load = () => {
      setState({ status: 'loading' });
      fetch(`/api/news?${new URLSearchParams({ name: asset.name, symbol: asset.symbol }).toString()}`, { signal: controller.signal })
        .then((r) => (r.ok ? (r.json() as Promise<{ items: NewsItem[] | null }>) : Promise.reject(new Error(String(r.status)))))
        .then((body) => setState(body.items ? { status: 'done', items: body.items } : { status: 'failed' }))
        .catch(() => {
          if (!controller.signal.aborted) setState({ status: 'failed' });
        });
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return () => controller.abort();
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: '400px' }
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [asset.name, asset.symbol, possible, attempt]);

  if (!possible) return null;
  return (
    <div ref={ref} className="no-print mt-10 border-t border-line pt-8">
      <p className="over">In the news, last {NEWS_DAYS} days</p>
      <p className="mt-2 max-w-prose text-13 text-ink-3">
        Headlines that name {asset.name}. Published around this move, which does not make them its cause. MOVING does not write or check them. Source:{' '}
        <a href="https://www.gdeltproject.org/" target="_blank" rel="noreferrer noopener" className="link">
          The GDELT Project
        </a>
        .
      </p>
      {state.status === 'loading' ? (
        <div className="skeleton mt-4 h-[240px] w-full" role="status" aria-label="Loading headlines" />
      ) : state.status === 'failed' ? (
        <p className="mt-4 text-14 text-ink-2">
          The news index is busy or not answering.{' '}
          <button type="button" className="link min-h-[32px]" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      ) : state.items.length === 0 ? (
        <p className="mt-4 text-14 text-ink-2">No headline naming {asset.name} turned up in this period. That does not mean nothing happened.</p>
      ) : (
        <ul className="fade mt-4 divide-y divide-line border-y border-line">
          {state.items.map((item) => (
            <li key={item.url}>
              <a href={item.url} target="_blank" rel="noreferrer noopener nofollow" className="block py-3 hover:text-accent">
                <span className="block break-words text-16 text-ink">{item.title}</span>
                <span className="mt-1 block break-all text-13 text-ink-3">
                  {item.source} · {relativeTime(item.seenAt)}
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
