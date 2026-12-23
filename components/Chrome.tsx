import Link from 'next/link';

import { Logo } from '@/components/Logo';
import { XIcon } from '@/components/icons';
import { APP, PUMPFUN_URL, SOCIAL_LINKS } from '@/lib/config';

const EVIDENCE_CLASSES = [
  {
    title: 'Observed',
    body: 'Prices, volumes, market cap, liquidity and timestamps exactly as the provider reports them. A value that was not reported is labelled, never filled in.'
  },
  {
    title: 'Interpreted',
    body: 'A fixed, published rule set compares those figures: is volume backing the move, is turnover unusual, do the timeframes agree. The same input always gives the same reading.'
  },
  {
    title: 'Outside the data',
    body: 'News, listings, social attention and wallet flows do not appear in market data. MOVING lists them as open possibilities instead of guessing which one it was.'
  }
];

export function Method() {
  return (
    <section id="method" className="no-print mx-auto max-w-shell px-4 pt-3 sm:px-8 sm:pt-4" aria-labelledby="method-title">
      <div className="tile">
        <h2 id="method-title" className="text-24 font-bold tracking-[-0.03em] text-ink">
          How an answer is built
        </h2>
        <ol className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3">
          {EVIDENCE_CLASSES.map((item) => (
            <li key={item.title}>
              <h3 className="text-18 font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-16 text-ink-2">{item.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer>
      <div className="mx-auto grid max-w-shell gap-8 px-5 py-12 sm:px-8 md:grid-cols-12">
        <div className="md:col-span-7">
          <Logo id="logo-footer" className="h-6 w-auto" />
          <p className="mt-4 max-w-[60ch] text-13 text-ink-3">
            Quotes from CoinMarketCap and DexScreener. Price history from Coinbase Exchange and GeckoTerminal, shown only
            when the venue&apos;s latest price matches the quote. {APP.disclaimer}
          </p>
          <nav aria-label="Footer" className="no-print mt-4 flex flex-wrap gap-x-5 text-14">
            {[
              ['/market', 'Market'],
              ['/compare', 'Compare'],
              ['/methodology', 'Methodology']
            ].map(([href, label]) => (
              <Link key={href} href={href} className="link inline-flex min-h-[44px] items-center">
                {label}
              </Link>
            ))}
          </nav>
        </div>
        {SOCIAL_LINKS.x || PUMPFUN_URL ? (
          <div className="no-print flex items-start gap-2 md:col-span-5 md:justify-end">
            {SOCIAL_LINKS.x ? (
              <a
                href={SOCIAL_LINKS.x}
                target="_blank"
                rel="noreferrer noopener"
                aria-label="MOVING on X (opens in a new tab)"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state hover:bg-fg/5 hover:text-ink"
              >
                <XIcon className="h-4 w-4" />
              </a>
            ) : null}
            {PUMPFUN_URL ? (
              <a href={PUMPFUN_URL} target="_blank" rel="noreferrer noopener" className="link inline-flex h-11 items-center px-2 text-14">
                Buy $MOVING
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </footer>
  );
}
