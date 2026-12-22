import 'server-only';

import { verifyHistory, venueLabel, venueUrl } from '@/lib/history';
import { LINK_DAYS } from '@/lib/market-link';
import { closedOnly, dailyReturns, dailyVolatility } from '@/lib/resilience';
import { backtest, biasTimeline, MIN_CANDLES, readSignal } from '@/lib/signal';
import { DAILY_INTERVAL, getDailyCandles } from '@/services/price-history';
import type { Candle, HistorySource, SignalResponse } from '@/types';

/**
 * The bias for one asset, from its venue's daily candles. The same identity
 * and freshness gate as the chart applies first: if the venue's latest close
 * does not match the quote on screen, no bias is produced at all, because a
 * confident reading about the wrong asset is worse than none.
 */
export async function getSignal(source: HistorySource, refPrice: number): Promise<SignalResponse> {
  const base = {
    venue: venueLabel(source),
    sourceUrl: venueUrl(source),
    fetchedAt: new Date().toISOString()
  };

  let candles: Candle[] = [];
  try {
    candles = await getDailyCandles(source);
  } catch (err) {
    console.warn('[signal] upstream unavailable', {
      provider: source.provider,
      detail: err instanceof Error ? err.message : String(err)
    });
    return { ...base, status: 'unavailable', candles: 0, reading: null, backtest: null, timeline: null, volatility: null, returns: [] };
  }

  const gate = verifyHistory(candles, refPrice, DAILY_INTERVAL);
  if (gate.status === 'stale' || gate.status === 'mismatch') {
    return { ...base, status: gate.status, candles: candles.length, reading: null, backtest: null, timeline: null, volatility: null, returns: [] };
  }
  if (gate.status !== 'verified') {
    return { ...base, status: 'unavailable', candles: candles.length, reading: null, backtest: null, timeline: null, volatility: null, returns: [] };
  }
  const closed = closedOnly(candles);
  const volatility = dailyVolatility(closed);
  const returns = dailyReturns(closed, LINK_DAYS);
  if (candles.length < MIN_CANDLES) {
    return { ...base, status: 'insufficient', candles: candles.length, reading: null, backtest: null, timeline: null, volatility, returns };
  }

  const reading = readSignal(candles);
  if (!reading) return { ...base, status: 'insufficient', candles: candles.length, reading: null, backtest: null, timeline: null, volatility, returns };
  return { ...base, status: 'ok', candles: candles.length, reading, backtest: backtest(candles, reading.score), timeline: biasTimeline(candles), volatility, returns };
}
