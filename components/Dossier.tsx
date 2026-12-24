'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { buildEvidence } from '@/analysis/evidence';
import { Button, buttonClass } from '@/components/Button';
import { BookmarkIcon, CheckIcon, CompareIcon, CopyLinkIcon, LinkIcon, PrintIcon } from '@/components/icons';
import { Bias } from '@/components/Bias';
import { CoinLogo } from '@/components/CoinLogo';
import { MoveSplit } from '@/components/MoveSplit';
import { Odds } from '@/components/Odds';
import { PriceChart } from '@/components/PriceChart';
import { Resilience } from '@/components/Resilience';
import { MoveProfile, SignalGauges } from '@/components/Signals';
import { useWatchlist, watchlist } from '@/components/stores';
import { changeColor, Figure, More, Row, stagger, TileHead, TONE_RULE, TONE_TEXT } from '@/components/ui';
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
import { describeOdds, leanOf } from '@/lib/odds';
import { BAND_LABEL, describeSize, groupSymbol, placeInGroup, timesNormal } from '@/lib/resilience';
import { reopenQuery, watchKeyFor } from '@/lib/watchlist';
import type { AnalyzeResponse, Driver, EvidenceReport, HistoryRange, WhyReport } from '@/types';

export const DOSSIER_SECTIONS = [
  { id: 'why', label: 'Why' },
  { id: 'price', label: 'Price' },
  { id: 'trend', label: 'Trend' },
  { id: 'odds', label: 'Odds' },
  { id: 'resilience', label: 'Resilience' },
  { id: 'reading', label: 'Figures' },
  { id: 'questions', label: 'Questions' }
] as const;

/**
 * The investigation dossier. Reading order: who and how much → why it moved →
 * every reading at a glance → price → trend and resilience → the figures, with
 * evidence, signals and sources folded under them → questions. Every number is a reported or explicitly derived value; a value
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

  // Folded detail belongs on paper too, and a link into it has to open it.
  useEffect(() => {
    const folded = () => document.querySelectorAll<HTMLDetailsElement>('details[data-more]');
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      opened = [...folded()].filter((d) => !d.open);
      opened.forEach((d) => (d.open = true));
    };
    const after = () => opened.forEach((d) => (d.open = false));
    const reveal = () => {
      const target = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
      if (target instanceof HTMLDetailsElement) target.open = true;
    };
    reveal();
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    window.addEventListener('hashchange', reveal);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      window.removeEventListener('hashchange', reveal);
    };
  }, []);

  return (
    <article aria-labelledby="dossier-title">
      <p className="print-only mb-4 text-12">
        MOVING dossier for {asset.name} ({asset.symbol}), generated {new Date(data.generatedAt).toLocaleString()}. {APP.disclaimer}
      </p>
      <div className="enter" style={stagger(0)}>
        <DossierHeader data={data} query={query} />
      </div>
      <SectionIndex />

      <div className="space-y-3 pt-3 sm:space-y-4 sm:pt-4">
        <section id="why" aria-labelledby="why-title" className="enter" style={stagger(1)}>
          <Why asset={asset} state={why} />
        </section>

        <Glance data={data} signal={signal} group={group} />

        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
          <section id="price" aria-labelledby="price-title" className="tile lg:col-span-7">
            <PriceChart source={data.history ?? null} refPrice={asset.price} symbol={asset.symbol} range={range} onRange={onRange} />
          </section>
          <section id="split" aria-labelledby="split-title" className="tile lg:col-span-5">
            <MoveSplit asset={asset} member={groupSymbol(data.history)} signal={signal} group={group} />
          </section>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          <section id="trend" aria-labelledby="trend-title" className="tile">
            <Bias asset={asset} state={signal} />
          </section>
          <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
            <section id="odds" aria-labelledby="odds-title" className="tile">
              <Odds asset={asset} signal={signal} />
            </section>
            <section id="resilience" aria-labelledby="resilience-title" className="tile flex-1">
              <Resilience asset={asset} member={groupSymbol(data.history)} signal={signal} group={group} />
            </section>
          </div>
        </div>

        <section id="reading" aria-labelledby="reading-title" className="tile">
          <Reading data={data} />
          <div id="figures" className="scroll-mt-32 pt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-4 text-14">
              <h3 className="text-18 font-semibold text-ink">Key figures</h3>
              <QuoteTime data={data} />
            </div>
            <Figures data={data} />
          </div>
          <div className="mt-3 space-y-2">
            <More id="evidence" title="Evidence" note="What the reading rests on, and what cuts against it">
              <Evidence evidence={evidence} />
            </More>
            <More id="readings" title="Signal readings" note="The engine's inputs, on its own thresholds">
              <div className="grid grid-cols-1 gap-10 pt-2 md:grid-cols-3">
                <MoveProfile asset={asset} />
                <SignalGauges signals={analysis.signals} />
                <MarketContextPanel data={data} />
              </div>
            </More>
            <More id="sources" title="Sources and data used">
              <Sources data={data} />
            </More>
          </div>
        </section>

        <section id="questions" aria-labelledby="follow-up" className="no-print tile">
          {questions(why.status === 'done' ? why.why : null)}
        </section>
      </div>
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
    <header className="pb-5 pt-6 sm:pt-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <CoinLogo url={asset.logoUrl} symbol={asset.symbol} size={64} className="max-sm:!h-12 max-sm:!w-12" />
          <div className="min-w-0">
            <p className="over flex flex-wrap gap-x-3 gap-y-1">
              <span className="text-ink-2">{asset.symbol}</span>
              {asset.rank ? <span>Rank {asset.rank}</span> : null}
              {asset.chain ? <span>{asset.chain}</span> : null}
            </p>
            <h1 id="dossier-title" className="display mt-1 truncate pb-1 text-44 text-ink sm:text-60">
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
          <p className="display num text-44 leading-none text-ink sm:text-60">{asset.price === null ? <span className="text-18 text-ink-3">Price not reported</span> : formatPrice(asset.price)}</p>
          <p className={`num mt-2 text-18 font-semibold ${changeColor(asset.percentChange24h)}`}>
            {asset.percentChange24h === null ? '24h change not reported' : `${formatPercent(asset.percentChange24h)} in 24h`}
            {delta !== null ? <span className="font-normal text-ink-3"> ({signedPrice(delta)})</span> : null}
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

/** The other readings, each a link to where it is explained. */
function Glance({ data, signal, group }: { data: AnalyzeResponse; signal: SignalState; group: ResilienceState }) {
  const { asset, analysis } = data;
  const loadingSignal = signal.status === 'loading';
  const read = signal.status === 'done' && signal.data.status === 'ok' ? signal.data.reading : null;
  const volatility = signal.status === 'done' ? signal.data.volatility : null;
  const odds = signal.status === 'done' ? signal.data.odds : null;
  const board = group.status === 'done' ? group.board : null;
  const place = volatility !== null && board ? placeInGroup(groupSymbol(data.history), volatility, board) : null;
  const times = timesNormal(asset.percentChange24h, volatility);
  const none = { value: 'Not scored', note: 'No verified history' };

  const cells: Array<{ href: string; label: string; loading?: boolean; value: string; skin?: string; note: string }> = [
    {
      href: '#trend',
      label: 'Trend',
      loading: loadingSignal,
      ...(read
        ? { value: read.label, skin: read.score >= 15 ? 'tile-up' : read.score <= -15 ? 'tile-down' : '', note: `${read.score > 0 ? '+' : ''}${read.score} on a ±100 scale` }
        : none)
    },
    {
      href: '#resilience',
      label: "Today's size",
      loading: loadingSignal,
      ...(times === null ? none : { value: `${times.toFixed(1)}× normal`, note: sentence(describeSize(times)) })
    },
    {
      href: '#resilience',
      label: 'Resilience',
      loading: loadingSignal || group.status === 'loading',
      ...(place ? { value: BAND_LABEL[place.band], note: `Calmer than ${place.wilder} of ${place.others} coins` } : volatility === null ? none : { value: 'Unavailable', note: 'Group not loaded' })
    },
    odds || loadingSignal
      ? { href: '#odds', label: 'Next 7 days', loading: loadingSignal, value: odds ? describeOdds(odds) : '', skin: odds ? ODDS_SKIN[leanOf(odds) ?? 'none'] : '', note: odds ? `${odds.drop}% fell 10%, ${odds.rise}% rose 10%` : '' }
      : { href: '#reading', label: 'Reading', value: analysis.primary.title, note: 'From the last 24 hours' }
  ];

  return (
    <nav aria-label="Readings at a glance">
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cells.map((c) => (
          <li key={c.label} className="flex min-w-0">
            <a href={c.href} className={`tile tile-link flex min-h-[140px] w-full flex-col ${c.loading ? '' : (c.skin ?? '')}`} aria-busy={c.loading || undefined}>
              <span className="over">{c.label}</span>
              {c.loading ? (
                <span className="mt-auto" aria-label="Loading">
                  <span className="skeleton block h-7 w-28 max-w-full" />
                  <span className="skeleton mt-2 block h-4 w-20" />
                </span>
              ) : (
                <span className="mt-auto pt-3">
                  <span className="block text-18 font-bold leading-6 tracking-[-0.02em] text-ink sm:text-24">{c.value}</span>
                  <span className="mt-1 block text-14 text-ink-3">{c.note}</span>
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const ODDS_SKIN = { drop: 'tile-down', rise: 'tile-up', none: '' } as const;

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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
    <nav aria-label="Dossier sections" className="no-print sticky top-16 z-30 -mx-4 bg-canvas/95 backdrop-blur-md sm:-mx-8">
      <ol className="scroller relative flex gap-1 px-4 py-2 sm:px-8">
        {DOSSIER_SECTIONS.map((s) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              data-index={s.id}
              aria-current={current === s.id ? 'location' : undefined}
              className={`inline-flex h-11 items-center rounded-full px-4 text-14 font-medium transition-colors duration-state ${
                current === s.id ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink'
              }`}
            >
              {s.label}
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
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-8">
        <p className="over flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>What the figures say</span>
          <span className={confidence.className}>{confidence.text}</span>
        </p>
        <h2 id="reading-title" className={`display mt-2 text-32 sm:text-44 ${TONE_TEXT[analysis.primary.tone]}`}>
          {analysis.primary.title}
        </h2>
        <p className="mt-4 max-w-prose text-18 text-ink">{analysis.verdict}</p>
        <p className="mt-4 max-w-prose text-16 text-ink-2">{analysis.primary.explanation}</p>
      </div>
      <dl className="grid content-start gap-6 self-start lg:col-span-4">
        {supporting.map(({ role, driver }) => (
          <div key={role} className="min-w-0">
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
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      <Figure
        label="7d change"
        value={formatPercent(asset.percentChange7d)}
        sub={asset.percentChange30d !== null ? `${formatPercent(asset.percentChange30d)} in 30d` : null}
        subClass={changeColor(asset.percentChange30d)}
      />
      <Figure
        label="1h change"
        value={formatPercent(asset.percentChange1h)}
      />
      <Figure
        label="Market cap"
        value={formatCompactUsd(asset.marketCap)}
        sub={asset.fullyDilutedMarketCap !== null ? `${formatCompactUsd(asset.fullyDilutedMarketCap)} diluted` : null}
      />
      <Figure
        label="24h volume"
        value={formatCompactUsd(asset.volume24h)}
        sub={asset.volumeChange24h !== null ? `${formatPercent(asset.volumeChange24h)} vs prior` : null}
        subClass={changeColor(asset.volumeChange24h)}
      />
      {dex ? (
        <Figure className="max-sm:col-span-2" label="Pool liquidity" value={formatCompactUsd(dex.liquidityUsd)} sub={dex.quoteSymbol ? `${asset.symbol}/${dex.quoteSymbol} pool` : null} />
      ) : (
        <Figure
          className="max-sm:col-span-2"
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
      <div className="pb-8">
        <h3 className="text-16 font-semibold text-ink">Observed</h3>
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

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <ReasonList title="Consistent with the reading" items={evidence.supporting} empty="No observation strongly backs the reading." tone="bg-pos" />
        <ReasonList title="Cuts against it" items={evidence.opposing} empty="Nothing in the data contradicts the reading." tone="bg-neg" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-16 font-semibold text-ink">What would change this reading</h3>
          <p className="mt-1 text-13 text-ink-3">Interpretation, not a forecast.</p>
          <p className="mt-3 text-14 text-ink-2">{evidence.invalidation}</p>
          <h3 className="mt-6 text-16 font-semibold text-ink">Worth re-checking</h3>
          <ul className="mt-3 space-y-2">
            {evidence.watchNext.map((item) => (
              <li key={item} className="text-14 text-ink-2">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-16 font-semibold text-ink">Outside the data</h3>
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

function ReasonList({ title, items, empty, tone }: { title: string; items: string[]; empty: string; tone: string }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-16 font-semibold text-ink">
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
      <h3 className="text-16 font-semibold text-ink">Market context</h3>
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
