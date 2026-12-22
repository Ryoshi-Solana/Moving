import { classifyFreshness, FRESHNESS_COPY } from '@/lib/freshness';
import { formatCompactUsd, formatPercent, formatPrice, formatRatio } from '@/lib/format';
import type { AnalyzeResponse, Candle } from '@/types';

/**
 * Side-by-side comparison of two to four assets. Pure presentation over the
 * existing analyses: no new scoring, and every row is a figure a dossier
 * already shows.
 */

export const COMPARE_MAX = 4;
/** URL parameter per slot, in order. `a` and `b` predate the other two. */
export const COMPARE_KEYS = ['a', 'b', 'c', 'd'] as const;
export type CompareKey = (typeof COMPARE_KEYS)[number];

export interface CompareCell {
  text: string;
  /** Raw value for colouring; null when not reported. */
  value: number | null;
}

export interface CompareRow {
  label: string;
  cells: CompareCell[];
  signed: boolean;
}

const MISSING = 'Not reported';

export function compareRows(list: AnalyzeResponse[]): CompareRow[] {
  const row = (label: string, pick: (d: AnalyzeResponse) => number | null, fmt: (v: number) => string, signed = false): CompareRow => ({
    label,
    signed,
    cells: list.map((d) => {
      const value = pick(d);
      return { value, text: value === null ? MISSING : fmt(value) };
    })
  });
  const pct = (v: number) => formatPercent(v);
  return [
    row('Price', (d) => d.asset.price, formatPrice),
    row('Change, 1h', (d) => d.asset.percentChange1h, pct, true),
    row('Change, 24h', (d) => d.asset.percentChange24h, pct, true),
    row('Change, 7d', (d) => d.asset.percentChange7d, pct, true),
    row('Change, 30d', (d) => d.asset.percentChange30d, pct, true),
    row('Market cap', (d) => d.asset.marketCap, formatCompactUsd),
    row('24h volume', (d) => d.asset.volume24h, formatCompactUsd),
    row('Volume vs prior 24h', (d) => d.asset.volumeChange24h, pct, true),
    row('Volume / market cap', (d) => d.asset.volumeToMarketCap, formatRatio),
    row('Volume confirmation', (d) => d.analysis.signals.volumeConfirmation, (v) => v.toFixed(2)),
    row('Trend alignment', (d) => d.analysis.signals.trendAlignment, (v) => v.toFixed(2))
  ];
}

const names = (list: AnalyzeResponse[]) => list.map((d) => d.asset.symbol).join(', ');

/**
 * Differences in where and how the numbers were measured. These come before
 * the figures on the page: comparing a CoinMarketCap aggregate with a single
 * DEX pool is not like for like, and the reader should know.
 */
export function qualityNotes(list: AnalyzeResponse[], now = Date.now()): string[] {
  const notes: string[] = [];
  const dex = list.filter((d) => d.asset.dataSource === 'DexScreener');
  const cmc = list.filter((d) => d.asset.dataSource !== 'DexScreener');
  if (dex.length && cmc.length) {
    notes.push(
      `${names(dex)}: measured on a single DexScreener pool. ${names(cmc)}: CoinMarketCap's aggregate across venues. Volume and market cap are not like for like.`
    );
  } else if (dex.length) {
    notes.push('Each figure describes one DexScreener pool, not every market the token trades on.');
  }

  for (const d of list) {
    const fresh = classifyFreshness(d.asset.lastUpdated, now);
    if (fresh !== 'fresh') notes.push(`${d.asset.symbol}: ${FRESHNESS_COPY[fresh].toLowerCase()}.`);
    if (d.analysis.missing.length > 0) {
      notes.push(`${d.asset.symbol}: not reported by the provider: ${d.analysis.missing.join(', ')}.`);
    }
  }

  const without = list.filter((d) => !d.history);
  if (without.length && without.length < list.length) {
    notes.push(`${names(without)}: no verified price-history venue, so not drawn on the chart.`);
  }
  if (new Set(list.map((d) => d.analysis.confidence)).size > 1) {
    notes.push(`Data coverage differs: ${list.map((d) => `${d.asset.symbol} is ${d.analysis.confidence}`).join(', ')}.`);
  }
  return notes;
}

/** Percent change of each close from the first close, for overlaying two assets on one axis. */
export function rebase(candles: Candle[]): Array<{ t: number; pct: number }> {
  const first = candles.find((c) => Number.isFinite(c.c) && c.c > 0);
  if (!first) return [];
  return candles.filter((c) => Number.isFinite(c.c) && c.c > 0).map((c) => ({ t: c.t, pct: ((c.c - first.c) / first.c) * 100 }));
}

/** The queries in a compare URL, sanitised, in slot order, empty ones skipped. */
export function parseCompareList(params: URLSearchParams): string[] {
  return COMPARE_KEYS.map((k) => (params.get(k) ?? '').trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, COMPARE_MAX);
}

/** What a compare URL should load: a coin on its own is measured against a benchmark. */
export function compareQueries(params: URLSearchParams): string[] {
  const list = parseCompareList(params);
  return list.length === 1 ? [...list, defaultBenchmark(list[0])] : list;
}

/** The benchmark offered next to a single coin: BTC, or ETH next to BTC. */
export function defaultBenchmark(query: string): string {
  return /^(btc|bitcoin)$/i.test(query.trim()) ? 'ETH' : 'BTC';
}
