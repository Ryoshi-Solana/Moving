'use client';

import { useState } from 'react';

import { Segmented } from '@/components/Segmented';
import { changeColor } from '@/components/ui';
import { formatPercent } from '@/lib/format';
import type { DiscoveryBoard } from '@/types';

const SHORT: Record<string, string> = {
  'biggest-moves': 'Largest moves',
  'volume-surge': 'Volume surging',
  'unconfirmed-moves': 'No volume behind it',
  'heavy-turnover': 'Heavy turnover'
};

/**
 * The discovery screens as one desk. Each screen states its rule, and each
 * row says with a number why it qualified. An empty screen says so plainly.
 */
export function Screens({
  boards,
  status,
  onPick
}: {
  boards: DiscoveryBoard[] | null;
  status: 'loading' | 'ready' | 'error';
  onPick: (symbol: string) => void;
}) {
  const [key, setKey] = useState<string>('biggest-moves');

  if (status === 'error' || (status === 'ready' && !boards)) {
    return (
      <p className="text-16 text-ink-2">
        The market screens are unavailable right now. Search still works; a dossier does not depend on them.
      </p>
    );
  }

  const list = boards ?? [];
  const keys = (list.length > 0 ? list.map((b) => b.key) : Object.keys(SHORT)) as string[];
  const board = list.find((b) => b.key === key) ?? list[0] ?? null;

  return (
    <div>
      <div className="scroller -mx-5 px-5 sm:-mx-7 sm:px-7">
        <div className="inline-block">
          <Segmented
            label="Market screens"
            options={keys}
            value={board?.key ?? key}
            onChange={setKey}
            idPrefix="screens"
            disabled={status === 'loading'}
            renderLabel={(k) => SHORT[k] ?? list.find((b) => b.key === k)?.title ?? k}
          />
        </div>
      </div>

      <div id="screens-panel" role="tabpanel" aria-labelledby={board ? `screens-tab-${board.key}` : undefined} className="mt-5">
        {status === 'loading' || !board ? (
          <div className="space-y-3" aria-label="Loading screens">
            <div className="skeleton h-5 w-2/3" />
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : (
          <div key={board.key} className="fade">
            <p className="max-w-[72ch] text-14 text-ink-2">
              {board.criterion}
            </p>
            {board.entries.length === 0 ? (
              <p className="mt-6 text-16 text-ink-2">Nothing in the top 100 meets this rule right now.</p>
            ) : (
              <ol className="-mx-3 mt-3">
                {board.entries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => onPick(entry.symbol)}
                      className="row-action flex min-h-[60px] w-full items-center gap-4 rounded-[16px] px-3 py-2.5 text-left"
                      aria-label={`${entry.symbol}: ${entry.reason}. ${formatPercent(entry.priceChange24h)} in 24 hours. Open dossier.`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-16 font-semibold leading-5 text-ink">{entry.symbol}</span>
                        <span className="block text-14 text-ink-3">{entry.reason}</span>
                      </span>
                      <span className={`num text-18 font-semibold ${changeColor(entry.priceChange24h)}`}>
                        {formatPercent(entry.priceChange24h)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-4 text-13 text-ink-3">A screen describes what the data shows. It is not a recommendation.</p>
          </div>
        )}
      </div>
    </div>
  );
}
