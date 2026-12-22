'use client';

import { useEffect, useState } from 'react';

import { historyQuery } from '@/lib/history';
import type { HistorySource, ResilienceBoard, SignalResponse } from '@/types';

export type SignalState = { status: 'none' } | { status: 'loading' } | { status: 'error' } | { status: 'done'; data: SignalResponse };

export async function fetchSignal(source: HistorySource, price: number, signal?: AbortSignal): Promise<SignalResponse> {
  const params = new URLSearchParams(historyQuery(source, '7D', price));
  params.delete('range');
  const response = await fetch(`/api/signal?${params.toString()}`, { signal });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as SignalResponse;
}

/** The bias and volatility for one asset. 'none' when no venue can be checked. */
export function useSignal(source: HistorySource | null, price: number | null): SignalState {
  const possible = source !== null && price !== null;
  const [state, setState] = useState<SignalState>({ status: possible ? 'loading' : 'none' });

  useEffect(() => {
    if (!source || price === null) {
      setState({ status: 'none' });
      return;
    }
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchSignal(source, price, controller.signal)
      .then((data) => setState({ status: 'done', data }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [source, price]);

  return state;
}

export type ResilienceState = { status: 'loading' } | { status: 'done'; board: ResilienceBoard | null };

/** One request per page view: the group is the same for every coin. */
let boardPromise: Promise<ResilienceBoard | null> | null = null;

function loadBoard(): Promise<ResilienceBoard | null> {
  boardPromise ??= fetch('/api/resilience')
    .then((r) => (r.ok ? (r.json() as Promise<{ board: ResilienceBoard | null }>) : Promise.reject(new Error(String(r.status)))))
    .then((body) => body.board)
    .catch(() => null)
    .then((board) => {
      // A failure is not remembered: the next dossier asks again.
      if (board === null) boardPromise = null;
      return board;
    });
  return boardPromise;
}

export function useResilience(): ResilienceState {
  const [state, setState] = useState<ResilienceState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    void loadBoard().then((board) => alive && setState({ status: 'done', board }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
