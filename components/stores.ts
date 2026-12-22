'use client';

import { useSyncExternalStore } from 'react';

import { parseTheme, resolveTheme, THEME_COLOR, THEME_KEY, type Theme, type ThemeChoice } from '@/lib/theme';
import { addAlert, makeAlert, markTriggered, parseAlerts, removeAlert } from '@/lib/alerts';
import { addEntry, baselineFrom, parseBaselines, parseWatchlist, removeEntry } from '@/lib/watchlist';
import type { PriceAlert, WatchBaseline, WatchEntry, WatchKey, WatchReading } from '@/types';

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

/* ---------------- price alerts ---------------- */

const ALERT_KEY = 'moving:alerts';
const alertStore = createStore<{ ready: boolean; list: PriceAlert[] }>({ ready: false, list: [] });
const SERVER_ALERTS = { ready: false, list: [] as PriceAlert[] };

function loadAlerts() {
  if (alertStore.get().ready || typeof window === 'undefined') return;
  let list: PriceAlert[] = [];
  try {
    list = parseAlerts(window.localStorage.getItem(ALERT_KEY));
  } catch {
    /* ignore */
  }
  alertStore.set({ ready: true, list });
}

function saveAlerts(list: PriceAlert[]) {
  alertStore.set({ ready: true, list });
  try {
    window.localStorage.setItem(ALERT_KEY, JSON.stringify(list));
  } catch {
    /* Storage unavailable: alerts still work for this visit. */
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== ALERT_KEY) return;
    alertStore.set({ ready: false, list: alertStore.get().list });
    loadAlerts();
  });
}

/** What the reader is told about when alerts run. Keep in step with AlertsRunner. */
export const ALERT_NOTE =
  'Checked every minute while MOVING is in view, and every 15 minutes while it is open in a background tab. Close every tab and nothing is checked.';

export const alerts = {
  /** Returns false when the level is not a valid alert for this price. */
  add(asset: { key: WatchKey; symbol: string; name: string }, level: number, price: number, label: string): boolean {
    loadAlerts();
    const alert = makeAlert(asset, level, price, label, new Date().toISOString());
    if (!alert) return false;
    saveAlerts(addAlert(alertStore.get().list, alert));
    return true;
  },
  remove(id: string) {
    loadAlerts();
    saveAlerts(removeAlert(alertStore.get().list, id));
  },
  clearTriggered() {
    loadAlerts();
    saveAlerts(alertStore.get().list.filter((a) => a.triggeredAt === null));
  },
  markDue(due: PriceAlert[], prices: Record<string, number | null | undefined>) {
    loadAlerts();
    saveAlerts(markTriggered(alertStore.get().list, due, prices, new Date().toISOString()));
  },
  list: () => {
    loadAlerts();
    return alertStore.get().list;
  }
};

export function useAlerts(): PriceAlert[] {
  return useSyncExternalStore(
    (cb) => {
      loadAlerts();
      return alertStore.subscribe(cb);
    },
    () => alertStore.get().list,
    () => SERVER_ALERTS.list
  );
}

/** Asks for notification permission. Must be called from a click. */
export async function requestNotifications(): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  try {
    await Notification.requestPermission();
  } catch {
    /* Some browsers throw instead of resolving; in-page toasts still work. */
  }
}

/* ---------------- toasts ---------------- */

export interface Toast {
  id: number;
  text: string;
}
let toastId = 0;
const toastStore = createStore<Toast[]>([]);
export function toast(text: string): void {
  const id = ++toastId;
  toastStore.set([...toastStore.get(), { id, text }].slice(-3));
  if (typeof window !== 'undefined') window.setTimeout(() => dismissToast(id), 12_000);
}
export function dismissToast(id: number): void {
  toastStore.set(toastStore.get().filter((t) => t.id !== id));
}
const NO_TOASTS: Toast[] = [];
export function useToasts(): Toast[] {
  return useSyncExternalStore(toastStore.subscribe, toastStore.get, () => NO_TOASTS);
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

/* ---------------- colour theme ---------------- */

function systemPrefersLight(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;
}

function readChoice(): ThemeChoice {
  try {
    return parseTheme(window.localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

function applyTheme(choice: ThemeChoice): Theme {
  const theme = resolveTheme(choice, systemPrefersLight());
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLOR[theme]));
  return theme;
}

/** What was asked for. Kept here so it holds even where storage is blocked. */
let themeChoice: ThemeChoice = 'system';

if (typeof window !== 'undefined') {
  themeChoice = readChoice();
  // Following the system: re-apply when the OS switches.
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (themeChoice === 'system') applyTheme('system');
  });
  // Another tab changed it.
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY) return;
    themeChoice = readChoice();
    applyTheme(themeChoice);
  });
}

export const theme = {
  /** The theme currently showing (what the page was painted with). */
  current(): Theme {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  },
  set(choice: ThemeChoice) {
    try {
      if (choice === 'system') window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, choice);
    } catch {
      /* Storage unavailable: the choice holds for this visit. */
    }
    themeChoice = choice;
    applyTheme(choice);
  }
};
