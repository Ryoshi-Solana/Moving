'use client';

import { Button } from '@/components/Button';
import { AlertIcon } from '@/components/icons';
import type { ApiErrorBody } from '@/types';

const STEPS = ['Resolve the asset', 'Read the latest quote', 'Compare price, volume and turnover', 'Write the reading'];

/**
 * Loading state, shaped like the dossier it will become so nothing jumps
 * when the answer arrives. It lists what the server does without pretending
 * to know which step it is on: there is no progress to report until the
 * single response comes back.
 */
export function AnalyzingState({ query }: { query: string }) {
  return (
    <div role="status" aria-live="polite" className="fade pb-16">
      <div className="border-b border-line pb-6 pt-8 sm:pt-12">
        <p className="over">
          Opening dossier · <span className="num text-ink-2">{query}</span>
        </p>
        <div className="mt-4 flex items-center gap-4">
          <div className="skeleton h-14 w-14 rounded-full sm:h-16 sm:w-16" />
          <div className="skeleton h-12 w-56 sm:h-14 sm:w-80" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-10 pt-10 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-4 lg:col-span-8">
          <div className="skeleton h-4 w-40" />
          <div className="skeleton h-14 w-full max-w-[560px]" />
          <div className="skeleton h-5 w-full max-w-[620px]" />
          <div className="skeleton h-5 w-4/5 max-w-[520px]" />
        </div>
        <ol className="space-y-3 border-y border-line py-5 lg:col-span-4" aria-label="What happens now">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-3 text-14 text-ink-2">
              <span className="num text-13 text-ink-3">{String(i + 1).padStart(2, '0')}</span>
              {label}
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-16 grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-3 lg:grid-cols-5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-3 bg-canvas py-5 pr-4">
            <div className="skeleton h-3 w-16" />
            <div className="skeleton h-6 w-24" />
          </div>
        ))}
      </div>
      <span className="sr-only">Reading the market data for {query}.</span>
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: ApiErrorBody['error']; onRetry?: () => void }) {
  const retryable = error.code === 'UPSTREAM_ERROR' || error.code === 'RATE_LIMITED';
  const label = error.code === 'NOT_FOUND' ? 'No match' : retryable ? 'Temporarily unavailable' : 'Could not open a dossier';

  return (
    <div className="fade border-b border-line py-12 sm:py-16" role="alert">
      <p className="over flex items-center gap-2 text-caution">
        <AlertIcon className="h-4 w-4" />
        {label}
      </p>
      <p className="display mt-4 max-w-[24ch] text-32 text-ink sm:text-44">{error.message}</p>
      {error.hint ? <p className="mt-4 max-w-prose text-16 text-ink-2">{error.hint}</p> : null}
      {onRetry && retryable ? (
        <Button variant="secondary" size="md" onClick={onRetry} className="mt-6">
          Try again
        </Button>
      ) : null}
    </div>
  );
}
