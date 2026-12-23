'use client';

import { forwardRef, useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/Button';
import { CloseIcon, SearchIcon } from '@/components/icons';
import type { RecentQuery } from '@/lib/recent';
import type { AssetSuggestion } from '@/types';

const EXAMPLES = ['BTC', 'SOL', 'PEPE', 'BONK'];
const SUGGEST_DEBOUNCE_MS = 160;

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  loading: boolean;
  recent: RecentQuery[];
  onClearRecent: () => void;
  /** Single-line variant shown above an open dossier. */
  compact?: boolean;
  /** Input id; must be unique on the page. */
  inputId?: string;
  /** Accessible label for the field. */
  label?: string;
  placeholder?: string;
  /** Submit button text. */
  action?: string;
}

/**
 * The research command bar: free text, tickers and contract addresses, with
 * autocomplete from the cached asset directory. It is a WAI-ARIA combobox —
 * ↑/↓ move through suggestions, Enter investigates, Esc closes the list.
 * Picking a suggestion submits that suggestion's resolver-safe query, so the
 * same asset that was shown is the one that gets analysed.
 */
export const CommandSearch = forwardRef<HTMLInputElement, Props>(function CommandSearch(
  { value, onChange, onSubmit, loading, recent, onClearRecent, compact = false, inputId = 'coin-search', label = 'Ticker, coin name or contract address', placeholder, action = 'Tell me why' },
  inputRef
) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<AssetSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /** Text that was just submitted needs no suggestions. */
  const submitted = useRef('');

  useEffect(() => {
    const q = value.trim();
    // Addresses and very long input go straight to the resolver.
    if (q.length === 0 || q.length >= 30 || q === submitted.current) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json() as Promise<{ suggestions?: AssetSuggestion[] }>)
        .then((body) => {
          setSuggestions(Array.isArray(body.suggestions) ? body.suggestions : []);
          setActive(-1);
        })
        .catch(() => {
          /* Autocomplete is optional: search still works without it. */
        });
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      // A late answer for older text must not replace the current list.
      controller.abort();
    };
  }, [value]);

  function submit(query: string) {
    const q = query.trim();
    if (!q || loading) return;
    submitted.current = q;
    onChange(q);
    setOpen(false);
    setSuggestions([]);
    onSubmit(q);
  }

  const showList = open && suggestions.length > 0 && value.trim().length > 0;
  const showRecent = open && value.trim().length === 0 && recent.length > 0;

  return (
    <div className="relative">
      <form
        role="search"
        aria-label="Investigate a coin"
        onSubmit={(event) => {
          event.preventDefault();
          if (showList && active >= 0) submit(suggestions[active].query);
          else if (value.trim()) submit(value);
          else (inputRef as React.RefObject<HTMLInputElement>)?.current?.focus();
        }}
      >
        <div className={`search-field flex items-center gap-2 pl-4 ${compact ? 'p-1' : 'p-1.5 sm:pl-5'}`}>
          <SearchIcon className="h-5 w-5 shrink-0 text-ink-3" />
          <label htmlFor={inputId} className="sr-only">
            {label}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 120)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setOpen(false);
                return;
              }
              if (!showList) return;
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((i) => (i + 1) % suggestions.length);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
              }
            }}
            placeholder={placeholder ?? (compact ? 'Search another coin' : 'Search any coin')}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={64}
            className={`min-w-0 flex-1 bg-transparent text-16 text-ink outline-none placeholder:text-ink-3 ${compact ? 'h-10' : 'h-12 sm:text-18'}`}
          />
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange('');
                (inputRef as React.RefObject<HTMLInputElement>)?.current?.focus();
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-3 transition-[color,background-color,transform] duration-state hover:bg-fg/5 hover:text-ink active:scale-90"
              aria-label="Clear search"
            >
              <CloseIcon />
            </button>
          ) : null}
          <Button
            type="submit"
            size={compact ? 'sm' : 'lg'}
            className="shrink-0"
            disabled={loading}
            loading={loading}
          >
            {loading ? 'Reading' : action}
          </Button>
        </div>
      </form>

      <p className="sr-only" role="status" aria-live="polite">
        {showList ? `${suggestions.length} matching assets. Use the arrow keys to browse.` : ''}
      </p>

      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching assets"
          className="pop absolute inset-x-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-[24px] bg-overlay py-2 shadow-menu"
        >
          {suggestions.map((s, index) => (
            <li
              key={s.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                submit(s.query);
              }}
              onMouseEnter={() => setActive(index)}
              className={`flex min-h-[44px] cursor-pointer items-center gap-4 px-4 transition-colors duration-150 ${index === active ? 'bg-fg/10' : ''}`}
            >
              <span className={`w-20 shrink-0 truncate text-14 font-semibold ${index === active ? 'text-accent' : 'text-ink'}`}>{s.symbol}</span>
              <span className="min-w-0 flex-1 truncate text-14 text-ink-2">{s.name}</span>
              <span className="num shrink-0 text-12 text-ink-3">{s.rank ? `#${s.rank}` : 'Unranked'}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {compact ? null : (
        <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-2">
          {recent.length > 0 ? (
            <>
              <span className="over mr-1">Recent</span>
              {recent.map((r) => (
                <button key={r.query} type="button" className="chip" onClick={() => submit(r.query)}>
                  {r.label.length > 14 ? `${r.label.slice(0, 6)}…${r.label.slice(-4)}` : r.label}
                </button>
              ))}
              <button type="button" onClick={onClearRecent} className="ml-1 inline-flex min-h-[44px] items-center px-2 text-13 text-ink-3 hover:text-ink sm:min-h-[36px]">
                Clear
              </button>
            </>
          ) : (
            <>
              <span className="over mr-1">Try</span>
              {EXAMPLES.map((q) => (
                <button key={q} type="button" className="chip" onClick={() => submit(q)}>
                  {q}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
});
