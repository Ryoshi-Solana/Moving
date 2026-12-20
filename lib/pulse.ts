import type { FieldPoint } from '@/types';

export interface MarketBreadth {
  up: number;
  down: number;
  flat: number;
  total: number;
  /** Median 24h price change across the pool, in percent. */
  median: number;
}

/**
 * Breadth of the day's move across the same top-100 pool the move field
 * plots: how many assets rose, fell or stayed flat, and the median change.
 * Derived from reported 24h changes only; null when there is no pool.
 */
export function marketBreadth(points: FieldPoint[] | null | undefined): MarketBreadth | null {
  if (!points || points.length === 0) return null;
  const changes = points.map((p) => p.priceChange24h).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (changes.length === 0) return null;
  const mid = Math.floor(changes.length / 2);
  const median = changes.length % 2 ? changes[mid] : (changes[mid - 1] + changes[mid]) / 2;
  return {
    up: changes.filter((v) => v > 0).length,
    down: changes.filter((v) => v < 0).length,
    flat: changes.filter((v) => v === 0).length,
    total: changes.length,
    median
  };
}
