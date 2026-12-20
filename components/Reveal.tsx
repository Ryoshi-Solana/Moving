'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Scroll reveal. Content is visible in the server HTML, so crawlers and
 * no-JS readers see everything. After mount, anything still below the fold is
 * hidden and released when it scrolls into view; anything already on screen is
 * left alone, so there is no flash. Reduced motion shows everything at once.
 */
export function Reveal({
  children,
  index = 0,
  as: Tag = 'div',
  className = '',
  labelledBy
}: {
  children: React.ReactNode;
  /** Position in a group; delays each item by 70ms for a cascade. */
  index?: number;
  as?: 'div' | 'section';
  className?: string;
  /** id of the element that names this region (sections only). */
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'armed' | 'in'>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;

    setState('armed');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('in');
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const props = {
    ref,
    className: `reveal ${className}`.trim(),
    'data-armed': state !== 'idle' ? 'true' : undefined,
    'data-in': state === 'in' ? 'true' : undefined,
    style: { '--i': index } as React.CSSProperties
  };
  const labelProps = labelledBy ? { 'aria-labelledby': labelledBy } : {};

  return Tag === 'section' ? (
    <section {...props} {...labelProps}>
      {children}
    </section>
  ) : (
    <div {...props}>{children}</div>
  );
}
