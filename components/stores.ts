'use client';

import { useSyncExternalStore } from 'react';

import { addEntry, baselineFrom, parseBaselines, parseWatchlist, removeEntry } from '@/lib/watchlist';
import type { WatchBaseline, WatchEntry, WatchKey, WatchReading } from '@/types';

/**
 * Tiny external stores shared by the masthead, the palette, the dossier and
 * the watchlist. Everything here lives in this browser only.
 */

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

/* ---------------- watchlist ---------------- */

const LIST_KEY = 'moving:watchlist';
const BASE_KEY = 'moving:watch-baselines';

interface WatchState {
  ready: boolean;
  entries: WatchEntry[];
  baselines: Record<WatchKey, WatchBaseline>;
}

const watchStore = createStore<WatchState>({ ready: false, entries: [], baselines: {} });
const SERVER_WATCH: WatchState = { ready: false, entries: [], baselines: {} };

function persist(state: WatchState) {
  try {
    window.localStorage.setItem(LIST_KEY, JSON.stringify(state.entries));
    window.localStorage.setItem(BASE_KEY, JSON.stringify(state.baselines));
  } catch {
    /* Storage unavailable (private mode): the list still works for this visit. */
  }
}

function load() {
  if (watchStore.get().ready || typeof window === 'undefined') return;
  let entries: WatchEntry[] = [];
  let baselines: Record<WatchKey, WatchBaseline> = {};
  try {
    entries = parseWatchlist(window.localStorage.getItem(LIST_KEY));
    baselines = parseBaselines(window.localStorage.getItem(BASE_KEY));
  } catch {
    /* ignore */
  }
  watchStore.set({ ready: true, entries, baselines });
}

if (typeof window !== 'undefined') {
  // Another tab changed the list: follow it.
  window.addEventListener('storage', (event) => {
    if (event.key !== LIST_KEY && event.key !== BASE_KEY) return;
    watchStore.set({ ...watchStore.get(), ready: false });
    load();
  });
}

export const watchlist = {
  add(entry: WatchEntry, baseline: WatchBaseline | null) {
    load();
    const s = watchStore.get();
    const next = {
      ...s,
      entries: addEntry(s.entries, entry),
      baselines: baseline && !s.baselines[entry.key] ? { ...s.baselines, [entry.key]: baseline } : s.baselines
    };
    watchStore.set(next);
    persist(next);
  },
  remove(key: WatchKey) {
    load();
    const s = watchStore.get();
    const baselines = { ...s.baselines };
    delete baselines[key];
    const next = { ...s, entries: removeEntry(s.entries, key), baselines };
    watchStore.set(next);
    persist(next);
  },
  /** Resets every baseline to the readings on screen now. */
  markSeen(readings: WatchReading[]) {
    load();
    const s = watchStore.get();
    const now = new Date().toISOString();
    const baselines = { ...s.baselines };
    for (const r of readings) baselines[r.key] = baselineFrom(r, now);
    const next = { ...s, baselines };
    watchStore.set(next);
    persist(next);
  }
};

export function useWatchlist(): WatchState {
  return useSyncExternalStore(
    (cb) => {
      load();
      return watchStore.subscribe(cb);
    },
    () => watchStore.get(),
    () => SERVER_WATCH
  );
}

/* ---------------- current dossier (for the palette) ---------------- */

export interface DossierInfo {
  query: string;
  symbol: string;
  name: string;
  key: WatchKey | null;
}

const dossierStore = createStore<DossierInfo | null>(null);
export const setCurrentDossier = (info: DossierInfo | null) => dossierStore.set(info);
export function useCurrentDossier(): DossierInfo | null {
  return useSyncExternalStore(dossierStore.subscribe, dossierStore.get, () => null);
}

/* ---------------- command palette ---------------- */

const paletteStore = createStore(false);
export const palette = {
  open: () => paletteStore.set(true),
  close: () => paletteStore.set(false),
  toggle: () => paletteStore.set(!paletteStore.get())
};
export function usePaletteOpen(): boolean {
  return useSyncExternalStore(paletteStore.subscribe, paletteStore.get, () => false);
}

/* ---------------- navigation between views ---------------- */

/** Ask the workspace to open a dossier (or the front page when query is empty). */
export function investigate(query: string): void {
  window.dispatchEvent(new CustomEvent<string>('moving:investigate', { detail: query }));
}

/**
 * Go to a front-page section. On the home route the workspace switches back to
 * the front page first (a Next.js link would not tell it to); elsewhere the
 * caller navigates with the router.
 */
export function showFrontSection(id: string | null): boolean {
  if (window.location.pathname !== '/') return false;
  if (new URLSearchParams(window.location.search).get('q')) investigate('');
  window.setTimeout(() => {
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }, 60);
  return true;
}
