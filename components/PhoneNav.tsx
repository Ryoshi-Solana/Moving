'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { BookmarkIcon, CompareIcon, HomeIcon, MarketIcon } from '@/components/icons';
import { showFrontSection, useWatchlist } from '@/components/stores';

/** The main destinations within thumb reach. Phones only: wider screens have them in the masthead. */
export function PhoneNav() {
  const path = usePathname();
  const { entries } = useWatchlist();
  const items = [
    { href: '/', label: 'Home', icon: <HomeIcon className="h-5 w-5" />, section: null },
    { href: '/market', label: 'Market', icon: <MarketIcon className="h-5 w-5" /> },
    { href: '/compare', label: 'Compare', icon: <CompareIcon className="h-5 w-5" /> },
    { href: '/#watchlist', label: 'Watchlist', icon: <BookmarkIcon className="h-5 w-5" filled={entries.length > 0} />, section: 'watchlist' }
  ];
  return (
    <nav aria-label="Phone" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden">
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const current = item.href === path;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                onClick={(event) => {
                  if (item.section !== undefined && showFrontSection(item.section)) event.preventDefault();
                }}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-12 ${current ? 'text-accent' : 'text-ink-2'}`}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
