'use client';

import { useEffect, useState } from 'react';

import { MAX_PRICE_GAP, POOL_PRICE_GAP } from '@/lib/history';
import type { AssetSnapshot, HistorySource, WhyReport, WhyResponse } from '@/types';

export type WhyState = { status: 'none' } | { status: 'loading' } | { status: 'error' } | { status: 'done'; why: WhyReport };

function whyUrl(source: HistorySource, asset: AssetSnapshot): string {
  const params = new URLSearchParams({ provider: source.provider });
  if (source.provider === 'coinbase') params.set('product', source.product);
  else {
    params.set('network', source.network);
    params.set('pool', source.pool);
    if (asset.primaryContract) params.set('token', asset.primaryContract.address);
  }
  params.set('symbol', asset.symbol.replace(/[\s<>"'&]/g, '').slice(0, 20));
  params.set('name', asset.name.replace(/[<>"&]/g, '').slice(0, 60));
  return `/api/why?${params.toString()}`;
}

/** What moved the coin. 'none' when no venue can be checked or its price is another coin's. */
export function useWhy(source: HistorySource | null, asset: AssetSnapshot): WhyState {
  const url = source && asset.price !== null ? whyUrl(source, asset) : null;
  const { price } = asset;
  const [state, setState] = useState<WhyState>({ status: url ? 'loading' : 'none' });

  useEffect(() => {
    if (!url || price === null) {
      setState({ status: 'none' });
      return;
    }
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetch(url, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<WhyResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((why) => {
        const gap = url.includes('provider=coinbase') ? MAX_PRICE_GAP : POOL_PRICE_GAP;
        if (why.status !== 'ok' || Math.abs(why.lastPrice / price - 1) > gap) setState({ status: 'none' });
        else setState({ status: 'done', why });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [url, price]);

  return state;
}
