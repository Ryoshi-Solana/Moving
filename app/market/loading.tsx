import { Masthead } from '@/components/Masthead';

/** Shown while a cold server reads the candles. Tall enough to keep the page steady. */
export default function MarketLoading() {
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto min-h-[calc(100svh-64px)] max-w-shell space-y-3 px-4 pt-8 sm:space-y-4 sm:px-8 sm:pt-12" aria-busy="true">
        <h1 className="display text-52 text-ink sm:text-76">Which way the market is going</h1>
        <p className="sr-only" role="status">
          Loading the market board
        </p>
        <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2" aria-hidden="true">
          <div className="tile skeleton h-56" />
          <div className="tile skeleton h-56" />
        </div>
        <div className="tile skeleton h-96" aria-hidden="true" />
      </main>
    </>
  );
}
