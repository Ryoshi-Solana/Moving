'use client';

import { useEffect, useState } from 'react';

import type { StoriesResponse } from '@/types';

type State = { status: 'loading' } | { status: 'error' } | { status: 'done'; data: StoriesResponse };

/** Kept for returning from a dossier; the server's copy lives about as long. */
const MAX_AGE_MS = 180_000;
let pending: Promise<StoriesResponse> | null = null;
let loadedAt = 0;

function load(): Promise<StoriesResponse> {
  if (!pending || Date.now() - loadedAt > MAX_AGE_MS) {
    loadedAt = Date.now();
    pending = fetch('/api/stories', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<StoriesResponse>) : Promise.reject(new Error(String(r.status)))))
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export function useStories(): State {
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
