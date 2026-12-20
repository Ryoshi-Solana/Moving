import { classifyFreshness, FRESHNESS_COPY } from '@/lib/freshness';
import { formatCompactUsd, formatPercent, formatPrice, formatRatio } from '@/lib/format';
import type { AnalyzeResponse, Candle } from '@/types';

/**
 * Side-by-side comparison. Pure presentation over two existing analyses: no
 * new scoring, and every row is a figure one of the two dossiers already shows.
 */

export interface CompareRow {
  label: string;
  a: string;
  b: string;
  /** Raw values for colouring and "which is larger"; null when not reported. */
  aValue: number | null;
  bValue: number | null;
  signed: boolean;
}

const MISSING = 'Not reported';

function row(label: string, a: number | null, b: number | null, fmt: (v: number) => string, signed = false): CompareRow {
  return { label, a: a === null ? MISSING : fmt(a), b: b === null ? MISSING : fmt(b), aValue: a, bValue: b, signed };
}

export function compareRows(a: AnalyzeResponse, b: AnalyzeResponse): CompareRow[] {
  const x = a.asset;
  const y = b.asset;
  const pct = (v: number) => formatPercent(v);
  return [
    row('Price', x.price, y.price, formatPrice),
    row('Change, 1h', x.percentChange1h, y.percentChange1h, pct, true),
    row('Change, 24h', x.percentChange24h, y.percentChange24h, pct, true),
    row('Change, 7d', x.percentChange7d, y.percentChange7d, pct, true),
    row('Change, 30d', x.percentChange30d, y.percentChange30d, pct, true),
    row('Market cap', x.marketCap, y.marketCap, formatCompactUsd),
    row('24h volume', x.volume24h, y.volume24h, formatCompactUsd),
    row('Volume vs prior 24h', x.volumeChange24h, y.volumeChange24h, pct, true),
    row('Volume / market cap', x.volumeToMarketCap, y.volumeToMarketCap, formatRatio),
    row('Volume confirmation', a.analysis.signals.volumeConfirmation, b.analysis.signals.volumeConfirmation, (v) => v.toFixed(2)),
    row('Trend alignment', a.analysis.signals.trendAlignment, b.analysis.signals.trendAlignment, (v) => v.toFixed(2))
  ];
}

/**
 * Differences in where and how the two sets of numbers were measured. These
 * come before the figures on the page: comparing a CoinMarketCap aggregate
 * with a single DEX pool is not like for like, and the reader should know.
 */
export function qualityNotes(a: AnalyzeResponse, b: AnalyzeResponse, now = Date.now()): string[] {
  const notes: string[] = [];
  const srcA = a.asset.dataSource ?? 'CoinMarketCap';
  const srcB = b.asset.dataSource ?? 'CoinMarketCap';
  if (srcA !== srcB) {
    const dex = srcA === 'DexScreener' ? a.asset.symbol : b.asset.symbol;
    const cmc = srcA === 'DexScreener' ? b.asset.symbol : a.asset.symbol;
    notes.push(
      `${dex} is measured on a single DexScreener pool; ${cmc} is CoinMarketCap's aggregate across venues. Volume and market cap are not like for like.`
    );
  } else if (srcA === 'DexScreener') {
    notes.push('Both figures describe one DexScreener pool each, not every market the tokens trade on.');
  }

  for (const side of [a, b]) {
    const fresh = classifyFreshness(side.asset.lastUpdated, now);
    if (fresh !== 'fresh') notes.push(`${side.asset.symbol}: ${FRESHNESS_COPY[fresh].toLowerCase()}.`);
    if (side.analysis.missing.length > 0) {
      notes.push(`${side.asset.symbol}: not reported by the provider: ${side.analysis.missing.join(', ')}.`);
    }
  }

  if (Boolean(a.history) !== Boolean(b.history)) {
    const without = a.history ? b.asset.symbol : a.asset.symbol;
    notes.push(`${without} has no verified price-history venue, so the chart shows one line only.`);
  }
  if (a.analysis.confidence !== b.analysis.confidence) {
    notes.push(
      `Data coverage differs: ${a.asset.symbol} is ${a.analysis.confidence}, ${b.asset.symbol} is ${b.analysis.confidence}.`
    );
  }
  return notes;
}

/** Percent change of each close from the first close, for overlaying two assets on one axis. */
export function rebase(candles: Candle[]): Array<{ t: number; pct: number }> {
  const first = candles.find((c) => Number.isFinite(c.c) && c.c > 0);
  if (!first) return [];
  return candles.filter((c) => Number.isFinite(c.c) && c.c > 0).map((c) => ({ t: c.t, pct: ((c.c - first.c) / first.c) * 100 }));
}

/** The two queries from a compare URL, sanitised; null when either side is missing. */
export function parseComparePair(a: string | null, b: string | null): [string, string] | null {
  const clean = (v: string | null) => (v ?? '').trim().slice(0, 64);
  const x = clean(a);
  const y = clean(b);
  if (!x || !y) return null;
  return [x, y];
}
