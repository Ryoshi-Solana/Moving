'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { ArrowRightIcon, BookmarkIcon, CompareIcon, CopyLinkIcon, PrintIcon, SearchIcon, SectionIcon, MoonIcon, SunIcon } from '@/components/icons';
import { investigate, palette, showFrontSection, useCurrentDossier, usePaletteOpen, useWatchlist, watchlist, theme, toast } from '@/components/stores';
import { commandsFirst } from '@/lib/palette-order';
import type { AssetSuggestion } from '@/types';

interface Command {
  id: string;
  group: 'Coins' | 'This dossier' | 'Go to' | 'Appearance';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

const SECTIONS = [
  ['reading', 'Reading'],
  ['figures', 'Key figures'],
  ['price', 'Price'],
  ['trend', 'Trend'],
  ['odds', 'Odds for the next 7 days'],
  ['resilience', 'Resilience'],
  ['evidence', 'Evidence'],
  ['readings', 'Signal readings'],
  ['sources', 'Sources'],
  ['questions', 'Keep asking']
] as const;


/**
 * Keyboard command palette (Ctrl/Cmd + K). Searches coins through the same
 * cached /api/suggest directory as the main search, jumps between dossier
 * sections and runs the dossier actions. A modal dialog: focus stays inside
 * while it is open and returns to where it was when it closes.
 */
export function CommandPalette() {
  const open = usePaletteOpen();
  const dossier = useCurrentDossier();
  const { entries } = useWatchlist();
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<AssetSuggestion[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const listId = useId();
  const router = useRouter();

  const openQuery = useCallback(
    (query: string) => {
      if (window.location.pathname === '/') investigate(query);
      else router.push(query ? `/?q=${encodeURIComponent(query)}` : '/');
    },
    [router]
  );
  const goToAnchor = useCallback(
    (id: string) => {
      if (!showFrontSection(id)) router.push(`/#${id}`);
    },
    [router]
  );

  // Global shortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        palette.toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) {
      returnTo.current = document.activeElement as HTMLElement | null;
      setText('');
      setSuggestions([]);
      setActive(0);
      window.requestAnimationFrame(() => inputRef.current?.focus());
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = '';
      returnTo.current?.focus?.();
    }
  }, [open]);

  // Coin suggestions, debounced; same endpoint and cache as the main search.
  useEffect(() => {
    const q = text.trim();
    if (!open || q.length === 0 || q.length >= 30) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json() as Promise<{ suggestions?: AssetSuggestion[] }>)
        .then((body) => setSuggestions(Array.isArray(body.suggestions) ? body.suggestions.slice(0, 5) : []))
        .catch(() => undefined);
    }, 160);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, open]);

  const close = useCallback(() => palette.close(), []);

  const commands = useMemo<Command[]>(() => {
    const q = text.trim();
    const list: Command[] = suggestions.map((s) => ({
      id: `coin-${s.id}`,
      group: 'Coins',
      label: `${s.symbol} · ${s.name}`,
      hint: s.rank ? `#${s.rank}` : undefined,
      icon: <SearchIcon className="h-4 w-4" />,
      run: () => openQuery(s.query)
    }));

    const actions: Command[] = [];
    if (dossier) {
      const watched = dossier.key !== null && entries.some((e) => e.key === dossier.key);
      for (const [id, label] of SECTIONS) {
        actions.push({
          id: `section-${id}`,
          group: 'This dossier',
          label: `${label}`,
          hint: dossier.symbol,
          icon: <SectionIcon className="h-4 w-4" />,
          run: () => {
            const target = document.getElementById(id);
            if (target instanceof HTMLDetailsElement) target.open = true;
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      }
      if (dossier.key && watched) {
        const key = dossier.key;
        actions.push({ id: 'unwatch', group: 'This dossier', label: `Stop watching ${dossier.symbol}`, icon: <BookmarkIcon className="h-4 w-4" filled />, run: () => watchlist.remove(key) });
      }
      actions.push(
        {
          id: 'compare',
          group: 'This dossier',
          label: `Compare ${dossier.symbol} with another coin`,
          icon: <CompareIcon className="h-4 w-4" />,
          run: () => router.push(`/compare?a=${encodeURIComponent(dossier.query)}`)
        },
        {
          id: 'copy',
          group: 'This dossier',
          label: 'Copy share link (with preview card)',
          icon: <CopyLinkIcon className="h-4 w-4" />,
          run: () => {
            const url = `${window.location.origin}/s/${encodeURIComponent(dossier.query)}`;
            const copied = navigator.clipboard?.writeText(url) ?? Promise.reject(new Error('no clipboard'));
            copied.then(() => toast('Link copied.')).catch(() => window.prompt('Copy this link', url));
          }
        },
        { id: 'print', group: 'This dossier', label: 'Print or save as PDF', icon: <PrintIcon className="h-4 w-4" />, run: () => window.setTimeout(() => window.print(), 50) }
      );
    }
    actions.push(
      { id: 'front', group: 'Go to', label: 'Front page', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => openQuery('') },
      { id: 'watchlist', group: 'Go to', label: 'Watchlist', hint: entries.length ? String(entries.length) : undefined, icon: <BookmarkIcon className="h-4 w-4" />, run: () => goToAnchor('watchlist') },
      { id: 'mood', group: 'Go to', label: 'Fear & Greed, alt season, funding', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => goToAnchor('mood') },
      { id: 'screens', group: 'Go to', label: 'Market screens', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => goToAnchor('screens') },
      { id: 'method', group: 'Go to', label: 'How a reading is built', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => goToAnchor('method') },
      { id: 'market', group: 'Go to', label: 'Market: trend and resilience', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => router.push('/market') },
      { id: 'compare-page', group: 'Go to', label: 'Compare coins', icon: <CompareIcon className="h-4 w-4" />, run: () => router.push('/compare') },
      { id: 'methodology', group: 'Go to', label: 'Methodology and track record', icon: <ArrowRightIcon className="h-4 w-4" />, run: () => router.push('/methodology') },
      { id: 'theme-light', group: 'Appearance', label: 'Light theme', icon: <SunIcon className="h-4 w-4" />, run: () => theme.set('light') },
      { id: 'theme-dark', group: 'Appearance', label: 'Dark theme', icon: <MoonIcon className="h-4 w-4" />, run: () => theme.set('dark') },
      { id: 'theme-system', group: 'Appearance', label: 'Match system theme', icon: <SunIcon className="h-4 w-4" />, run: () => theme.set('system') }
    );

    const needle = q.toLowerCase();
    const filtered = needle ? actions.filter((a) => a.label.toLowerCase().includes(needle)) : actions;
    // Anything typed can be investigated directly (addresses are not in the
    // directory). It sits below the commands when the text matches one.
    const raw: Command[] =
      q.length > 0 && !suggestions.some((s) => s.symbol.toLowerCase() === needle)
        ? [{ id: 'raw', group: 'Coins', label: `Investigate “${q.slice(0, 48)}”`, icon: <SearchIcon className="h-4 w-4" />, run: () => openQuery(q) }]
        : [];
    if (commandsFirst(q, filtered.map((a) => a.label), suggestions.flatMap((s) => [s.symbol, s.name]))) return [...filtered, ...list, ...raw];
    return [...list, ...raw, ...filtered];
  }, [suggestions, text, dossier, entries, openQuery, goToAnchor, router]);

  useEffect(() => setActive(0), [commands.length]);

  // Arrow keys can move past the visible part of the list.
  const activeId = open && commands[active] ? `${listId}-${commands[active].id}` : null;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  if (!open) return null;

  const runAt = (i: number) => {
    const cmd = commands[i];
    if (!cmd) return;
    close();
    // Let focus return before acting, so scrolling and navigation land cleanly.
    window.setTimeout(cmd.run, 0);
  };

  let lastGroup = '';

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh] no-print">
      <div className="fade absolute inset-0 bg-scrim/70" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="pop relative w-full max-w-[600px] overflow-hidden rounded-[24px] bg-raised shadow-modal"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            close();
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive((i) => (commands.length ? (i + 1) % commands.length : 0));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            runAt(active);
          } else if (event.key === 'Tab') {
            // The input is the only focus stop; the list is navigated with arrows.
            event.preventDefault();
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <SearchIcon className="h-5 w-5 shrink-0 text-ink-3" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId ?? undefined}
            aria-label="Search coins or commands"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search coins or commands"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            className="h-14 min-w-0 flex-1 bg-transparent text-16 text-ink outline-none placeholder:text-ink-3"
          />
          <kbd className="num rounded-full bg-overlay px-2 py-0.5 text-12 text-ink-3">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[56vh] overflow-y-auto py-2">
          {commands.length === 0 ? <li className="px-4 py-6 text-14 text-ink-3">No matching commands.</li> : null}
          {commands.map((cmd, i) => {
            const header = cmd.group !== lastGroup ? cmd.group : null;
            lastGroup = cmd.group;
            return (
              <li key={cmd.id} role="presentation">
                {header ? (
                  <p className="over px-4 pb-1 pt-3" aria-hidden="true">
                    {header}
                  </p>
                ) : null}
                <div
                  id={`${listId}-${cmd.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => runAt(i)}
                  className={`mx-2 flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[14px] px-3 text-14 ${i === active ? 'bg-overlay text-ink' : 'text-ink-2'}`}
                >
                  <span className={i === active ? 'text-accent' : 'text-ink-3'}>{cmd.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                  {cmd.hint ? <span className="num shrink-0 text-12 text-ink-3">{cmd.hint}</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="flex gap-4 border-t border-line px-4 py-3 text-12 text-ink-3">
          <span>
            <kbd className="num">↑ ↓</kbd> move
          </span>
          <span>
            <kbd className="num">Enter</kbd> open
          </span>
        </p>
      </div>
    </div>
  );
}
