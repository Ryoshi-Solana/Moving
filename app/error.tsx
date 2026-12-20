'use client';

import { useEffect } from 'react';

import { Button, ButtonLink } from '@/components/Button';
import { stagger } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Logged to this browser's console only; nothing is sent anywhere.
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="mx-auto flex min-h-[72vh] max-w-shell flex-col justify-center px-5 py-24 sm:px-8" role="alert">
      <p className="over enter text-caution">Something broke on our side</p>
      <h1 className="display enter mt-6 max-w-[16ch] text-60 text-ink sm:text-88" style={stagger(1)}>
        That page did not load.
      </h1>
      <p className="enter mt-6 max-w-[46ch] text-18 text-ink-2" style={stagger(2)}>
        Nothing you saved was lost: your watchlist lives in this browser. Try again, or go back to the front page.
      </p>
      <div className="enter mt-10 flex flex-wrap gap-3" style={stagger(3)}>
        <Button size="lg" onClick={reset}>
          Try again
        </Button>
        <ButtonLink href="/" variant="secondary" size="lg">
          Front page
        </ButtonLink>
      </div>
    </main>
  );
}
