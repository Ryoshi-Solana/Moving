# MOVING design direction: "The Briefing"

## Concept

MOVING answers one question: why is this coin moving? The answer should read like a
**front-page briefing from a financial desk**, not a crypto dashboard. A desk briefing
has a headline that commits to a reading, a short lede, the figures that support it,
and an honest note on what the reporter could not see. That maps one to one onto the
deterministic engine: primary reading, verdict, observed figures, evidence for and
against, and the "outside the data" list.

Two registers, kept deliberately apart:

- **Editorial**: headlines, the reading, the lede. Set in a high-contrast serif with
  room around it. This is where the product commits to a statement.
- **Terminal**: every number, ticker, address and timestamp. Set in a monospace with
  tabular figures, on hairline rules. This is where the product shows its work.

If a piece of text is a claim, it is editorial. If it is a measurement, it is terminal.

## Information architecture

| Where | What it is for |
| --- | --- |
| Masthead | Brand, a search/command trigger (Ctrl/Cmd K), watchlist, Buy $MOVING. No auto-scrolling tape. |
| Home: front page | Headline question, the search, a dateline built from the data timestamp, a static market pulse (breadth, BTC, total cap), the move field and "the day's largest moves" as the lead story. |
| Home: screens | The four discovery screens as one tabbed desk. Each screen states its rule and each row says why it qualified. |
| Home: watchlist | Only when the reader has saved assets: live readings plus a "since you last marked as seen" strip. |
| Home: method | How a reading is built, in three columns. |
| Dossier (`/?q=`) | Replaces the front page. Masthead row with actions (watch, compare, copy link, print), a section index that stays in view, then: The reading, Key figures, Price, Evidence, Readings, Sources, Questions. |
| Compare (`/compare?a=&b=&c=&d=`) | Two to four dossiers reduced to the same rows, with data-quality differences called out before the numbers. A single coin is paired with BTC (or ETH next to BTC). |
| Market (`/market`) | The trend rule on 12 large coins: BTC and ETH as benchmarks, breadth, side changes this week, ranked table. |
| Methodology (`/methodology`) | Inputs, weights, thresholds, data checks and the long-window record, including what did not work. |

## Type

- Display: **Instrument Serif** (400, roman and italic). Headlines and the reading only;
  never below 24px.
- Text and UI: **Geist** (variable). Body 16px, UI 14px, small 13px. Nothing smaller than 12px.
- Data: **Geist Mono** with `tnum` and slashed zero. Tickers, figures, addresses, times.
- Scale (px): 12 · 13 · 14 · 16 · 18 · 24 · 32 · 44 · 60 · 88. No other sizes.
- Overlines are mono, 12px, uppercase, `0.08em` tracking. That is the only uppercase text.

## Colour

Colour carries meaning, nothing else. Three tones: navy, ice blue and coral. Ice blue is the brand hue, interactive elements and up; coral is down. There are two themes, dark (default)
and light, sharing one set of tokens defined as RGB channels in `app/globals.css`. The page follows the
system until the reader chooses; the theme is applied before first paint.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| canvas | `#070E1C` | `#F3F7FC` | page |
| surface | `#0D172A` | `#FFFFFF` | panels |
| raised | `#142139` | `#FFFFFF` | popovers, hover |
| overlay | `#1D2D4B` | `#E4ECF7` | pressed, selected |
| line / line-strong | white 7% / 12% | ink 7% / 12% | 1px hairlines |
| ink | `#EEF4FC` | `#0C182E` | text |
| ink-2 | `#B2C0D6` | `#3A4A67` | secondary text |
| ink-3 | `#8E9EB8` | `#52617D` | quiet text |
| accent | `#7CC0FF` | `#0A58B0` | links, focus, selected, primary action |
| positive | `#7CC0FF` | `#0A58B0` | same as accent: up, supports the reading |
| negative | `#FF8A73` | `#B4361C` | down, cuts against it |
| caution | `#EEF4FC` | `#0C182E` | partial data, delayed quotes, withheld history |
| series 3 / 4 | `#FF8A73` / `#8E9EB8` | `#B4361C` / `#52617D` | third and fourth lines in a comparison; the fourth is dashed |

Contrast was computed for every text token on every surface in both themes (lowest 5.06:1, quiet
text and negative on overlay). Charts read the same variables (`lib/chart-colors.ts`).

## Layout

- 8pt grid. Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- 12-column grid at ≥1024px, max content width 1280px, 32px gutters; 4 columns and 20px gutters at 390px.
- Panels are separated by hairlines rather than cards floating on a background. Depth comes from one
  soft top highlight and tone steps, not drop shadows.
- Radius: 2px on data, 6px on controls, 10px on the search and popovers.
- 390px is designed, not shrunk: the dossier's section index becomes a horizontal
  scroller, the key figures become a 2-up grid, the readings rail moves directly after the
  figures it explains, and every touch target is at least 44px.

## Motion

- Transform and opacity only. One easing (`cubic-bezier(.2,.8,.2,1)`), three durations:
  120ms (press), 220ms (state), 420ms (entrance).
- Entrances are a 12px rise with fade, staggered 60ms, only on first paint of a view. The front-page headline, dateline and lede are never animated: they are the largest paint and must be visible in the first frame.
- Front page ↔ dossier uses the View Transitions API where supported (the masthead search
  morphs, the content cross-fades). Without support, the swap is instant.
- Nothing auto-scrolls or loops except a loading indicator, and that stops under
  `prefers-reduced-motion`, which also removes all entrance and transition movement.
- Motion never delays input: content is interactive from the first frame.

## States

- **Loading**: a skeleton in the shape of the dossier plus the four real steps the server runs.
- **Empty**: says what is missing and why, in one sentence, and what still works.
- **Error**: says what failed, whether retrying helps, and offers the retry only when it can.
- **Missing data**: labelled "Not reported", never zero, never hidden.

## Rules

- Every number has a source and a time within one glance.
- No emoji, no gradient text, no glow, no glassmorphism, no stock imagery.
- The trend is a described lean with its record beside it, never advice to buy or sell. No wallet or trading features.
- Print produces a clean black-on-white dossier with sources and timestamps.

## Logo

An "M" whose last stroke turns into an upward arrow, in dark ink on an ice-blue gradient badge, with a monoline
wordmark drawn as paths (no font dependency, identical at every size). The mark stays legible at 16px.
Files: `public/moving-mark.svg`, `moving-logo-clean.svg`, `moving-favicon.svg`, plus rendered PNG/JPG for the
favicon, token logo and the X banner. In the app the lockup is inline SVG (`components/Logo.tsx`) so the
wordmark follows the theme.

## Trend, levels and alerts

The dossier's second section is the trend: a direction, a score from -100 to +100, the four inputs it is made
of, the levels that would prove it wrong, and a walk-forward test of the same rule on the same asset. It is the
site's one opinion, so it is the one claim that always ships with its own track record. Rules:

- The score at day i sees only candles up to day i (tested), so the backtest cannot peek.
- The comparison is always "calling every single day this direction", never a coin flip.
- Fewer than eight independent 7-day windows is called out as too few to lean on.
- If the venue's price does not match the quote, or history is short or stale, no trend is produced at all.
- Alerts are price levels stored in the browser and checked while a tab is open; the page says so.
- Share links (`/s/SYMBOL`) carry a generated 1200x630 card built from the same resolver, engine and history
  gate as the dossier.

## Second edition

- **Front page.** The hero's right half carries the lead: the most active coins. The scatter is paired with the calm and wild ends of the resilience ranking.
- **Dossier.** The price sits in the header. Under it, one row holds every reading (today's reading, its size next to a normal day, trend, resilience), each linking to its section. Order: reading and figures, price, trend, resilience, evidence, signals, sources, questions.
- **Section heads** are set in the display serif at 32px, so a long page can be scanned.
- **Phones** get a fixed bottom bar: Home, Market, Compare, Watchlist.
- **Charts** are drawn in CSS pixels, so axis text is 12px at every width. A chart label may not cover another coin's dot, and a score is printed under its marker.
- **Resilience** uses no positive or negative colour. Calm is not good news and wild is not bad news.
