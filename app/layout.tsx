import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google';

import './globals.css';
import { AlertsRunner } from '@/components/AlertsRunner';
import { CommandPalette } from '@/components/CommandPalette';
import { PhoneNav } from '@/components/PhoneNav';
import { SiteAnalytics } from '@/components/SiteAnalytics';
import { APP } from '@/lib/config';
import { SITE_URL, pageMeta } from '@/lib/site';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

// Display serif for headlines and readings only; Geist for text and UI;
// Geist Mono for every measurement. See docs/design-direction.md.
const display = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-display', display: 'swap' });
const sans = Geist({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: APP.name,
  robots: { index: true, follow: true },
  ...pageMeta({ title: 'Why is this coin moving?', description: APP.tagline, path: '/' })
};

export const viewport: Viewport = {
  themeColor: '#0a0a12',
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* A dossier link (/?q=…) must not flash the front page before hydration. */}
        <script dangerouslySetInnerHTML={{ __html: "if(/[?&]q=[^&]/.test(location.search))document.documentElement.dataset.view='dossier'" }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[6px] focus:bg-accent focus:px-4 focus:py-3 focus:text-14 focus:text-accent-ink"
        >
          Skip to content
        </a>
        {children}
        <PhoneNav />
        <CommandPalette />
        <AlertsRunner />
        {process.env.VERCEL ? <SiteAnalytics /> : null}
      </body>
    </html>
  );
}
