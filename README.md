# Why is this coin moving?

A user types a ticker, coin name, or contract address. The app pulls live
CoinMarketCap data, compares the metrics against each other, and explains what
the data suggests is driving the move.

One job, done well: an evidence-based investigation of a move. No accounts, no wallets, no portfolios.

---

## Quick start

```bash
npm install
cp .env.example .env.local     # then paste your CoinMarketCap key
npm run dev                    # http://localhost:3000
```

Get a free key at <https://pro.coinmarketcap.com/signup>. The free "Basic" plan
is enough for everything here.

```bash
npm test          # thirteen offline suites, no network, no API credits
npm run typecheck # tsc --noEmit
npm run build     # production build
```

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `CMC_API_KEY` | Yes | CoinMarketCap Pro API key. Server-side only. |
| `CMC_BASE_URL` | No | Defaults to `https://pro-api.coinmarketcap.com`. Point at `https://sandbox-api.coinmarketcap.com` to develop without spending credits. |
| `CMC_CACHE_TTL_SECONDS` | No | Quote cache lifetime. Default `60`. |
| `RATE_LIMIT_PER_MINUTE` | No | Requests per IP per minute. Default `20`; invalid values safely fall back to the default. |
| `CMC_INFO_LOOKUPS` | No | Set to `true` to fetch website metadata once per asset cache window. Off by default to conserve API calls. |
| `NEXT_PUBLIC_X_URL` | No | Exact official X/Twitter profile URL on HTTPS; generic homepages are ignored. |
| `NEXT_PUBLIC_PUMPFUN_URL` | No | Overrides the Buy link. Defaults to the official token page built from `MOVING_CA` in `lib/config.ts`. |

**Never prefix the key with `NEXT_PUBLIC_`.** It is read only inside
`services/coinmarketcap.ts`, which begins with `import 'server-only'` — if any
client component ever imports that module, the build fails rather than shipping
the key to the browser.

### Adding the key on Vercel

1. Import the repo at <https://vercel.com/new>. Next.js is detected
   automatically; no build settings to change.
2. **Project → Settings → Environment Variables**
   - Key: `CMC_API_KEY`
   - Value: your key
   - Environments: Production, Preview, Development
3. Deploy. Environment variables are not applied to existing builds, so if you
   add the key after the first deploy, redeploy once.

Locally the same value goes in `.env.local`, which is gitignored.

The X profile and the token's Pump.fun page are built into `lib/config.ts`
(`MOVING_CA` is the official mint). `NEXT_PUBLIC_X_URL` and
`NEXT_PUBLIC_PUMPFUN_URL` override them; `NEXT_PUBLIC_*` values are embedded
during the build, so redeploy after changing them.

---

## Project structure

```
app/
  page.tsx                front page and dossier (one route)
  market/                 trend and resilience for large coins, recent side changes
  compare/                two to four coins side by side
  methodology/            the rules and their long-window record
  s/[q]/                  share links with a generated preview card
  globals.css             theme tokens (dark and light) and component styles
  api/                    analyze, context, discover, trending, suggest,
                          history, signal, resilience, watch, why, card
components/               UI; stores.ts holds browser-only state
services/                 upstream clients (server-only)
analysis/                 deterministic driver engine for the dossier
lib/                      pure logic: trend model, market board, compare,
                          alerts, watchlist, history gate, theme, formatting
types/index.ts            shared types
scripts/                  offline test suites and the model study
```

## Market or coin

`lib/market-link.ts` splits a coin's 24-hour move into the part that goes with
the median of the most traded coins and the part that is its own. The accuracy
published on `/methodology` comes from `scripts/study-link.ts`.

## Trend, market board and themes

The trend score (`lib/signal.ts`) is a fixed four-input rule over daily candles. Each
dossier tests it on that coin's own history. `lib/model-study.ts` holds a
three-year test across 12 coins, regenerated with
`node --experimental-strip-types scripts/study-model.ts` (needs network). That
test shows **no average edge over always calling the same direction**, and the
site says so. Read it as a description of the trend, not a forecast.

Why it moved (`lib/why.ts`, fetched by `services/why-report.ts`, served by
`/api/why`) finds the stretch of five-minute prices that carried the day
(`lib/burst.ts`), then compares exactly those minutes with the market, the coin's
group, futures on Hyperliquid and dYdX, US release times, headlines and, for DEX
pools, single wallets and paid promotion. No keys are needed. Every source is
optional and cached; a missing one drops its check. `lib/burst-study.ts` holds the
record, regenerated with `node --experimental-strip-types scripts/study-burst.ts
<cache folder>` (needs network). Release dates in `lib/us-releases.ts` run to the
end of 2027 and need extending after that.

**The front page** (`lib/stories.ts`, `services/front-stories.ts`, `/api/stories`) runs that same
explanation on Bitcoin and the largest movers among well-known coins listed on Coinbase, and shows six of
them. The result is shared for a few minutes, so visitors do not add upstream requests.

Odds (`lib/odds.ts`) are how often coins with the same size of normal day, after the
same kind of week, traded 10% lower or higher within 7 days. The table in
`lib/odds-study.ts` is regenerated with `node --experimental-strip-types
scripts/study-odds.ts <cache folder>` (needs network, several minutes at first).

`/post` (not indexed) turns today's largest moves into a picture and a caption. The
picture is drawn in the browser (`lib/post-card.ts`), so it costs the server nothing.

Market mood (`lib/mood.ts`, `services/mood-report.ts`, `/api/mood`) is the Fear & Greed
index from alternative.me (free, attribution must stay beside it), and how many of the resilience group are ahead of Bitcoin over 90 days.

Resilience (`lib/resilience.ts`) ranks a coin's 30-day daily volatility against
the 30 most traded Coinbase coins, rebuilt hourly by `services/resilience-board.ts`.
Unlike the trend score it held up on data it was not chosen on: since 2024 the calmest
fifth beat the median coin over the next week in about 60% of cases, almost all
of it from falling less in falling weeks. It is a relative statement, not a buy
signal. `lib/resilience-study.ts` holds the record, regenerated with
`node --experimental-strip-types scripts/study-resilience.ts` (needs network).

Link previews use `public/share/`. Chat apps cache a preview image by address,
so give a new design a new file name and update `SHARE_IMAGE` in `lib/site.ts`.

The site has a dark and a light theme. It follows the system until the reader
chooses; the choice is stored in `localStorage` only.

**Editing the social link:** `lib/config.ts` → `SOCIAL_LINKS.x`. The X link is shown
in the navbar and footer; Telegram is intentionally omitted.

---

## CoinMarketCap endpoints used

All market data is fetched through the server-only CMC client. Access depends on
the plan assigned to your API key. Optional feeds deliberately degrade when an
endpoint is unavailable; they cannot block a user's core asset analysis.

| Endpoint | Purpose | Cache |
| --- | --- | --- |
| `GET /v3/cryptocurrency/quotes/latest` | Quotes, price changes, market cap, volume, supply and market-pair count. | 60s |
| `GET /v2/cryptocurrency/info` | Logo, category, chain, contracts, website and contract-address resolution. | 24h |
| `GET /v1/cryptocurrency/map` | Cached asset ID/name/symbol directory for ticker and name resolution. | 24h |
| `GET /v1/global-metrics/quotes/latest` | Optional whole-market context such as total market cap and BTC dominance. | 120s |
| `GET /v3/cryptocurrency/listings/latest` | Shared top-100 market-cap pool for trending/gainers and exploration suggestions. | 300s |

Responses are cached in memory per serverless instance, and concurrent identical
requests share one upstream request. Caching reduces duplicate requests but does
not guarantee a fixed cost or quota; monitor current usage in the CMC dashboard.

### Resolution order

1. EVM (`0x…40 hex`), Solana (base58, 32–44 chars), or Tron address shape →
   CMC contract lookup, then quotes by returned CMC ID.
2. BTC, ETH and SOL use pinned canonical IDs to avoid ambiguous ticker lookups.
3. Other tickers and names resolve against the cached active-asset directory,
   prioritizing exact symbol/slug/name matches and then prefix/substring matches.
4. If the directory is unavailable or has no match, a legacy symbol/slug quote
   lookup is attempted.
5. If CMC explicitly cannot resolve an asset, DexScreener is a best-effort
   fallback for DEX-only tokens. Configuration, quota and upstream failures
   are not silently disguised as a missing token.

Ticker collisions are real (dozens of tokens are called PEPE). MOVING uses the
best-ranked active CMC match for ambiguous symbol/name searches. Check the token
identity and contract displayed in the report before relying on a result.

---


## Price history (keyless, verified)

| Asset source | History source | Endpoint | Cache |
| --- | --- | --- | --- |
| CoinMarketCap | Coinbase Exchange public candles, `SYMBOL-USD` | `GET /products/{product}/candles` | 2–15 min |
| DexScreener | GeckoTerminal pool OHLCV for the exact pool | `GET /api/v2/networks/{network}/pools/{pool}/ohlcv/{timeframe}` | 2–15 min |

Neither needs an API key and both are called only from the server. Because a
ticker can mean different assets on different venues, `/api/history` returns
candles only when the venue's latest close is within 6% of the quote MOVING
analysed and the newest candle is recent; otherwise it returns
`mismatch`, `stale` or `unavailable` with no candles, and the dossier explains
why no chart is shown. Venue volume describes that venue only and is labelled
as such. Inputs are validated against strict patterns before any upstream call.

## Discovery screens

`/api/trending` keeps its original `trending`/`gainers` fields and adds
`field` (every eligible top-100 asset as a 24h price-change / volume-change
point), `boards` (four screens) and `asOf`. All of it is computed from the same
cached top-100 listing, so no extra CMC requests are made. Each screen states
its rule and each row a number-backed reason:

- **Largest moves** — biggest absolute 24h price change, at least 2%.
- **Volume surging** — 24h volume at least 100% above the prior 24h.
- **Moving without volume** — price moved 5%+ either way while 24h volume did not rise.
- **Heavy turnover** — 24h volume at least 0.15 of market cap.

Thresholds reuse `analysis/signals.ts` so the screens and the engine agree.

## Evidence ledger

`analysis/evidence.ts` is a presentation layer over the unchanged engine. It
sorts what the data shows into *observed* facts, observations *consistent
with* and *cutting against* the reading, what would *change* the reading, what
to *re-check*, and what is *outside the data* (news, listings, social, wallet
flows, unlocks). It never changes the driver, verdict or confidence.

---

## How the analysis works

Two stages, both deterministic. No LLM call, no API cost, same input always
produces the same output.

### 1. Signals (`analysis/signals.ts`)

Raw metrics are reduced to comparable signals. Every threshold in the product
lives in one `THRESHOLDS` object here.

| Signal | Meaning |
| --- | --- |
| `direction` | up / down / flat, from 24h change against a ±2% noise floor |
| `moveSize` | quiet (<2%), modest (<10%), strong (<40%), extreme (≥40%) |
| `momentumStrength` | 0–1, move size normalized against a 25% reference |
| `volumeTrend` | contracting / flat / expanding / surging, from `volume_change_24h` |
| `volumeConfirmation` | 0–1, how strongly volume growth backs the move. `null` when unavailable |
| `turnover` | `volume_24h / market_cap`, bucketed dormant → extreme |
| `amplification` | `|volume change| / |price change|` — how much louder volume is than price |
| `trendAlignment` | −1…1 agreement between the 1h, 24h and 7d directions |
| `shortTermReversal` | the last hour is running against the 24h move |
| `liquidityBreadth` | thin / moderate / deep, from `num_market_pairs` |
| `missing` | which metrics this asset or plan did not provide |

### 2. Scoring (`analysis/engine.ts`)

Ten candidate drivers each decide whether they apply and score themselves 0–100
against the signals:

`volume-expansion`, `broad-participation`, `thin-liquidity-momentum`,
`selling-pressure`, `fading-interest`, `speculative-activity`,
`rising-activity`, `range-consolidation`, `trend-continuation`,
`short-term-turn`.

- Highest score becomes the **primary driver**.
- Highest score from a *different group* (and ≥25) becomes the **secondary**, so
  the two slots never restate the same observation.
- **Market structure** is classified separately from direction plus whether
  volume confirms it.
- The **verdict** is composed from the winning driver and the actual numbers
  behind it.

Adding a diagnosis means adding one function to `CANDIDATES`. Nothing else
changes.

Language is deliberately hedged — "appears to be", "suggests", "the data
indicates". The engine only knows what CMC reports, so it never claims a
real-world cause (a whale, an exchange listing, a KOL) that market data cannot
establish. It also never predicts direction.

### Confidence and missing data

The engine is built to run on incomplete data. Missing metrics are dropped from
the analysis rather than guessed, the response reports which ones were missing,
and the UI labels the result as partial or limited data.

### Tests

`npm test` runs twelve offline suites:

- **Analysis** — deterministic driver scoring, missing-data and no-data paths.
- **Resolution** — input validation, address detection, normalization, formatting,
  explorer links, and ticker disambiguation.
- **Server config** — invalid TTL/rate-limit values fall back safely.
- **Public links** — untrusted hosts, non-HTTPS links, and generic homepages are rejected.
- **Integration** — resolver and CMC client behavior against mocked upstream responses.
- **Questions** — question/answer logic and its supported paths.
- **Market feeds** — trending/gainers feed behavior.
- **DexScreener** — fallback lookup and pair/token selection.
- **Intelligence data layer** — history identity/freshness gate, provider
  parsing, autocomplete ranking, discovery screens, freshness labels, the
  evidence ledger, and DexScreener pool detail.
- **Features** — watchlist, compare and market pulse.
- **Signal model** — indicators, backtest without look-ahead, trend timeline,
  market board and theme choice.
- **Alerts** — price-level alert rules.

The test runner uses Node's built-in TypeScript stripping (`--experimental-strip-types`),
so use Node ≥22.13. No network or API credits are required for these offline suites.

---

## Security

- The API key is read server-side only and guarded by `server-only`.
- Input is validated and length-capped before any upstream call; anything with
  characters outside `[\w\s.$@+\-']` is rejected.
- Upstream responses are normalized field by field into a fixed shape.
  `NaN`/`Infinity` become `null`. Nothing is passed through verbatim.
- Every failure becomes a typed `AppError` with user-facing copy. Raw upstream
  messages and status codes stay in the server log.
- Per-IP rate limiting (20/min by default for analysis; separate buckets of
  90/min for autocomplete and 40/min for price history).
- Recent investigations are stored only in the visitor's browser
  (`localStorage`); nothing about searches is persisted server-side.

The rate limiter and cache live in process memory. On serverless that is
per-instance, which is fine for abuse dampening and credit saving. If the
product needs a real shared quota, swap `lib/rate-limit.ts` for Vercel KV or
Upstash — it is one small module behind one function.

---

## Known limitations

**Market data and API plan:**

1. **No market-cap change field.** CMC does not report one. The app infers it
   from the price change at constant supply. Because it is not a CMC metric, it
   is deliberately **excluded from the primary metric cards** and appears only
   in the Data used section, labelled `derived, not reported by CMC`. It is
   display-only — no driver scores against it. The market-cap *value* itself is
   genuine CMC data and is shown normally.
2. **`volume_change_24h` is occasionally null** for illiquid assets. The engine
   drops volume confirmation and falls back to turnover.
3. **No OHLCV history from CMC.** Price charts come from keyless public
   venues instead (see *Price history* below) and are shown only when the
   venue's latest close matches MOVING's quote within 6%. The analysis engine
   itself still uses only the CMC/DexScreener snapshot.
4. **No per-exchange breakdown.** `market-pairs/latest` is not on Basic, so the
   app can only say how many pairs exist, not which venues are driving flow.
5. **Contract lookups only cover listed tokens.** A token CMC has not indexed
   returns the invalid-contract state, however real the contract is.
6. **Quotes are snapshots**, typically a minute or so old.
7. **Credit limits.** API budgets and rate limits depend on your current CMC plan
   and may change. Caching reduces duplicate requests but cannot guarantee a
   particular monthly spend.

**By design:**

8. The engine explains *what the data shows*, not *why the world did it*. It
   cannot see news, listings, unlocks, or wallet flows, and it says so.
9. The engine never forecasts direction. The trend score is a separate, rule-based
   lean with a published record, and it has shown no average predictive edge.
10. Price alerts are checked only while a MOVING tab is open.

---

## Validation status

The CI workflow for pushes to `main` and pull requests into `main` runs
`npm ci`, a blocking high-severity audit of production dependencies, offline
tests, lint, TypeScript checking, and a production build. A full dependency
audit is reported but remains non-blocking while the upstream `braces`
advisory described in [SECURITY.md](SECURITY.md) has no official patched release.

Offline tests do not consume API credits and cannot prove the production CMC key
is valid. Before public promotion, confirm a regular lookup (for example BTC)
and a supported token-address lookup on the deployed website, and set the
official X and Pump.fun URLs in Vercel.

## Deployment

```bash
npm run build && npm start   # Node 22.13+ recommended/required
```

Or push to GitHub and import at <https://vercel.com/new>. Zero config beyond
`CMC_API_KEY`. No database, no paid services, no build plugins.

---

Market data from CoinMarketCap and DexScreener; price history from Coinbase
Exchange and GeckoTerminal when verified. Not financial advice.
