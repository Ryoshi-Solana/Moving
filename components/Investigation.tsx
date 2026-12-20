'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { selectQuestions } from '@/analysis/questions/selector';
import { pickDiscoveryCards } from '@/lib/discovery-pick';
import { isExcludedAsset } from '@/lib/market-feeds';
import { formatPercent } from '@/lib/format';
import { Button } from '@/components/Button';
import { Collapse } from '@/components/Collapse';
import { AlertIcon, ArrowUpIcon, ChevronIcon, SpinnerIcon } from '@/components/icons';
import { TONE_RULE, TONE_TEXT, changeColor } from '@/components/ui';
import { investigate } from '@/components/stores';
import { loadContext } from '@/components/useMarketFeeds';
import type {
  Analysis,
  AssetSnapshot,
  MarketContext,
  QuestionAnswer,
  QuestionEngineContext
} from '@/types';

interface ContextPayload {
  btc: AssetSnapshot | null;
  global: MarketContext['global'];
}

interface DiscoverPayload {
  movers: AssetSnapshot[] | null;
}

interface AnsweredEntry {
  id: string;
  answer: QuestionAnswer;
}

const ANSWER_DELAY_MS = 550;

/**
 * The guided investigation loop that follows the main diagnosis: contextual
 * follow-up cards, inline answers, and an optional "explore another coin"
 * footer. Fully client-side and ephemeral — nothing here is persisted, and a
 * fresh `key={asset.id}` remount (see Workspace) resets it on every new
 * search.
 *
 * Tier-1 questions (WHY/STRENGTH/CHANGE) answer instantly from props alone —
 * no network call. CONTEXT questions need BTC + global data, and the
 * "Done exploring?" footer needs the top-100-by-market-cap discovery pool;
 * both are fetched once on mount and reused for every question that needs
 * them, never re-fetched per click.
 */
export function Investigation({ asset, analysis }: { asset: AssetSnapshot; analysis: Analysis }) {
  const [context, setContext] = useState<ContextPayload>({ btc: null, global: null });
  const [movers, setMovers] = useState<AssetSnapshot[] | null>(null);
  const [answered, setAnswered] = useState<AnsweredEntry[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [trailExpanded, setTrailExpanded] = useState(true);

  const topRef = useRef<HTMLDivElement>(null);

  // Fetched once per search, reused by every CONTEXT/DISCOVERY question the
  // user clicks afterward — never refetched per click.
  useEffect(() => {
    const controller = new AbortController();

    // Shared with the dossier's market-context panel: one request, not two.
    void loadContext().then((body) => {
      if (!controller.signal.aborted) setContext(body);
    });

    fetch('/api/discover', { signal: controller.signal })
      .then((r) => r.json())
      .then((body: DiscoverPayload) => setMovers(body.movers))
      .catch(() => {
        /* The footer stays hidden — see the render guard below. */
      });

    return () => controller.abort();
  }, [asset.id]);

  const engineContext: QuestionEngineContext = useMemo(
    () => ({
      asset,
      analysis,
      context: { btc: context.btc, global: context.global, movers },
      answeredIds: answered.map((entry) => entry.id)
    }),
    [asset, analysis, context, movers, answered]
  );

  const nextQuestions = useMemo(() => selectQuestions(engineContext, 3), [engineContext]);

  function handleAsk(id: string) {
    setErrorId(null);
    setPendingId(id);
    // A short, deliberate pause — consistent with the main search's staged
    // loading state — rather than an instant swap, even though answering
    // itself needs no network round-trip.
    window.setTimeout(() => {
      try {
        const definition = nextQuestions.find((q) => q.id === id);
        const result = definition?.answer(engineContext) ?? null;
        if (!result) {
          setErrorId(id);
        } else {
          setAnswered((prev) => [...prev, { id, answer: result }]);
        }
      } catch {
        setErrorId(id);
      } finally {
        setPendingId(null);
      }
    }, ANSWER_DELAY_MS);
  }

  const hasHistory = answered.length > 0;

  return (
    <div ref={topRef}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 id="follow-up" className="flex items-baseline gap-3">
            <span className="over">08</span>
            <span className="text-18 font-medium text-ink">Keep investigating</span>
          </h2>
          <p className="mt-1 text-13 text-ink-3">Questions this data can answer. Each answer shows the numbers it used.</p>
        </div>
        {hasHistory ? (
          trailExpanded ? (
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowUpIcon className="h-3 w-3" />}
              onClick={() => {
                setTrailExpanded(false);
                topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              Collapse answers
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setTrailExpanded(true)}>
              Show {answered.length} answer{answered.length === 1 ? '' : 's'}
            </Button>
          )
        ) : null}
      </div>

      {trailExpanded && hasHistory ? (
        <ol className="mt-6 space-y-4">
          {answered.map((entry, index) => (
            <li key={entry.id} className="enter" style={{ '--i': Math.min(index, 4) } as React.CSSProperties}>
              <AnsweredCard answer={entry.answer} index={index + 1} />
            </li>
          ))}
        </ol>
      ) : null}

      {errorId ? (
        <div className="mt-4 border-l-2 border-caution py-2 pl-4" role="alert">
          <div className="flex items-start gap-3">
            <AlertIcon className="mt-[3px] h-4 w-4 shrink-0 text-caution" />
            <div className="min-w-0">
              <p className="text-14 text-ink">That answer could not be built from the current data.</p>
              <Button variant="secondary" size="sm" onClick={() => handleAsk(errorId)} className="mt-2.5">
                Try again
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {(trailExpanded || !hasHistory) && (nextQuestions.length > 0 || pendingId) ? (
        <div className="mt-5">
          <p className="over">{hasHistory ? 'Next questions' : 'Start with one of these'}</p>
          <div className="mt-3 grid grid-cols-1 gap-px border-y border-line bg-line sm:grid-cols-3">
            {nextQuestions.map((q) => (
              <button
                key={q.id}
                type="button"
                disabled={pendingId !== null}
                onClick={() => handleAsk(q.id)}
                aria-busy={pendingId === q.id}
                className="row-action group flex min-h-[72px] items-center justify-between gap-3 bg-canvas py-4 text-left text-16 text-ink disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 sm:first:pl-0"
              >
                <span>{q.label}</span>
                {pendingId === q.id ? (
                  <SpinnerIcon className="h-4 w-4 shrink-0 text-accent" />
                ) : (
                  <ChevronIcon className="h-4 w-4 shrink-0 -rotate-90 text-ink-3 transition-[color,transform] duration-state group-hover:translate-x-1 group-hover:text-accent" />
                )}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <DiscoveryFooter pool={movers} currentAssetId={asset.id} />
    </div>
  );
}

function AnsweredCard({ answer, index }: { answer: QuestionAnswer; index: number }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="relative border-b border-line pb-5 pl-5">
      <span className={`absolute left-0 top-1 h-[calc(100%-24px)] w-[2px] ${TONE_RULE[answer.tone]}`} aria-hidden="true" />
      <div className="flex items-baseline gap-3">
        <span className="num text-13 text-ink-3">Q{index}</span>
        <h3 className={`text-18 font-medium ${TONE_TEXT[answer.tone]}`}>{answer.title}</h3>
      </div>
      <p className="mt-2 max-w-prose text-16 text-ink-2">{answer.summary}</p>

      {answer.dataUsed.length > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={`numbers-${index}`}
          className="mt-2 inline-flex min-h-[44px] items-center gap-2 text-14 text-ink-3 transition-colors duration-state hover:text-accent"
        >
          <ChevronIcon className={`h-3.5 w-3.5 transition-transform duration-state ease-out ${expanded ? 'rotate-180' : ''}`} />
          {expanded ? 'Hide the numbers' : 'Show the numbers'}
        </button>
      ) : null}

      <Collapse open={expanded} id={`numbers-${index}`}>
        <dl className="mt-3 grid grid-cols-1 gap-x-8 border-t border-line pt-3 sm:grid-cols-2">
          {answer.dataUsed.map((point) => (
            <div key={point.label} className="flex items-baseline justify-between gap-4 py-1">
              <dt className="text-13 text-ink-2">{point.label}</dt>
              <dd className="num text-13 text-ink">{point.value}</dd>
            </div>
          ))}
        </dl>
      </Collapse>
    </div>
  );
}

const DISCOVERY_COUNT = 3;
const RECENT_CLICKS_KEY = 'moving:recent-discovery';
const RECENT_CLICKS_MAX = 8;

/** sessionStorage-backed, so "recently clicked" survives the full-page
 * navigation a discovery click causes, but naturally clears when the tab
 * closes — exactly the "current session" scope the spec asks for. Every
 * access is try/caught: private-browsing or storage-disabled contexts simply
 * fall back to no repeat-avoidance rather than breaking the footer. */
function readRecentDiscoveryClicks(): string[] {
  try {
    const raw = window.sessionStorage.getItem(RECENT_CLICKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function recordDiscoveryClick(symbol: string): void {
  try {
    const next = [symbol, ...readRecentDiscoveryClicks().filter((s) => s !== symbol)].slice(0, RECENT_CLICKS_MAX);
    window.sessionStorage.setItem(RECENT_CLICKS_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — the click still navigates normally either way. */
  }
}

function DiscoveryFooter({ pool, currentAssetId }: { pool: AssetSnapshot[] | null; currentAssetId: number }) {
  // Randomized once per mount (i.e. once per search — Investigation remounts
  // via key={asset.id}) rather than on every re-render, so the three cards
  // stay stable while the user answers other questions on the same page.
  const candidates = useMemo(() => {
    if (!pool || pool.length === 0) return [];
    // Stablecoins and wrapped tokens are not worth an investigation.
    const candidatesPool = pool.filter((asset) => !isExcludedAsset(asset.symbol));
    return pickDiscoveryCards(candidatesPool, currentAssetId, DISCOVERY_COUNT, readRecentDiscoveryClicks());
  }, [pool, currentAssetId]);

  // No dead button: the whole footer is omitted when discovery data never
  // loaded or has nothing usable.
  if (candidates.length === 0) return null;

  return (
    <div className="mt-12">
      <p className="over">Or open another large-cap dossier</p>
      <div className="mt-3 grid grid-cols-1 gap-px border-y border-line bg-line sm:grid-cols-3">
        {candidates.map((coin) => (
          <a
            key={coin.id}
            href={`/?q=${encodeURIComponent(coin.symbol)}`}
            onClick={(event) => {
              recordDiscoveryClick(coin.symbol);
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              investigate(coin.symbol);
            }}
            className="row-action group flex min-h-[56px] items-center justify-between gap-3 bg-canvas py-3 sm:px-4 sm:first:pl-0"
          >
            <span className="num text-16 text-ink transition-colors duration-state group-hover:text-accent">{coin.symbol}</span>
            <span className={`num text-13 ${changeColor(coin.percentChange24h)}`}>{formatPercent(coin.percentChange24h)} 24h</span>
          </a>
        ))}
      </div>
    </div>
  );
}
