import type { Metadata } from 'next';
import Link from 'next/link';

import { Footer } from '@/components/Chrome';
import { Masthead } from '@/components/Masthead';
import { FRESHNESS_LIMITS } from '@/lib/freshness';
import { MAX_PRICE_GAP } from '@/lib/history';
import { MODEL_STUDY } from '@/lib/model-study';
import { GROUP_MIN_DAYS, GROUP_SIZE, VOL_DAYS } from '@/lib/resilience';
import { BURST_STUDY } from '@/lib/burst-study';
import { LINK_STUDY } from '@/lib/link-study';
import { LINK_DAYS, LINK_MIN_R2 } from '@/lib/market-link';
import { RESILIENCE_STUDY } from '@/lib/resilience-study';
import { MIN_DOLLARS, VOL_STEPS } from '@/lib/odds';
import { ODDS_STUDY } from '@/lib/odds-study';
import { pageMeta } from '@/lib/site';
import { hasEdge } from '@/lib/study-verdict';
import { HORIZON_DAYS, MIN_CANDLES, MIN_EFFECTIVE_SAMPLES, SIDE_THRESHOLD, STRONG_THRESHOLD, WEIGHTS } from '@/lib/signal';

export const metadata: Metadata = pageMeta({
  title: 'Methodology · MOVING',
  description: 'How MOVING reads a coin, how trend and resilience are calculated, and how those rules have actually scored.',
  path: '/methodology'
});

const INPUTS = [
  { name: 'Trend', weight: WEIGHTS.trend, rule: 'Close against its 20-day average, and the 20-day average against the 50-day.' },
  { name: 'Momentum', weight: WEIGHTS.momentum, rule: '14-day change, measured against the size of swing this coin usually makes in 14 days.' },
  { name: 'Relative strength', weight: WEIGHTS.strength, rule: 'How far the 14-day RSI sits from 50.' },
  { name: 'Volume', weight: WEIGHTS.volume, rule: "The last 7 days of volume against the 30 before, signed by that week's price move. Dropped when the venue reports none." }
];

const BANDS = [
  { label: 'Uptrend', range: `+${STRONG_THRESHOLD} to +100` },
  { label: 'Leaning up', range: `+${SIDE_THRESHOLD} to +${STRONG_THRESHOLD - 1}` },
  { label: 'Neutral', range: `−${SIDE_THRESHOLD - 1} to +${SIDE_THRESHOLD - 1}` },
  { label: 'Leaning down', range: `−${STRONG_THRESHOLD - 1} to −${SIDE_THRESHOLD}` },
  { label: 'Downtrend', range: `−100 to −${STRONG_THRESHOLD}` }
];

const share = (v: number) => `${Math.round(v * 1000) / 10}%`;
const stepLabel = (i: number) =>
  i === 0 ? `Under ±${share(VOL_STEPS[0])}` : i === VOL_STEPS.length ? `±${share(VOL_STEPS[i - 1])} or more` : `±${share(VOL_STEPS[i - 1])} to ${share(VOL_STEPS[i])}`;

const points = (hit: number, base: number) => {
  const v = Math.round((hit - base) * 10) / 10;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
};

const date = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

type Period = typeof RESILIENCE_STUDY.chosenOn | typeof RESILIENCE_STUDY.checkedOn;
const RESILIENCE_ROWS: Array<{ label: string; pick: (p: Period) => string }> = [
  { label: 'Calmest fifth beat the median', pick: (p) => `${p.calmBeats.toFixed(1)}%` },
  { label: 'Wildest fifth trailed the median', pick: (p) => `${p.wildLags.toFixed(1)}%` },
  { label: 'Calm, in weeks most coins fell', pick: (p) => `${p.calmWhenFell.toFixed(1)}%` },
  { label: 'Calm, in weeks most coins rose', pick: (p) => `${p.calmWhenRose.toFixed(1)}%` },
  { label: 'Weeks measured', pick: (p) => String(p.weeks) }
];

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="display mt-16 text-32 text-ink">
      {children}
    </h2>
  );
}

const LINK_ROWS = [
  { key: 'explained', label: 'Variation the market part accounted for, all coins' },
  { key: 'splitShare', label: 'Days a split would have been shown' },
  { key: 'explainedWhenSplit', label: 'Variation accounted for on those days' }
] as const;

const RELEASE_ROWS = [
  { label: 'Inflation report (CPI)', day: BURST_STUDY.cpi },
  { label: 'Jobs report', day: BURST_STUDY.jobs },
  { label: 'Fed rate decision', day: BURST_STUDY.fed },
  { label: 'Ordinary weekday, 08:30 New York', day: BURST_STUDY.ordinaryMorning },
  { label: 'Ordinary weekday, 14:00 New York', day: BURST_STUDY.ordinaryAfternoon }
];

export default function MethodologyPage() {
  const { pooled, btcFilter, coins } = MODEL_STUDY;
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto max-w-[800px] px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="display text-44 text-ink sm:text-60">What is measured, and how well it works</h1>
        <p className="mt-6 text-16 text-ink-2">
          MOVING keeps measurements, rule-based readings and unknowns apart. This page gives the rules behind the trend and
          resilience, where the data comes from, and the record of each rule, including where it fails.
        </p>

        <H2 id="trend">The trend score</H2>
        <p className="mt-4 text-16 text-ink-2">
          Four inputs from daily candles, each scored from −100 to +100 and combined by fixed weights into one number. It needs at least{' '}
          {MIN_CANDLES} days of history.
        </p>
        <dl className="mt-6 divide-y divide-line">
          {INPUTS.map((i) => (
            <div key={i.name} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-4">
              <dt className="text-16 text-ink">{i.name}</dt>
              <dd className="num text-14 text-ink-2">{i.weight}%</dd>
              <dd className="col-span-2 text-14 text-ink-2">{i.rule}</dd>
            </div>
          ))}
        </dl>
        <dl className="mt-6 divide-y divide-line">
          {BANDS.map((b) => (
            <div key={b.label} className="flex justify-between gap-4 py-3 text-14">
              <dt className="text-ink">{b.label}</dt>
              <dd className="num text-ink-2">{b.range}</dd>
            </div>
          ))}
        </dl>

        <H2 id="record">How it has scored</H2>
        <p className="mt-4 text-16 text-ink-2">
          Every dossier tests the rule on that coin&apos;s recent history (about 300 days). A short window can look good or bad by luck, so here is
          a longer one: {coins.length} large coins, {date(MODEL_STUDY.from)} to {date(MODEL_STUDY.to)}. A call is right when price ended higher
          (up calls) or lower (down calls) {HORIZON_DAYS} days later. The baseline is calling that same direction every single day.
        </p>
        <p className="mt-4 rounded-[20px] bg-surface p-5 text-16 text-ink">
          Across all coins, up calls were right {pooled.bullish.hitRate}% of the time against a {pooled.bullish.baseline}% baseline, and
          bearish calls {pooled.bearish.hitRate}% against {pooled.bearish.baseline}%.{' '}
          {hasEdge(pooled)
            ? 'An average this close to the baseline varies a great deal by coin; check the table.'
            : 'On average the rule has no predictive edge. Read the trend as a description of the current trend, not as a forecast.'}
        </p>
        <table className="mt-6 w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Long-window hit rate by coin, compared with the baseline</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[22%] py-3 font-normal">Coin</th>
              <th scope="col" className="over py-3 text-right font-normal">Up calls right</th>
              <th scope="col" className="over py-3 text-right font-normal">vs baseline</th>
              <th scope="col" className="over py-3 text-right font-normal">Down calls right</th>
              <th scope="col" className="over py-3 text-right font-normal">vs baseline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {coins.map((c) => (
              <tr key={c.symbol}>
                <th scope="row" className="py-2 text-14 font-normal text-ink">{c.symbol}</th>
                <td className="num py-2 text-right text-14 text-ink">{c.bullish.hitRate.toFixed(1)}%</td>
                <td className="num py-2 text-right text-14 text-ink-2">{points(c.bullish.hitRate, c.bullish.baseline)}</td>
                <td className="num py-2 text-right text-14 text-ink">{c.bearish.hitRate.toFixed(1)}%</td>
                <td className="num py-2 text-right text-14 text-ink-2">{points(c.bearish.hitRate, c.bearish.baseline)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-13 text-ink-3">
          Differences are in percentage points. Neighbouring days share most of their 7-day window, so there are far fewer independent samples
          than days. A dossier marks a reading as thin below {MIN_EFFECTIVE_SAMPLES} independent windows.
        </p>

        <h3 className="mt-10 text-18 font-medium text-ink">Tested and left out: a Bitcoin filter</h3>
        <p className="mt-3 text-16 text-ink-2">
          We tried ignoring a coin&apos;s call when Bitcoin&apos;s pointed the other way. On the {coins.length - 1} other coins, up calls moved
          from {btcFilter.plain.bullish.hitRate}% to {btcFilter.filtered.bullish.hitRate}% right and bearish calls from{' '}
          {btcFilter.plain.bearish.hitRate}% to {btcFilter.filtered.bearish.hitRate}%. Changes that small are noise, so the rule was not changed.
        </p>

        <H2 id="resilience">Resilience</H2>
        <p className="mt-4 text-16 text-ink-2">
          One input: how much a coin&apos;s price swings on a normal day, measured as the standard deviation of its last {VOL_DAYS} closed daily returns. The coin is
          then ranked against the {GROUP_SIZE} most traded coins on Coinbase, without stablecoins, wrapped tokens or anything listed for less than{' '}
          {GROUP_MIN_DAYS} days. The calmest fifth is called calm and the wildest fifth wild.
        </p>
        <h3 className="mt-10 text-18 font-medium text-ink">Its record</h3>
        <p className="mt-3 text-16 text-ink-2">
          Every week we took the {GROUP_SIZE} most traded coins as they were known on that day, delisted ones included ({RESILIENCE_STUDY.coins} coins in all), and
          compared the next 7 days with the median coin of the group. The rule was chosen on the first period and then checked, unchanged, on the second.
          A coin flip gives 50%.
        </p>
        <table className="mt-6 w-full table-fixed border-collapse text-left">
          <caption className="sr-only">How often calm coins beat and wild coins trailed the median coin</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[44%] py-3 font-normal">Next 7 days</th>
              <th scope="col" className="over py-3 text-right font-normal">2017 to 2023</th>
              <th scope="col" className="over py-3 text-right font-normal">Since 2024</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {RESILIENCE_ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">{r.label}</th>
                <td className="num py-3 text-right text-14 text-ink">{r.pick(RESILIENCE_STUDY.chosenOn)}</td>
                <td className="num py-3 text-right text-14 text-ink">{r.pick(RESILIENCE_STUDY.checkedOn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-13 text-ink-3">
          Averaged over the seven possible weekday starts, so no lucky start is picked. Data to {date(RESILIENCE_STUDY.checkedOn.to)}. Fees and slippage are not
          included.
        </p>
        <h3 className="mt-10 text-18 font-medium text-ink">What it does not say</h3>
        <ul className="mt-3 space-y-3 text-16 text-ink-2">
          <li>It does not say a calm coin will rise. It compares coins with each other, and in a falling market calm coins usually fall too.</li>
          <li>
            Nearly all of the advantage comes from weeks when most coins fell. When most coins rose, calm coins lagged more often than not.
          </li>
          <li>
            Being ahead often is not the same as making more. The average gain over the group was {RESILIENCE_STUDY.checkedOn.calmExcessPerWeek}% a week since 2024
            and {RESILIENCE_STUDY.chosenOn.calmExcessPerWeek}% before, before costs.
          </li>
          <li>The record covers the most traded coins only. For anything else, including DEX tokens, the dossier says so.</li>
        </ul>
        <h3 className="mt-10 text-18 font-medium text-ink">Tested and left out</h3>
        <p className="mt-3 text-16 text-ink-2">
          Resilience is what survived a wider search for a better rule. Price momentum over several windows, moving averages, breakouts, RSI, futures funding rates,
          the Fear and Greed index, a Bitcoin trend filter and a model combining them were tested for direction in the same way. None was reliable enough on the
          first period to use. A forecast of the coming week&apos;s trading range also fell short of the improvement we had required beforehand.
        </p>

        <H2 id="odds">Odds for the next 7 days</H2>
        <p className="mt-4 text-16 text-ink-2">
          Coins are grouped by two things: how much they swing on a normal day, and whether the week just gone was a surge of 30% or more, a slide of 20% or more, or neither.
          For every group we counted how often the next 7 days traded 10% below and 10% above the starting close. One start a week, every Coinbase dollar pair trading at least $
          {MIN_DOLLARS / 1e6}M a day at the time, delisted ones included.
        </p>
        <table className="mt-6 w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Share of weeks that traded 10% lower or higher, by size of a normal day</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[34%] py-3 font-normal">A normal day, after an ordinary week</th>
              <th scope="col" className="over py-3 text-right font-normal">Lower, to 2023</th>
              <th scope="col" className="over py-3 text-right font-normal">Since 2024</th>
              <th scope="col" className="over py-3 text-right font-normal">Higher, to 2023</th>
              <th scope="col" className="over py-3 text-right font-normal">Since 2024</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {ODDS_STUDY.table.usual.map((cell, i) =>
              cell ? (
                <tr key={i}>
                  <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">{stepLabel(i)}</th>
                  <td className="num py-3 text-right text-14 text-ink">{cell.before.drop}%</td>
                  <td className="num py-3 text-right text-14 text-ink">{cell.since.drop}%</td>
                  <td className="num py-3 text-right text-14 text-ink">{cell.before.rise}%</td>
                  <td className="num py-3 text-right text-14 text-ink">{cell.since.rise}%</td>
                </tr>
              ) : null
            )}
          </tbody>
        </table>
        <p className="mt-3 text-13 text-ink-3">
          The dossier shows both periods together. Across all groups they differ by {ODDS_STUDY.drift} points on average. Data to {date(ODDS_STUDY.to)}.
        </p>
        <p className="mt-6 text-16 text-ink-2">
          One pattern stood out in both periods. After a slide of 20% or more, the next week touched 10% higher far more often than after an ordinary week, and more often than it
          touched 10% lower. It is a bounce at some point in the week, not a bottom: over 30 days, a smaller test of 47 coins still listed today found no lasting gain.
        </p>
        <p className="mt-4 text-16 text-ink-2">
          These odds say how far a coin tends to travel. We also tested whether common dip, bottom and top signals say which way: sharp drops, low and high RSI, a break back above a 20-day low, and big rallies.
          None was reliable enough in both periods to call a buy or a sell, so MOVING does not.
        </p>

        <H2 id="mood">Fear, funding and alt season</H2>
        <ul className="mt-4 space-y-3 text-16 text-ink-2">
          <li>
            <span className="text-ink">Fear &amp; Greed</span> is the daily index by{' '}
            <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noreferrer noopener" className="link">
              alternative.me
            </a>
            . Its record beside it counts Bitcoin {ODDS_STUDY.fearGreed.days} days after each reading since {ODDS_STUDY.fearGreed.from.slice(0, 4)}. Readings come in long runs, so there are far fewer
            separate spells than days.
          </li>
          <li>
            <span className="text-ink">Futures funding</span> is what one side pays the other to keep a position open on Hyperliquid, over a year at the current rate and weighted by open positions. Only
            markets with at least $10M open are counted.
          </li>
          <li>
            <span className="text-ink">Alt season</span> counts how many of today&apos;s most traded Coinbase coins are ahead of Bitcoin over {LINK_DAYS} days. Coins often become heavily traded because
            they rose, which tilts the count up a little.
          </li>
        </ul>

        <H2 id="why">Why it moved</H2>
        <p className="mt-4 text-16 text-ink-2">
          MOVING first looks for the moment. From five-minute prices it finds the stretch that carries most of the last 24 hours and asks whether chance could have made it:
          the day&apos;s own returns are put in random order, and redrawn from the rest of the day, hundreds of times. Only a stretch that chance rarely matches gets a start time; a surge in volume at the same moment lowers the bar.
          On Bitcoin that was {BURST_STUDY.withMainMove}% of days since 2024. On pure random price noise the test is fooled {BURST_STUDY.falseAlarms}% of the time.
        </p>
        <p className="mt-4 text-16 text-ink-2">Then it checks, over exactly those minutes:</p>
        <ul className="mt-4 space-y-3 text-16 text-ink-2">
          <li>
            <span className="text-ink">The market.</span> The median of eleven large coins, the one being read left out, scaled by how the coin usually follows the market.
          </li>
          <li>
            <span className="text-ink">The coin&apos;s group.</span> Privacy coins, memecoins and so on, from a short fixed list, compared over 24 hours.
          </li>
          <li>
            <span className="text-ink">Leverage or spot.</span> How far futures on Hyperliquid traded from the spot price, ranked against the 14 days before, and whether open positions on
            dYdX shrank. Both are public venues and only a sample of all futures trading.
          </li>
          <li>
            <span className="text-ink">Scheduled news.</span> US inflation and jobs reports and Federal Reserve decisions, from the official calendars.
          </li>
          <li>
            <span className="text-ink">Headlines.</span> Titles from The Daily Hodl that name the coin, and SEC releases about crypto. Most publishers do not allow reuse, so most news is not seen.
          </li>
          <li>
            <span className="text-ink">Wallets and paid promotion.</span> For DEX pools: how much of the move a single wallet accounts for, and whether someone paid DexScreener to promote the token.
          </li>
        </ul>
        <p className="mt-4 text-16 text-ink-2">
          Every finding is marked <span className="text-accent">Measured</span>, when it describes the trading itself, or <span className="text-caution">Timing only</span>, when
          something happened just before. Neither proves a cause. The table shows why timing is worth reading but not enough on its own.
        </p>
        <table className="mt-6 w-full table-fixed border-collapse text-left">
          <caption className="sr-only">What Bitcoin did when scheduled US releases came out, against ordinary weekdays</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[44%] py-3 font-normal">Bitcoin since 2024</th>
              <th scope="col" className="over py-3 text-right font-normal">First 5 min</th>
              <th scope="col" className="over py-3 text-right font-normal">Began the day&apos;s move</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {RELEASE_ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">{r.label}</th>
                <td className="num py-3 text-right text-14 text-ink">±{r.day.firstFiveMinutes}%</td>
                <td className="num py-3 text-right text-14 text-ink">
                  {r.day.hits} of {r.day.days}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-13 text-ink-3">First 5 min is the median size of the move, either way. Measured to {date(BURST_STUDY.to)}.</p>

        <H2 id="split">Market or coin</H2>
        <p className="mt-4 text-16 text-ink-2">
          &ldquo;The market&rdquo; is the median of the {GROUP_SIZE} most traded coins, the one being read left out. From the last {LINK_DAYS} closed days MOVING
          measures how far a coin usually moves when the market moves, and how much of its swings that explains. Today&apos;s market move times the first number is
          the market&apos;s part; the rest is the coin&apos;s own. When the market explains less than {LINK_MIN_R2 * 100}% of a coin&apos;s swings, no split is shown.
        </p>
        <table className="mt-6 w-full table-fixed border-collapse text-left">
          <caption className="sr-only">How much of daily moves the market split accounted for on past days</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="over w-[44%] py-3 font-normal">On past days</th>
              <th scope="col" className="over py-3 text-right font-normal">2017 to 2023</th>
              <th scope="col" className="over py-3 text-right font-normal">Since 2024</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {LINK_ROWS.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="py-3 pr-4 text-14 font-normal text-ink-2">{r.label}</th>
                <td className="num py-3 text-right text-14 text-ink">{LINK_STUDY.earlier[r.key]}%</td>
                <td className="num py-3 text-right text-14 text-ink">{LINK_STUDY.recent[r.key]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-13 text-ink-3">
          Each day&apos;s response is fitted on the days before it only. &ldquo;Variation&rdquo; is the sum of squared daily moves. The part not accounted for is the
          coin&apos;s own news, its own traders and noise, and the split cannot tell those apart. It describes what moved together, not what caused what.
        </p>

        <H2 id="data">Data and checks</H2>
        <ul className="mt-4 space-y-3 text-16 text-ink-2">
          <li>Quotes come from CoinMarketCap for listed coins and DexScreener for on-chain pairs.</li>
          <li>Candles come from Coinbase Exchange, or GeckoTerminal for DEX pools.</li>
          <li>
            A chart or trend is shown only when the venue&apos;s latest close is within {Math.round(MAX_PRICE_GAP * 100)}% of the quote on screen,
            so a different asset with the same ticker is never drawn.
          </li>
          <li>
            A quote is labelled current up to {FRESHNESS_LIMITS.fresh / 60} minutes old, delayed up to {FRESHNESS_LIMITS.delayed / 60} minutes,
            and stale after that.
          </li>
          <li>A figure the provider did not report is shown as not reported. It is never estimated or filled in.</li>
        </ul>

        <H2 id="limits">What none of this can see</H2>
        <p className="mt-4 text-16 text-ink-2">
          Most news, exchange listings, token unlocks, posts on social media and trades on other venues are not in the data used here. They can move a price before any
          rule here reacts. Nothing on MOVING is financial advice.
        </p>
        <p className="mt-8 text-14">
          <Link href="/market" className="link">
            See the market board
          </Link>
        </p>
      </main>
      <Footer />
    </>
  );
}
