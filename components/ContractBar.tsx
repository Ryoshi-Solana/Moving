'use client';

import { useEffect, useState } from 'react';

import { CheckIcon, CopyLinkIcon } from '@/components/icons';
import { MOVING_CA } from '@/lib/config';

/** The official contract address, in full so it can be checked before buying. */
export function ContractBar() {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    // Without clipboard access the address can still be selected by hand.
    navigator.clipboard?.writeText(MOVING_CA).then(
      () => setCopied(true),
      () => setCopied(false)
    );
  };

  return (
    <div className="no-print mx-auto max-w-shell px-4 min-[360px]:px-5 sm:px-8">
      <div className="flex items-center gap-3 rounded-full bg-surface py-1 pl-4 pr-1 sm:w-fit">
        <span className="shrink-0 text-13 font-semibold text-ink">$MOVING CA</span>
        <code className="num min-w-0 flex-1 select-all break-all font-sans text-12 text-ink-2 sm:text-13">{MOVING_CA}</code>
        <button
          type="button"
          onClick={copy}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-ink transition-colors duration-state hover:bg-fg/10"
          aria-label="Copy the $MOVING contract address"
        >
          {copied ? <CheckIcon /> : <CopyLinkIcon />}
        </button>
        <span role="status" className="sr-only">
          {copied ? 'Contract address copied' : ''}
        </span>
      </div>
    </div>
  );
}
