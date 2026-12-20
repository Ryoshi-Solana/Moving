'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Method } from '@/components/Chrome';
import { CommandSearch } from '@/components/CommandSearch';
import { Dossier } from '@/components/Dossier';
import { FrontPage } from '@/components/FrontPage';
import { ArrowRightIcon } from '@/components/icons';
import { Investigation } from '@/components/Investigation';
import { Screens } from '@/components/Screens';
import { AnalyzingState, ErrorNotice } from '@/components/States';
import { setCurrentDossier } from '@/components/stores';
import { useMarketFeeds } from '@/components/useMarketFeeds';
import { Watchlist } from '@/components/Watchlist';
import { isHistoryRange } from '@/lib/history';
import { watchKeyFor } from '@/lib/watchlist';
import type { AnalyzeResponse, ApiErrorBody, HistoryRange } from '@/types';

type Status = 'idle' | 'loading' | 'done' | 'error';

const RECENT_KEY = 'moving:recent-investigations';
const RECENT_MAX = 6;
const GENERIC_ERROR: ApiErrorBody['error'] = { code: 'UPSTREAM_ERROR', message: 'Market data is temporarily unavailable. Please try again.' };

/** Recent investigations live only in this browser (localStorage); nothing is sent anywhere. */
function readRecent(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.length <= 64).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function writeRecent(list: string[]): void {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: recents are a convenience only */
  }
}

/** Runs a view change inside a View Transition where supported; otherwise just runs it. */
function withTransition(update: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduced) {
    update();
    return;
  }
  doc.startViewTransition(() => flushSync(update));
}

function readUrl(): { q: string; range: HistoryRange } {
  const params = new URLSearchParams(window.location.search);
  const range = params.get('range')?.toUpperCase() ?? null;
  return { q: (params.get('q') ?? '').trim(), range: isHistoryRange(range) ? range : '7D' };
}

/**
 * The interactive surface. Two views share one URL scheme:
 *   /                 the front page (market, screens, watchlist, method)
 *   /?q=SOL&range=7D  a dossier; the link is shareable and Back returns
 * The analysis request and response contract are unchanged.
 */
export function Workspace() {
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<ApiErrorBody['error'] | null>(null);
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<HistoryRange>('7D');
  const [recent, setRecent] = useState<string[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const feeds = useMarketFeeds();

  useEffect(() => setRecent(readRecent()), []);

  const fetchDossier = useCallback(async (q: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch(`/api/analyze?q=${encodeURIComponent(q)}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const body = (await response.json()) as AnalyzeResponse | ApiErrorBody;
      if (controller.signal.aborted) return;
      if (!response.ok || 'error' in body) {
        setError('error' in body ? body.error : GENERIC_ERROR);
        setStatus('error');
        return;
      }
      setResult(body);
      setStatus('done');
      setCurrentDossier({ query: q, symbol: body.asset.symbol, name: body.asset.name, key: watchKeyFor(body.asset) });
      const label = body.asset.dataSource === 'DexScreener' ? q : body.asset.symbol;
      setRecent((prev) => {
        const next = [label, ...prev.filter((v) => v.toUpperCase() !== label.toUpperCase())].slice(0, RECENT_MAX);
        writeRecent(next);
        return next;
      });
    } catch {
      if (controller.signal.aborted) return;
      setError({ ...GENERIC_ERROR, hint: 'Check your connection and try once more.' });
      setStatus('error');
    }
  }, []);

  /** Switch view to match a query ('' = front page). history: how to record it. */
  const show = useCallback(
    (raw: string, history: 'push' | 'replace' | 'none', nextRange: HistoryRange = '7D') => {
      const q = raw.trim().slice(0, 64);
      if (history !== 'none') {
        const url = new URL(window.location.href);
        url.hash = '';
        if (q) {
          url.searchParams.set('q', q);
          if (nextRange !== '7D') url.searchParams.set('range', nextRange);
          else url.searchParams.delete('range');
        } else {
          url.searchParams.delete('q');
          url.searchParams.delete('range');
        }
        if (url.href !== window.location.href) window.history[history === 'push' ? 'pushState' : 'replaceState'](null, '', url);
      }

      document.documentElement.dataset.view = q ? 'dossier' : 'front';
      withTransition(() => {
        setQuery(q);
        setInput(q);
        setRange(nextRange);
        setError(null);
        if (!q) {
          abortRef.current?.abort();
          setStatus('idle');
          setResult(null);
          setCurrentDossier(null);
        } else {
          setStatus('loading');
          setResult(null);
        }
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      });
      if (q) void fetchDossier(q);
    },
    [fetchDossier]
  );

  // Initial URL, Back/Forward, and requests from the palette or other views.
  useEffect(() => {
    const initial = readUrl();
    if (initial.q) show(initial.q, 'none', initial.range);
    const onPop = () => {
      const next = readUrl();
      show(next.q, 'none', next.range);
    };
    const onInvestigate = (event: Event) => show((event as CustomEvent<string>).detail ?? '', 'push');
    window.addEventListener('popstate', onPop);
    window.addEventListener('moving:investigate', onInvestigate);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('moving:investigate', onInvestigate);
    };
  }, [show]);

  const pick = useCallback((symbol: string) => show(symbol, 'push'), [show]);

  const changeRange = useCallback((next: HistoryRange) => {
    setRange(next);
    const url = new URL(window.location.href);
    if (next === '7D') url.searchParams.delete('range');
    else url.searchParams.set('range', next);
    window.history.replaceState(null, '', url);
  }, []);

  const clearRecent = () => {
    setRecent([]);
    writeRecent([]);
  };

  if (status === 'idle') {
    return (
      <div data-front>
        <FrontPage
          ref={inputRef}
          input={input}
          onInput={setInput}
          onSubmit={pick}
          loading={false}
          recent={recent}
          onClearRecent={clearRecent}
          feeds={feeds}
          onPick={pick}
        />
        <Watchlist onPick={pick} />
        <section id="screens" aria-labelledby="screens-title" className="border-t border-line">
          <div className="mx-auto max-w-shell px-5 py-16 sm:px-8 sm:py-24">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="lg:col-span-4">
                <p className="over">Screens over the top 100</p>
                <h2 id="screens-title" className="display mt-3 text-44 text-ink sm:text-60">
                  Worth a closer look
                </h2>
              </div>
              <p className="max-w-[52ch] self-end text-16 text-ink-2 lg:col-span-6 lg:col-start-7">
                Four fixed rules over today&apos;s top 100 by market cap. Each one states its rule, and each row says, with a
                number, why it qualified.
              </p>
            </div>
            <div className="mt-10">
              <Screens boards={feeds.data?.boards ?? null} status={feeds.status} onPick={pick} />
            </div>
          </div>
        </section>
        <Method />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shell px-5 sm:px-8">
      <div className="no-print flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:gap-6">
        <button
          type="button"
          onClick={() => show('', 'push')}
          className="group inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start text-14 text-ink-2 transition-colors duration-state hover:text-ink sm:self-auto"
        >
          <ArrowRightIcon className="h-4 w-4 rotate-180 transition-transform duration-state group-hover:-translate-x-1" />
          Front page
        </button>
        <div className="min-w-0 flex-1 sm:max-w-[560px]">
          <CommandSearch
            ref={inputRef}
            value={input}
            onChange={setInput}
            onSubmit={pick}
            loading={status === 'loading'}
            recent={recent}
            onClearRecent={clearRecent}
            compact
          />
        </div>
      </div>

      {status === 'loading' ? <AnalyzingState query={query} /> : null}
      {status === 'error' && error ? (
        <div className="pb-16">
          <ErrorNotice error={error} onRetry={() => show(query, 'none', range)} />
        </div>
      ) : null}
      {status === 'done' && result ? (
        <Dossier data={result} query={query} range={range} onRange={changeRange}>
          {/* key remounts per asset so follow-up state never leaks between dossiers. */}
          <Investigation key={result.asset.id} asset={result.asset} analysis={result.analysis} />
        </Dossier>
      ) : null}
    </div>
  );
}
