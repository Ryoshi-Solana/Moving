import type { Metadata } from 'next';

import { ButtonLink } from '@/components/Button';
import { Footer, Navbar } from '@/components/Chrome';

export const metadata: Metadata = { title: 'Page not found · MOVING' };

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main className="mx-auto flex min-h-[60vh] max-w-shell flex-col items-start justify-center px-5 py-20 sm:px-8">
        <p className="rise ident text-[13px] text-faint">404</p>
        <h1 className="rise wide mt-3 max-w-[18ch] text-[40px] font-bold leading-[1] tracking-tightest text-ink sm:text-[60px]" style={{ '--i': 1 } as React.CSSProperties}>
          This page is not moving.
        </h1>
        <p className="rise mt-5 max-w-[46ch] text-[16px] leading-relaxed text-muted" style={{ '--i': 2 } as React.CSSProperties}>
          The address does not match anything here. Search a coin instead and see what the data says.
        </p>
        <div className="rise mt-8" style={{ '--i': 3 } as React.CSSProperties}>
          <ButtonLink href="/" size="lg" arrow>
            Back to search
          </ButtonLink>
        </div>
      </main>
      <Footer />
    </>
  );
}
