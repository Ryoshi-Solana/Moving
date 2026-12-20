import type { Metadata } from 'next';

import { ButtonLink } from '@/components/Button';
import { Footer } from '@/components/Chrome';
import { Masthead } from '@/components/Masthead';
import { stagger } from '@/components/ui';

export const metadata: Metadata = { title: 'Page not found · MOVING' };

export default function NotFound() {
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto flex min-h-[64vh] max-w-shell flex-col justify-center px-5 py-24 sm:px-8">
        <p className="over enter">Error 404</p>
        <h1 className="display enter mt-6 max-w-[14ch] text-60 text-ink sm:text-88" style={stagger(1)}>
          This page is not <em className="italic text-ink-2">moving.</em>
        </h1>
        <p className="enter mt-6 max-w-[46ch] text-18 text-ink-2" style={stagger(2)}>
          The address does not match anything here. Search a coin instead and see what the data says.
        </p>
        <div className="enter mt-10" style={stagger(3)}>
          <ButtonLink href="/" size="lg" arrow>
            Go to the front page
          </ButtonLink>
        </div>
      </main>
      <Footer />
    </>
  );
}
