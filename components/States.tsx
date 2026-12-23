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
    <div role="status" aria-live="polite" className="fade">
      <div className="pb-6 pt-6 sm:pt-8">
        <p className="over">
          Opening dossier · <span className="num text-ink-2">{query}</span>
        </p>
        <div className="mt-4 flex items-center gap-4">
          <div className="skeleton h-14 w-14 rounded-full sm:h-16 sm:w-16" />
          <div className="skeleton h-12 w-56 sm:h-14 sm:w-80" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 pt-[60px] sm:gap-4 lg:grid-cols-12">
        <div className="tile space-y-4 lg:col-span-8">
          <div className="skeleton h-20 w-56" />
          <div className="skeleton h-10 w-full max-w-[520px]" />
          <div className="skeleton h-5 w-4/5 max-w-[520px]" />
          <div className="skeleton h-[320px] w-full" />
        </div>
        <ol className="tile space-y-4 lg:col-span-4" aria-label="What happens now">
          {STEPS.map((label) => (
            <li key={label} className="text-18 font-medium text-ink-2">
              {label}
            </li>
          ))}
        </ol>
      </div>
      <span className="sr-only">Reading the market data for {query}.</span>
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: ApiErrorBody['error']; onRetry?: () => void }) {
  const retryable = error.code === 'UPSTREAM_ERROR' || error.code === 'RATE_LIMITED';
  const label = error.code === 'NOT_FOUND' ? 'No match' : retryable ? 'Temporarily unavailable' : 'Could not open a dossier';

  return (
    <div className="tile fade mt-6" role="alert">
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
