'use client';

import { useEffect } from 'react';

import { Button, ButtonLink } from '@/components/Button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Logged for the browser console only; nothing is sent anywhere.
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-shell flex-col items-start justify-center px-5 py-20 sm:px-8" role="alert">
      <p className="rise text-[13px] text-amber">Something broke on our side</p>
      <h1 className="rise wide mt-3 max-w-[20ch] text-[36px] font-bold leading-[1] tracking-tightest text-ink sm:text-[54px]" style={{ '--i': 1 } as React.CSSProperties}>
        That page did not load.
      </h1>
      <p className="rise mt-5 max-w-[46ch] text-[16px] leading-relaxed text-muted" style={{ '--i': 2 } as React.CSSProperties}>
        Nothing you entered was lost. Try again, or go back to the search.
      </p>
      <div className="rise mt-8 flex flex-wrap gap-3" style={{ '--i': 3 } as React.CSSProperties}>
        <Button size="lg" onClick={reset}>
          Try again
        </Button>
        <ButtonLink href="/" variant="secondary" size="lg">
          Back to search
        </ButtonLink>
      </div>
    </main>
  );
}
