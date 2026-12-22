import Link from 'next/link';

import { Logo } from '@/components/Logo';
import { XIcon } from '@/components/icons';
import { APP, PUMPFUN_URL, SOCIAL_LINKS } from '@/lib/config';

const EVIDENCE_CLASSES = [
  {
    n: '01',
    title: 'Observed',
    body: 'Prices, volumes, market cap, liquidity and timestamps exactly as the provider reports them. A value that was not reported is labelled, never filled in.'
  },
  {
    n: '02',
    title: 'Interpreted',
    body: 'A fixed, published rule set compares those figures: is volume backing the move, is turnover unusual, do the timeframes agree. The same input always gives the same reading.'
  },
  {
    n: '03',
    title: 'Outside the data',
    body: 'News, listings, social attention and wallet flows do not appear in market data. MOVING lists them as open possibilities instead of guessing which one it was.'
  }
];

export function Method() {
  return (
    <section id="method" className="no-print border-t border-line" aria-labelledby="method-title">
      <div className="mx-auto grid max-w-shell gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="over">Method</p>
          <h2 id="method-title" className="display mt-4 text-44 text-ink sm:text-60">
            How a reading is built
          </h2>
          <p className="mt-6 max-w-[40ch] text-16 text-ink-2">
            Every dossier separates three kinds of statement, so you can tell which parts are measurements and which are
            inference.
          </p>
        </div>
        <ol className="grid grid-cols-1 gap-px border-y border-line bg-line sm:grid-cols-3 lg:col-span-8 lg:self-end">
          {EVIDENCE_CLASSES.map((item) => (
            <li key={item.title} className="bg-canvas py-8 sm:px-6 sm:first:pl-0">
              <span className="num text-13 text-ink-3">{item.n}</span>
              <h3 className="mt-4 text-18 font-medium text-ink">{item.title}</h3>
              <p className="mt-3 text-14 text-ink-2">{item.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-shell gap-8 px-5 py-12 sm:px-8 md:grid-cols-12">
        <div className="md:col-span-7">
          <Logo id="logo-footer" className="h-6 w-auto" />
          <p className="mt-4 max-w-[60ch] text-13 text-ink-3">
            Quotes from CoinMarketCap and DexScreener. Price history from Coinbase Exchange and GeckoTerminal, shown only
            when the venue&apos;s latest price matches the quote. {APP.disclaimer}
          </p>
          <nav aria-label="Footer" className="no-print mt-4 flex flex-wrap gap-x-5 text-14">
            {[
              ['/market', 'Market bias'],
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
                className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] text-ink-2 transition-colors duration-state hover:bg-fg/5 hover:text-ink"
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
