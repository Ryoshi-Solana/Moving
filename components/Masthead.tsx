'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { buttonClass } from '@/components/Button';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { BookmarkIcon, SearchIcon, XIcon } from '@/components/icons';
import { palette, showFrontSection, useWatchlist } from '@/components/stores';
import { APP, PUMPFUN_URL, SOCIAL_LINKS } from '@/lib/config';

/**
 * Slim masthead: brand, the search/command trigger, watchlist and the token
 * link. No auto-scrolling tape — the market pulse lives on the front page.
 */
export function Masthead() {
  const [mod, setMod] = useState('Ctrl');
  const { entries } = useWatchlist();

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setMod('⌘');
  }, []);

  return (
    <header className="masthead no-print sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-shell items-center gap-2 px-4 min-[360px]:gap-3 min-[360px]:px-5 sm:gap-6 sm:px-8">
        <Link
          href="/"
          onClick={(event) => {
            if (showFrontSection(null)) event.preventDefault();
          }}
          className="flex shrink-0 items-center rounded-[4px]"
          aria-label={`${APP.short} front page`}
        >
          <Logo id="logo-masthead" className="h-6 w-auto min-[360px]:h-7 sm:h-8" />
        </Link>

        <button
          type="button"
          onClick={palette.open}
          className="group ml-auto flex h-11 min-w-0 items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 text-14 text-ink-3 transition-colors duration-state hover:border-fg/20 hover:text-ink-2 md:ml-0 md:h-10 md:max-w-[420px] md:flex-1"
          aria-label="Search coins or jump to a section"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <SearchIcon className="h-[18px] w-[18px] shrink-0" />
          <span className="hidden truncate md:inline">Search coins, jump to a section</span>
          <kbd className="num ml-auto hidden rounded-[4px] border border-line-strong px-1.5 text-12 text-ink-3 whitespace-nowrap lg:inline">{mod} K</kbd>
        </button>

        <nav aria-label="Main" className="flex shrink-0 items-center gap-1 sm:gap-2 md:ml-auto">
          <Link href="/market" className={buttonClass('ghost', 'sm', 'hidden !px-3 sm:inline-flex')}>
            Market
          </Link>
          <Link href="/compare" className={buttonClass('ghost', 'sm', 'hidden !px-3 sm:inline-flex')}>
            Compare
          </Link>
          <Link
            href="/#watchlist"
            onClick={(event) => {
              if (showFrontSection('watchlist')) event.preventDefault();
            }}
            className={buttonClass('ghost', 'sm', 'hidden !px-3 sm:inline-flex')}
            aria-label={entries.length ? `Watchlist, ${entries.length} saved` : 'Watchlist'}
          >
            <BookmarkIcon className="h-4 w-4" filled={entries.length > 0} />
            <span className="hidden lg:inline">Watchlist</span>
            {entries.length ? <span className="num text-12 text-ink-3">{entries.length}</span> : null}
          </Link>
          <ThemeToggle />
          {SOCIAL_LINKS.x ? (
            <a
              href={SOCIAL_LINKS.x}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="MOVING on X (opens in a new tab)"
              className={buttonClass('ghost', 'sm', 'hidden w-9 !px-0 lg:inline-flex')}
            >
              <XIcon className="h-4 w-4" />
            </a>
          ) : null}
          {PUMPFUN_URL ? (
            <a
              href={PUMPFUN_URL}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="Buy MOVING on Pump.fun (opens in a new tab)"
              className={buttonClass('outline', 'sm')}
            >
              <Image src="/moving-mark.svg" alt="" aria-hidden="true" width={16} height={16} className="h-4 w-4" />
              {/* The mark alone below 360px, where the word would push the bar past the screen. */}
              <span className="max-[359px]:sr-only">
                Buy<span className="hidden md:inline"> $MOVING</span>
              </span>
            </a>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
