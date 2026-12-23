'use client';

/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';

/** The asset's logo, or its ticker when there is none. Decorative: the name is always beside it. */
export function CoinLogo({ url, symbol, size, className = '' }: { url: string | null | undefined; symbol: string; size: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-fg/10 ${className}`}
      style={{ width: size, height: size }}
    >
      {url && !failed ? (
        <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span className="font-semibold text-ink" style={{ fontSize: Math.max(9, Math.round(size * (size < 32 ? 0.42 : 0.28))) }}>
          {symbol.slice(0, size < 32 ? 1 : 3)}
        </span>
      )}
    </span>
  );
}
