'use client';

import { useEffect, useState } from 'react';

import type { MoodResponse } from '@/types';

type State = { status: 'loading' } | { status: 'error' } | { status: 'done'; data: MoodResponse };

const MAX_AGE_MS = 300_000;
let pending: Promise<MoodResponse> | null = null;
let loadedAt = 0;

function load(): Promise<MoodResponse> {
  if (!pending || Date.now() - loadedAt > MAX_AGE_MS) {
    loadedAt = Date.now();
    pending = fetch('/api/mood', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<MoodResponse>) : Promise.reject(new Error(String(r.status)))))
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export function useMood(): State {
  const [state, setState] = useState<State>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    load()
      .then((data) => alive && setState({ status: 'done', data }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
