'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function OpenDossier({ query }: { query: string }) {
  const router = useRouter();
  const base = query ? `/?q=${encodeURIComponent(query)}` : '/';

  useEffect(() => {
    const range = new URLSearchParams(window.location.search).get('range');
    router.replace(query && range ? `${base}&range=${encodeURIComponent(range)}` : base);
  }, [router, base, query]);

  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-shell items-center px-5 sm:px-8">
      <p className="text-16 text-ink-2">
        Opening the dossier… <a className="link" href={base}>Continue</a>
      </p>
    </main>
  );
}
