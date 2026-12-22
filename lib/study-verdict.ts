import { MODEL_STUDY } from '@/lib/model-study';

/** Below this many points over the baseline, a hit rate counts as no edge. */
export const EDGE_POINTS = 3;

interface Side {
  hitRate: number;
  baseline: number;
}

export function hasEdge(pooled: { bullish: Side; bearish: Side }): boolean {
  return [pooled.bullish, pooled.bearish].some((s) => s.hitRate - s.baseline >= EDGE_POINTS);
}

/** The long-window result in one clause, so copy can never outlive the numbers. */
export const STUDY_VERDICT = hasEdge(MODEL_STUDY.pooled)
  ? 'over three years of history it beat its baseline on at least one side'
  : 'over three years of history, on average, it did no better than calling the same direction every day';
