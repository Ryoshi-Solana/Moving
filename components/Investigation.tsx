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
    <section ref={topRef} className="mt-10 scroll-mt-20" aria-labelledby="follow-up">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-3">
        <div>
          <h2 id="follow-up" className="wide text-[22px] font-semibold tracking-display text-ink">
            Keep investigating
          </h2>
          <p className="mt-1 text-[13px] text-faint">
            Questions this data can actually answer. Each answer shows the numbers it used.
          </p>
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
        <ol className="mt-5 space-y-3">
          {answered.map((entry, index) => (
            <li key={entry.id} className="rise" style={{ '--i': Math.min(index, 4) } as React.CSSProperties}>
              <AnsweredCard answer={entry.answer} index={index + 1} />
            </li>
          ))}
        </ol>
      ) : null}

      {errorId ? (
        <div className="mt-4 rounded-[6px] border border-amber/25 bg-amber/[0.04] px-5 py-4" role="alert">
          <div className="flex items-start gap-3">
            <AlertIcon className="mt-[2px] h-[14px] w-[14px] shrink-0 text-amber" />
            <div className="min-w-0">
              <p className="text-[14px] text-ink">That answer could not be built from the current data.</p>
              <Button variant="secondary" size="sm" onClick={() => handleAsk(errorId)} className="mt-2.5">
                Try again
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {(trailExpanded || !hasHistory) && (nextQuestions.length > 0 || pendingId) ? (
        <div className="mt-5">
          <p className="text-[13px] text-muted">{hasHistory ? 'Next questions' : 'Start with one of these'}</p>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
            {nextQuestions.map((q) => (
              <button
                key={q.id}
                type="button"
                disabled={pendingId !== null}
                onClick={() => handleAsk(q.id)}
                aria-busy={pendingId === q.id}
                className="lift group flex min-h-[68px] items-center justify-between gap-3 rounded-[6px] border border-edge bg-panel px-4 py-3.5 text-left text-[14px] text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{q.label}</span>
                {pendingId === q.id ? (
                  <SpinnerIcon className="h-3.5 w-3.5 shrink-0 text-teal" />
                ) : (
                  <ChevronIcon className="h-3.5 w-3.5 shrink-0 -rotate-90 text-faint transition-[color,transform] duration-300 group-hover:translate-x-1 group-hover:text-teal" />
                )}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <DiscoveryFooter pool={movers} currentAssetId={asset.id} />
    </section>
  );
}

function AnsweredCard({ answer, index }: { answer: QuestionAnswer; index: number }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="surface relative animate-fade-in overflow-hidden px-5 py-4 sm:px-6">
      <span className={`absolute left-0 top-0 h-full w-[3px] ${TONE_RULE[answer.tone]}`} aria-hidden="true" />
      <div className="flex items-baseline gap-3">
        <span className="tnum text-[12px] text-faint">Q{index}</span>
        <h3 className={`text-[16px] font-semibold tracking-tight ${TONE_TEXT[answer.tone]}`}>{answer.title}</h3>
      </div>
      <p className="mt-2 max-w-[70ch] text-[14px] leading-relaxed text-muted">{answer.summary}</p>

      {answer.dataUsed.length > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={`numbers-${index}`}
          className="mt-3 inline-flex min-h-[32px] items-center gap-1.5 text-[13px] text-faint transition-colors hover:text-teal"
        >
          <ChevronIcon className={`h-3 w-3 transition-transform duration-300 ease-out ${expanded ? 'rotate-180' : ''}`} />
          {expanded ? 'Hide the numbers' : 'Show the numbers'}
        </button>
      ) : null}

      <Collapse open={expanded} id={`numbers-${index}`}>
        <dl className="mt-3 grid gap-x-8 border-t border-edge-soft pt-3 sm:grid-cols-2">
          {answer.dataUsed.map((point) => (
            <div key={point.label} className="flex items-baseline justify-between gap-4 py-1">
              <dt className="text-[13px] text-muted">{point.label}</dt>
              <dd className="tnum text-[13px] text-ink">{point.value}</dd>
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
    <div className="mt-8 border-t border-edge-soft pt-5">
      <p className="text-[13px] text-muted">Or investigate another large-cap asset</p>
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
        {candidates.map((coin) => (
          <a
            key={coin.id}
            href={`/?q=${encodeURIComponent(coin.symbol)}`}
            onClick={() => recordDiscoveryClick(coin.symbol)}
            className="flex items-baseline justify-between gap-3 rounded-[6px] border border-edge bg-panel px-4 py-3.5 transition-colors hover:border-teal/50"
          >
            <span className="ident text-[14px] text-ink">{coin.symbol}</span>
            <span className={`tnum text-[13px] ${changeColor(coin.percentChange24h)}`}>{formatPercent(coin.percentChange24h)} 24h</span>
          </a>
        ))}
      </div>
    </div>
  );
}
