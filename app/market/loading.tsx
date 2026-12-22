import { Masthead } from '@/components/Masthead';

/** Shown while a cold server reads the candles. Tall enough to keep the page steady. */
export default function MarketLoading() {
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto min-h-[calc(100svh-64px)] max-w-shell px-5 py-12 sm:px-8 sm:py-16" aria-busy="true">
        <p className="over">Market bias</p>
        <h1 className="display mt-4 text-44 text-ink sm:text-60">Where the market leans</h1>
        <p className="sr-only" role="status">
          Loading the market board
        </p>
        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2" aria-hidden="true">
          <div className="skeleton h-56" />
          <div className="skeleton h-56" />
        </div>
        <div className="skeleton mt-12 h-96" aria-hidden="true" />
      </main>
    </>
  );
}
