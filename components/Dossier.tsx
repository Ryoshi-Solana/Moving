'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { buildEvidence } from '@/analysis/evidence';
import { Button, buttonClass } from '@/components/Button';
import { BookmarkIcon, CheckIcon, CompareIcon, CopyLinkIcon, LinkIcon, PrintIcon } from '@/components/icons';
import { Bias } from '@/components/Bias';
import { CoinLogo } from '@/components/CoinLogo';
import { MoveSplit } from '@/components/MoveSplit';
import { PriceChart } from '@/components/PriceChart';
import { Resilience } from '@/components/Resilience';
import { MoveProfile, SignalGauges } from '@/components/Signals';
import { useWatchlist, watchlist } from '@/components/stores';
import { changeColor, Figure, Row, SectionHead, stagger, TONE_RULE, TONE_TEXT } from '@/components/ui';
import { useMarketContext } from '@/components/useMarketFeeds';
import { useWhy, type WhyState } from '@/components/useWhy';
import { Why } from '@/components/Why';
import { useResilience, useSignal, type ResilienceState, type SignalState } from '@/components/useReadings';
import { APP } from '@/lib/config';
import { classifyFreshness, FRESHNESS_COPY, type Freshness } from '@/lib/freshness';
import {
  formatCompactNumber,
  formatCompactUsd,
  formatPercent,
  formatPrice,
  formatRatio,
  impliedPriceDelta,
  relativeTime,
  signedPrice,
  truncateMiddle
} from '@/lib/format';
import { BAND_LABEL, describeSize, groupSymbol, placeInGroup, timesNormal } from '@/lib/resilience';
import { reopenQuery, watchKeyFor } from '@/lib/watchlist';
import type { AnalyzeResponse, Driver, EvidenceReport, HistoryRange, WhyReport } from '@/types';

export const DOSSIER_SECTIONS = [
  { id: 'why', label: 'Why' },
  { id: 'reading', label: 'Reading' },
  { id: 'price', label: 'Price' },
  { id: 'trend', label: 'Trend' },
  { id: 'resilience', label: 'Resilience' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'readings', label: 'Signals' },
  { id: 'sources', label: 'Sources' },
  { id: 'questions', label: 'Questions' }
] as const;

/**
 * The investigation dossier. Reading order: who and how much → every reading at a
 * glance → why it moved → the reading and its figures → price → bias → resilience → evidence
 * for and against → signal readings → sources. Every number is a reported or explicitly derived value; a value
 * the provider did not report says so instead of showing a zero.
 */
export function Dossier({
  data,
  query,
  range,
  onRange,
  questions
}: {
  data: AnalyzeResponse;
  query: string;
  range: HistoryRange;
  onRange: (range: HistoryRange) => void;
  /** The follow-up questions block, rendered as the last section. */
  questions: (why: WhyReport | null) => React.ReactNode;
}) {
  const { asset, analysis } = data;
  const evidence = useMemo(() => buildEvidence(asset, analysis), [asset, analysis]);
  const signal = useSignal(data.history ?? null, asset.price);
  const group = useResilience();
  const why = useWhy(data.history ?? null, asset);

  return (
    <article aria-labelledby="dossier-title" className="pb-8">
      <p className="print-only mb-4 text-12">
        MOVING dossier for {asset.name} ({asset.symbol}), generated {new Date(data.generatedAt).toLocaleString()}. {APP.disclaimer}
      </p>
      <div className="enter" style={stagger(0)}>
        <DossierHeader data={data} query={query} />
        <Glance data={data} why={why} signal={signal} group={group} />
      </div>
      <SectionIndex />

      <section id="why" aria-labelledby="why-title" className="enter pt-10 sm:pt-12" style={stagger(1)}>
        <Why asset={asset} state={why} />
        <MoveSplit asset={asset} member={groupSymbol(data.history)} signal={signal} group={group} />
      </section>

      <section id="reading" aria-labelledby="reading-title" className="pt-16">
        <Reading data={data} />
        <div id="figures" className="scroll-mt-32 pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-3 text-13">
            <h3 className="text-16 font-medium text-ink">Key figures</h3>
            <QuoteTime data={data} />
          </div>
          <Figures data={data} />
        </div>
      </section>

      <section id="price" aria-labelledby="price-title" className="pt-16">
        <PriceChart source={data.history ?? null} refPrice={asset.price} symbol={asset.symbol} range={range} onRange={onRange} />
      </section>

      <section id="trend" aria-labelledby="trend-title" className="pt-16">
        <Bias asset={asset} state={signal} />
      </section>

      <section id="resilience" aria-labelledby="resilience-title" className="pt-16">
        <Resilience asset={asset} member={groupSymbol(data.history)} signal={signal} group={group} />
      </section>

      <section id="evidence" aria-labelledby="evidence-title" className="pt-16">
        <SectionHead id="evidence-title" index="06" title="Evidence" aside="What the reading rests on, and what cuts against it" />
        <Evidence evidence={evidence} />
      </section>

      <section id="readings" aria-labelledby="readings-title" className="pt-16">
        <SectionHead id="readings-title" index="07" title="Signal readings" aside="The engine's inputs, on its own thresholds" />
        <div className="grid grid-cols-1 gap-px border-b border-line bg-line md:grid-cols-3">
          <div className="bg-canvas py-6 md:pr-8">
            <MoveProfile asset={asset} />
          </div>
          <div className="bg-canvas py-6 md:px-8">
            <SignalGauges signals={analysis.signals} />
          </div>
          <div className="bg-canvas py-6 md:pl-8">
            <MarketContextPanel data={data} />
          </div>
        </div>
      </section>

      <section id="sources" aria-labelledby="sources-title" className="pt-16">
        <SectionHead id="sources-title" index="08" title="Sources and data used" />
        <Sources data={data} />
      </section>

      <section id="questions" aria-labelledby="follow-up" className="no-print pt-16">
        {questions(why.status === 'done' ? why.why : null)}
      </section>
    </article>
  );
}

/* ------------------------------------------------------------------ */

function DossierHeader({ data, query }: { data: AnalyzeResponse; query: string }) {
  const { asset } = data;
  const delta = impliedPriceDelta(asset.price, asset.percentChange24h);
  const [copied, setCopied] = useState(false);
  const { entries } = useWatchlist();
  const key = watchKeyFor(asset);
  const watched = key !== null && entries.some((e) => e.key === key);
  const contract = asset.primaryContract;

  async function copyLink() {
    // The /s/ form carries the preview card when pasted into X, Telegram or Discord.
    const range = new URLSearchParams(window.location.search).get('range');
    const url = `${window.location.origin}/s/${encodeURIComponent(query)}${range ? `?range=${encodeURIComponent(range)}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  function toggleWatch() {
    if (!key) return;
    if (watched) {
      watchlist.remove(key);
      return;
    }
    const now = new Date().toISOString();
    watchlist.add(
      { key, symbol: asset.symbol, name: asset.name, query: reopenQuery(asset, query), addedAt: now },
      {
        price: asset.price,
        readingKey: data.analysis.primary.key,
        readingTitle: data.analysis.primary.title,
        at: asset.lastUpdated ?? now
      }
    );
  }

  return (
    <header className="pb-6 pt-8 sm:pt-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <CoinLogo url={asset.logoUrl} symbol={asset.symbol} size={64} className="max-sm:!h-12 max-sm:!w-12" />
          <div className="min-w-0">
            <p className="over flex flex-wrap gap-x-3 gap-y-1">
              <span className="text-ink-2">{asset.symbol}</span>
              {asset.rank ? <span>Rank {asset.rank}</span> : null}
              {asset.chain ? <span>{asset.chain}</span> : null}
            </p>
            <h1 id="dossier-title" className="display mt-2 truncate text-44 text-ink sm:text-60">
              {asset.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-13 text-ink-3">
              {contract ? (
                contract.explorerUrl ? (
                  <a href={contract.explorerUrl} target="_blank" rel="noreferrer noopener" className="num inline-flex min-h-[32px] items-center gap-1.5 hover:text-accent" title={contract.address}>
                    {truncateMiddle(contract.address, 6, 4)}
                    <LinkIcon className="h-3 w-3" />
                    <span className="sr-only">(opens block explorer in a new tab)</span>
                  </a>
                ) : (
                  <span className="num" title={contract.address}>
                    {truncateMiddle(contract.address, 6, 4)}
                  </span>
                )
              ) : null}
              {asset.websiteUrl ? (
                <a href={asset.websiteUrl} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-[32px] items-center hover:text-accent">
                  Website
                </a>
              ) : null}
            </div>
          </div>
        </div>

        <div className="shrink-0 sm:text-right">
          <p className="num text-44 leading-none text-ink max-sm:text-32">{asset.price === null ? <span className="text-18 text-ink-3">Price not reported</span> : formatPrice(asset.price)}</p>
          <p className={`num mt-2 text-16 ${changeColor(asset.percentChange24h)}`}>
            {asset.percentChange24h === null ? '24h change not reported' : `${formatPercent(asset.percentChange24h)} in 24h`}
            {delta !== null ? <span className="text-ink-3"> ({signedPrice(delta)})</span> : null}
          </p>
        </div>
      </div>

      <div>
        <div className="no-print mt-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Dossier actions">
          {key ? (
            <Button variant="secondary" size="sm" onClick={toggleWatch} aria-pressed={watched} icon={<BookmarkIcon className="h-4 w-4" filled={watched} />}>
              {watched ? 'Watching' : 'Watch'}
            </Button>
          ) : null}
          <Link href={`/compare?a=${encodeURIComponent(query)}`} className={buttonClass('secondary', 'sm')}>
            <CompareIcon className="h-4 w-4" />
            <span>Compare</span>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => void copyLink()} icon={copied ? <CheckIcon className="h-4 w-4 text-pos" /> : <CopyLinkIcon className="h-4 w-4" />}>
            {copied ? 'Link copied' : 'Copy link'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()} icon={<PrintIcon className="h-4 w-4" />}>
            Print
          </Button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied ? 'Link copied to the clipboard' : ''}
          </span>
        </div>
      </div>
    </header>
  );
}

/** Every reading on one line, each a link to where it is explained. */
function Glance({ data, why, signal, group }: { data: AnalyzeResponse; why: WhyState; signal: SignalState; group: ResilienceState }) {
  const { asset, analysis } = data;
  const loadingSignal = signal.status === 'loading';
  const read = signal.status === 'done' && signal.data.status === 'ok' ? signal.data.reading : null;
  const volatility = signal.status === 'done' ? signal.data.volatility : null;
  const board = group.status === 'done' ? group.board : null;
  const place = volatility !== null && board ? placeInGroup(groupSymbol(data.history), volatility, board) : null;
  const times = timesNormal(asset.percentChange24h, volatility);
  const none = { value: 'No verified history', className: 'text-ink-3', note: 'Not scored' };

  const cells: Array<{ href: string; label: string; loading?: boolean; value: string; className: string; note: string }> = [
    why.status === 'done' || why.status === 'loading'
      ? {
          href: '#why',
          label: 'Why it moved',
          loading: why.status === 'loading',
          value: why.status === 'done' ? why.why.short : '',
          className: 'text-ink',
          note: why.status === 'done' && why.why.move?.isDistinct ? `From ${new Date(why.why.move.start * 1000).toISOString().slice(11, 16)} UTC` : 'Last 24 hours'
        }
      : { href: '#reading', label: 'Reading', value: analysis.primary.title, className: TONE_TEXT[analysis.primary.tone], note: 'Last 24 hours' },
    {
      href: '#resilience',
      label: "Today's size",
      loading: loadingSignal,
      ...(times === null ? none : { value: `${times.toFixed(1)}× normal`, className: times >= 2 ? 'text-caution' : 'text-ink', note: describeSize(times) })
    },
    {
      href: '#trend',
      label: 'Trend',
      loading: loadingSignal,
      ...(read
        ? { value: read.label, className: read.score >= 15 ? 'text-pos' : read.score <= -15 ? 'text-neg' : 'text-ink', note: `Score ${read.score > 0 ? '+' : ''}${read.score} on a ±100 scale` }
        : none)
    },
    {
      href: '#resilience',
      label: 'Resilience',
      loading: loadingSignal || group.status === 'loading',
      ...(place ? { value: BAND_LABEL[place.band], className: 'text-ink', note: `Calmer than ${place.wilder} of ${place.others}` } : volatility === null ? none : { value: 'Unavailable', className: 'text-ink-3', note: 'Group not loaded' })
    }
  ];

  return (
    <nav aria-label="Readings at a glance" className="mb-6">
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-line bg-line lg:grid-cols-4">
        {cells.map((c) => (
          <li key={c.label} className="min-w-0 bg-surface">
            <a href={c.href} className="block h-full px-4 py-4 transition-colors duration-state hover:bg-raised sm:px-5" aria-busy={c.loading || undefined}>
              <span className="over block">{c.label}</span>
              {c.loading ? (
                <span className="mt-2 block" aria-label="Loading">
                  <span className="skeleton block h-6 w-28 max-w-full" />
                  <span className="skeleton mt-2 block h-4 w-20" />
                </span>
              ) : (
                <>
                  <span className={`mt-2 block truncate text-16 font-medium leading-6 sm:text-18 ${c.className}`} title={c.value}>
                    {c.value}
                  </span>
                  <span className="mt-2 block truncate text-13 leading-4 text-ink-3">{c.note}</span>
                </>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Section index that stays under the masthead and marks the section in view. */
function SectionIndex() {
  const [current, setCurrent] = useState<string>('why');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : Infinity);
        let best: string | null = null;
        let bestTop = Infinity;
        for (const [id, top] of visible) if (top < bestTop) (best = id), (bestTop = top);
        if (best) setCurrent(best);
      },
      { rootMargin: '-140px 0px -55% 0px' }
    );
    for (const s of DOSSIER_SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    // Keep the current item scrolled into view inside the index on phones.
    // Only the index scrolls: scrollIntoView would also interrupt the page's own scroll.
    const item = document.querySelector<HTMLElement>(`[data-index="${current}"]`);
    const track = item?.closest<HTMLElement>('.scroller');
    if (item && track) track.scrollTo({ left: item.parentElement!.offsetLeft - (track.clientWidth - item.offsetWidth) / 2 });
  }, [current]);

  return (
    <nav aria-label="Dossier sections" className="no-print sticky top-16 z-30 -mx-5 border-y border-line bg-canvas/95 backdrop-blur-md sm:-mx-8">
      <ol className="scroller relative flex gap-1 px-5 sm:px-8">
        {DOSSIER_SECTIONS.map((s, i) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              data-index={s.id}
              aria-current={current === s.id ? 'location' : undefined}
              className={`relative inline-flex h-12 items-center gap-2 px-3 text-14 transition-colors duration-state ${
                current === s.id ? 'text-ink' : 'text-ink-3 hover:text-ink-2'
              }`}
            >
              <span className="num text-12 text-ink-3">{String(i + 1).padStart(2, '0')}</span>
              {s.label}
              <span
                aria-hidden="true"
                className={`absolute inset-x-3 bottom-0 h-px origin-left bg-accent transition-transform duration-state ease-out ${current === s.id ? 'scale-x-100' : 'scale-x-0'}`}
              />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ------------------------------------------------------------------ */

const CONFIDENCE_COPY = {
  high: { text: 'All core metrics reported', className: 'text-ink-3' },
  moderate: { text: 'Some metrics missing', className: 'text-caution' },
  limited: { text: 'Limited data, read with care', className: 'text-caution' }
} as const;

function Reading({ data }: { data: AnalyzeResponse }) {
  const { analysis } = data;
  const confidence = CONFIDENCE_COPY[analysis.confidence];
  const supporting: Array<{ role: string; driver: Pick<Driver, 'title' | 'explanation' | 'tone'> }> = [
    ...(analysis.secondary ? [{ role: 'Also in the data', driver: analysis.secondary }] : []),
    { role: 'Market structure', driver: analysis.structure }
  ];

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
      <div className="lg:col-span-8">
        <p className="over flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>02 · Primary reading</span>
          <span className={confidence.className}>{confidence.text}</span>
        </p>
        <h2 id="reading-title" className={`display mt-4 text-32 sm:text-44 ${TONE_TEXT[analysis.primary.tone]}`}>
          {analysis.primary.title}
        </h2>
        <p className="mt-6 max-w-prose text-18 text-ink">{analysis.verdict}</p>
        <p className="mt-4 max-w-prose text-16 text-ink-2">{analysis.primary.explanation}</p>
      </div>
      <dl className="grid content-start gap-px self-start border-y border-line bg-line lg:col-span-4">
        {supporting.map(({ role, driver }) => (
          <div key={role} className="bg-canvas py-5">
            <dt className="over flex items-center gap-2">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${TONE_RULE[driver.tone]}`} />
              {role}
            </dt>
            <dd className={`mt-2 text-18 font-medium ${TONE_TEXT[driver.tone]}`}>{driver.title}</dd>
            <dd className="mt-2 text-14 text-ink-2">{driver.explanation}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const FRESHNESS_DOT: Record<Freshness, string> = {
  fresh: 'bg-pos live-dot',
  delayed: 'bg-caution',
  stale: 'bg-neg',
  unknown: 'bg-ink-3'
};

function QuoteTime({ data }: { data: AnalyzeResponse }) {
  const { asset } = data;
  const freshness = classifyFreshness(asset.lastUpdated);
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${FRESHNESS_DOT[freshness]}`} />
      <span className={freshness === 'fresh' || freshness === 'unknown' ? 'text-ink-2' : 'text-caution'}>{FRESHNESS_COPY[freshness]}</span>
      <span className="text-ink-3">
        · {asset.dataSource ?? 'CoinMarketCap'}
        {asset.lastUpdated ? `, ${relativeTime(asset.lastUpdated)}` : ''}
      </span>
    </span>
  );
}

function Figures({ data }: { data: AnalyzeResponse }) {
  const { asset } = data;
  const turnover = data.analysis.signals.turnoverLevel;
  const dex = asset.dex;

  return (
    <dl className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
      <Figure
        className="bg-canvas"
        label="7d change"
        value={formatPercent(asset.percentChange7d)}
        sub={asset.percentChange30d !== null ? `${formatPercent(asset.percentChange30d)} in 30d` : null}
        subClass={changeColor(asset.percentChange30d)}
      />
      <Figure
        className="bg-canvas"
        label="1h change"
        value={formatPercent(asset.percentChange1h)}
      />
      <Figure
        className="bg-canvas"
        label="Market cap"
        value={formatCompactUsd(asset.marketCap)}
        sub={asset.fullyDilutedMarketCap !== null ? `${formatCompactUsd(asset.fullyDilutedMarketCap)} diluted` : null}
      />
      <Figure
        className="bg-canvas"
        label="24h volume"
        value={formatCompactUsd(asset.volume24h)}
        sub={asset.volumeChange24h !== null ? `${formatPercent(asset.volumeChange24h)} vs prior` : null}
        subClass={changeColor(asset.volumeChange24h)}
      />
      {dex ? (
        <Figure className="col-span-2 bg-canvas lg:col-span-1" label="Pool liquidity" value={formatCompactUsd(dex.liquidityUsd)} sub={dex.quoteSymbol ? `${asset.symbol}/${dex.quoteSymbol} pool` : null} />
      ) : (
        <Figure
          className="col-span-2 bg-canvas lg:col-span-1"
          label="Volume / cap"
          value={formatRatio(asset.volumeToMarketCap)}
          sub={turnover === 'unknown' ? null : `${turnover} turnover`}
        />
      )}
    </dl>
  );
}

/* ------------------------------------------------------------------ */

function Evidence({ evidence }: { evidence: EvidenceReport }) {
  return (
    <div>
      <div className="py-6">
        <h3 className="text-16 font-medium text-ink">Observed</h3>
        <p className="mt-1 text-13 text-ink-3">Reported by the data provider. No interpretation.</p>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
          {evidence.observed.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="truncate text-13 text-ink-3">{fact.label}</dt>
              <dd className={`num mt-1 text-16 ${fact.tone === 'neutral' ? 'text-ink' : TONE_TEXT[fact.tone]}`}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-px border-y border-line bg-line md:grid-cols-2">
        <ReasonList title="Consistent with the reading" items={evidence.supporting} empty="No observation strongly backs the reading." tone="bg-pos" className="md:pr-8" />
        <ReasonList title="Cuts against it" items={evidence.opposing} empty="Nothing in the data contradicts the reading." tone="bg-neg" className="md:pl-8" />
      </div>

      <div className="grid grid-cols-1 gap-px border-b border-line bg-line md:grid-cols-2">
        <div className="bg-canvas py-6 md:pr-8">
          <h3 className="text-16 font-medium text-ink">What would change this reading</h3>
          <p className="mt-1 text-13 text-ink-3">Interpretation, not a forecast.</p>
          <p className="mt-3 text-14 text-ink-2">{evidence.invalidation}</p>
          <h3 className="mt-6 text-16 font-medium text-ink">Worth re-checking</h3>
          <ul className="mt-3 space-y-2">
            {evidence.watchNext.map((item) => (
              <li key={item} className="text-14 text-ink-2">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-canvas py-6 md:pl-8">
          <h3 className="text-16 font-medium text-ink">Outside the data</h3>
          <p className="mt-1 text-13 text-ink-3">Market data cannot show these. If one of them is the real cause, this dossier will not see it.</p>
          <ul className="mt-3 space-y-2">
            {evidence.outsideData.map((item) => (
              <li key={item} className="flex gap-3 text-14 text-ink-2">
                <span aria-hidden="true" className="mt-[10px] h-px w-3 shrink-0 bg-ink-3" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ReasonList({ title, items, empty, tone, className }: { title: string; items: string[]; empty: string; tone: string; className: string }) {
  return (
    <div className={`bg-canvas py-6 ${className}`}>
      <h3 className="flex items-center gap-2 text-16 font-medium text-ink">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone}`} />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-3 text-14 text-ink-3">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li key={item} className="text-14 text-ink-2">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function MarketContextPanel({ data }: { data: AnalyzeResponse }) {
  const context = useMarketContext();
  const { asset } = data;
  const btc = context?.btc ?? null;
  const global = context?.global ?? null;
  const isBtc = btc !== null && btc.id === asset.id;
  const relative = !isBtc && btc?.percentChange24h != null && asset.percentChange24h !== null ? asset.percentChange24h - btc.percentChange24h : null;

  return (
    <div>
      <h3 className="text-16 font-medium text-ink">Market context</h3>
      <p className="mt-1 text-13 text-ink-3">Whether the move is this asset or the whole market.</p>
      {context === null ? (
        <div className="mt-4 space-y-3" aria-label="Loading market context">
          <div className="skeleton h-5" />
          <div className="skeleton h-5" />
        </div>
      ) : !btc && !global ? (
        <p className="mt-4 text-14 text-ink-2">Market-wide data is unavailable right now.</p>
      ) : (
        <dl className="mt-3">
          {btc && !isBtc ? <Row label="Bitcoin, 24h" value={formatPercent(btc.percentChange24h)} className={changeColor(btc.percentChange24h)} /> : null}
          {global?.marketCapChange24h != null ? (
            <Row label="Total market cap, 24h" value={formatPercent(global.marketCapChange24h)} className={changeColor(global.marketCapChange24h)} />
          ) : null}
          {relative !== null ? (
            <Row
              label={`${asset.symbol} relative to BTC`}
              value={`${relative > 0 ? '+' : ''}${relative.toFixed(Math.abs(relative) >= 10 ? 1 : 2)} pts`}
              className={changeColor(relative)}
            />
          ) : null}
          {global?.btcDominance != null ? <Row label="BTC dominance" value={`${global.btcDominance.toFixed(1)}%`} /> : null}
        </dl>
      )}
    </div>
  );
}

function Sources({ data }: { data: AnalyzeResponse }) {
  const { analysis, asset } = data;
  const sourceLink =
    asset.dataSourceUrl ??
    (asset.dataSource !== 'DexScreener' && /^[a-z0-9-]+$/.test(asset.slug) ? `https://coinmarketcap.com/currencies/${asset.slug}/` : null);

  return (
    <div className="grid grid-cols-1 gap-10 pt-2 lg:grid-cols-12 lg:gap-8">
      <dl className="lg:col-span-7">
        {analysis.dataUsed.map((point) => (
          <Row key={point.label} label={point.label} value={point.value} note={point.note} />
        ))}
        {asset.circulatingSupply !== null ? <Row label="Circulating supply" value={`${formatCompactNumber(asset.circulatingSupply)} ${asset.symbol}`} /> : null}
      </dl>
      <div className="space-y-4 text-14 text-ink-2 lg:col-span-5">
        {analysis.missing.length > 0 ? (
          <p className="border-l-2 border-caution pl-4 text-caution">
            Not reported for this asset: {analysis.missing.join(', ')}. The reading uses what remains.
          </p>
        ) : null}
        <p>
          Source: {asset.dataSource ?? 'CoinMarketCap'}
          {asset.lastUpdated ? `, quote time ${new Date(asset.lastUpdated).toLocaleString()}` : ', quote time not reported'}.
          {asset.dataSource === 'DexScreener' ? ' Figures describe the single most liquid matching pool.' : ''} Dossier assembled{' '}
          {new Date(data.generatedAt).toLocaleString()}.
        </p>
        {sourceLink ? (
          <a href={sourceLink} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-[44px] items-center gap-2">
            View on {asset.dataSource === 'DexScreener' ? 'DexScreener' : 'CoinMarketCap'}
            <LinkIcon className="h-3 w-3" />
          </a>
        ) : null}
        <p className="text-13 text-ink-3">{APP.disclaimer}</p>
      </div>
    </div>
  );
}
