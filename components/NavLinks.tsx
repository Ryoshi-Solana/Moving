'use client';

import { useEffect, useState } from 'react';

const LINKS = [
  { href: '#coin-search', label: 'Investigate', section: null },
  { href: '#screens', label: 'Screens', section: 'screens' },
  { href: '#method', label: 'Method', section: 'method' }
] as const;

/** Header links. The one matching the section on screen is marked as current. */
export function NavLinks() {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const seen = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.navSection ?? '';
          if (entry.isIntersecting) seen.add(id);
          else seen.delete(id);
        }
        setCurrent(seen.has('method') ? 'method' : seen.has('screens') ? 'screens' : null);
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    for (const link of LINKS) {
      if (!link.section) continue;
      const target = document.getElementById(link.section)?.closest('section');
      if (target) {
        target.dataset.navSection = link.section;
        observer.observe(target);
      }
    }
    return () => observer.disconnect();
  }, []);

  return (
    <div className="hidden items-center gap-6 text-[14px] text-muted md:flex">
      {LINKS.map((link) => {
        const active = link.section ? current === link.section : current === null;
        return (
          <a key={link.href} href={link.href} className="nav-link" aria-current={active ? 'true' : undefined}>
            {link.label}
          </a>
        );
      })}
    </div>
  );
}
