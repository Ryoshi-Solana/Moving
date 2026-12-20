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
      <p className="border-y border-line py-8 text-16 text-ink-2">
        The market screens are unavailable right now. Search still works; a dossier does not depend on them.
      </p>
    );
  }

  const list = boards ?? [];
  const keys = (list.length > 0 ? list.map((b) => b.key) : Object.keys(SHORT)) as string[];
  const board = list.find((b) => b.key === key) ?? list[0] ?? null;

  return (
    <div>
      <div className="scroller -mx-5 px-5 sm:mx-0 sm:px-0">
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

      <div id="screens-panel" role="tabpanel" aria-labelledby={board ? `screens-tab-${board.key}` : undefined} className="mt-6">
        {status === 'loading' || !board ? (
          <div className="space-y-3" aria-label="Loading screens">
            <div className="skeleton h-5 w-2/3" />
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-12" />
            ))}
          </div>
        ) : (
          <div key={board.key} className="fade">
            <p className="max-w-[72ch] text-14 text-ink-2">
              <span className="over mr-3">Rule</span>
              {board.criterion}
            </p>
            {board.entries.length === 0 ? (
              <p className="mt-6 border-y border-line py-8 text-14 text-ink-2">Nothing in the top 100 meets this rule right now.</p>
            ) : (
              <ol className="mt-6 border-t border-line">
                {board.entries.map((entry, i) => (
                  <li key={entry.id} className="border-b border-line">
                    <button
                      type="button"
                      onClick={() => onPick(entry.symbol)}
                      className="row-action group grid min-h-[56px] w-full grid-cols-[28px_minmax(72px,auto)_1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-left sm:grid-cols-[40px_120px_1fr_auto] sm:px-2"
                      aria-label={`${entry.symbol}: ${entry.reason}. ${formatPercent(entry.priceChange24h)} in 24 hours. Open dossier.`}
                    >
                      <span className="num text-13 text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                      <span className="num truncate text-16 text-ink transition-colors duration-state group-hover:text-accent">{entry.symbol}</span>
                      <span className="col-span-3 col-start-2 row-start-2 text-13 text-ink-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:text-14">
                        {entry.reason}
                      </span>
                      <span className={`num col-start-4 row-start-1 text-right text-16 ${changeColor(entry.priceChange24h)}`}>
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
