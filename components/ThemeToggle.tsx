'use client';

import { MoonIcon, SunIcon } from '@/components/icons';
import { theme } from '@/components/stores';
import { otherTheme } from '@/lib/theme';

/**
 * Light / dark switch. Both icons are in the markup and CSS shows the right
 * one from the theme the page was painted with, so server and client markup
 * match and there is no icon flash.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => theme.set(otherTheme(theme.current()))}
      aria-label="Switch between light and dark theme"
      title="Switch between light and dark theme"
      className={`no-print inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-ink-2 transition-colors duration-state hover:bg-fg/5 hover:text-ink sm:h-9 sm:w-9 ${className}`}
    >
      <SunIcon className="h-[18px] w-[18px] [html[data-theme=light]_&]:hidden" />
      <MoonIcon className="hidden h-[18px] w-[18px] [html[data-theme=light]_&]:block" />
    </button>
  );
}
