import type { AssetSnapshot } from '@/types';

/**
 * Where to read what was published around a move. Links only: publishers'
 * feeds grant no reuse, and the open news index was too unreliable to show.
 */
export function NewsLinks({ asset }: { asset: AssetSnapshot }) {
  const links = [
    { label: `Google News: ${asset.name}`, href: `https://news.google.com/search?q=${encodeURIComponent(`"${asset.name}" crypto when:3d`)}&hl=en-US&gl=US&ceid=US:en` },
    { label: `Posts on X: $${asset.symbol}`, href: `https://x.com/search?q=${encodeURIComponent(`$${asset.symbol}`)}&f=top` }
  ];
  return (
    <div className="no-print mt-10 border-t border-line pt-8">
      <p className="over">What was said</p>
      <p className="mt-2 max-w-prose text-14 text-ink-2">
        MOVING reads market data, not the news. To look for a cause, search what was published about {asset.name}. Something published near a move is not proof that it caused it.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href} target="_blank" rel="noreferrer noopener" className="link inline-flex min-h-[32px] items-center text-14">
              {l.label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
