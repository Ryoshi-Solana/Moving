# MOVING design direction: "The Answer"

## Concept

MOVING answers one question: why is this coin moving? The answer is the interface. Open the site and the six
largest moves are already explained, each on its own tile: how much, in plain words why, and the line it drew.
Nothing asks the reader to learn a layout first.

One rule decides every tile: **a number large enough to read across a room, one sentence, then the chart.**
Method, sources and limits stay one tap away, never missing and never in front.

This replaces "The Briefing" (serif headlines, monospace figures, hairline rules), which was careful but quiet.

## Pages

| Where | What it is for |
| --- | --- |
| Masthead | Brand, search (Ctrl/Cmd K), Market, Compare, Watchlist, theme, Buy $MOVING. |
| Home | The question and the search; six explained moves; fear and greed, alt season and funding; the market today, most active, moving on their own; price against volume and the screens; watchlist; method. |
| Dossier (`/?q=`) | Why (the move, its chart, what the checks found), four answers at a glance, price and market split, trend, odds and resilience, figures, questions. Evidence, signal readings, sources and the trend's track record are folded, and open for print, links and the palette. |
| Market (`/market`) | The trend rule on 12 large coins, side changes, own moves, calm to wild. |
| Compare (`/compare?a=&b=&c=&d=`) | Two to four coins on the same rows, differences in measurement first. |
| Methodology (`/methodology`) | Inputs, weights, thresholds and the record, including what did not work. |

## Type

- One family, **Geist**. Weight does the work a second typeface used to do.
- Headlines and lead figures: 700, tracking about -0.04em. Text 400 to 600.
- Figures in columns use tabular numerals; a figure standing alone uses its natural spacing.
- Scale (px): 12, 13, 14, 16, 18, 24, 32, 44, 52, 60, 76, 88, 132. Nothing smaller than 12.
- No uppercase labels.

## Colour

Three tones: navy, ice blue, coral. Ice blue is up and interactive, coral is down. Tokens are RGB channels in
`app/globals.css`, one set per theme; charts read the same variables (`lib/chart-colors.ts`).

| Token | Dark | Light |
| --- | --- | --- |
| canvas | `9 17 31` | `233 240 249` |
| surface (tile) | `19 32 58` | `255 255 255` |
| raised (cell in a tile) | `28 44 76` | `241 246 252` |
| overlay | `38 57 95` | `221 231 245` |
| ink-2 | `184 199 221` | see `globals.css` |
| ink-3 | `158 175 203` | `78 93 121` |
| negative | `255 146 124` | `172 50 25` |

- **Solid tiles** (`tile-up`, `tile-down`) are filled with the direction itself. At most a few per view, and only
  where the direction is the point. `tile-paper` is the inverse of the theme and closes the front-page grid.
  Each remaps the text tokens, so anything placed on it stays readable.
- Computed contrast: every text token on every surface is at least 5.1:1, text on solid tiles at least 6.5:1.
- Resilience uses no direction colour. Calm is not good news and wild is not bad news.

## Layout

- 12 columns at 1024px and up, 1280px content width. Gaps between tiles are 12px on phones, 16px above.
- Tiles are filled and rounded (24px, 28px from 640px) with no border or shadow. Rows inside a tile may use one
  hairline between them.
- Controls are pills, 44px or taller to touch.
- 390px is designed, not shrunk: tiles stack in reading order, two short answers share a row, and a bottom bar
  holds Home, Market, Compare and Watchlist.

## Motion

- Transform and opacity, one easing (`cubic-bezier(.2,.8,.2,1)`), 120 / 220 / 420ms.
- The headline is never animated: it is the largest paint. Nothing loops except a loading state.
- `prefers-reduced-motion` removes all of it.

## States

- **Loading**: tiles in the shape of what is coming, so nothing jumps.
- **Empty**: what is missing and why, in one sentence.
- **Error**: what failed, whether retrying helps, and a retry only when it can.
- **Missing data**: "Not reported", never zero, never hidden.

## Rules

- Every number has a source and a time nearby. A match in time is never written as proof of a cause.
- No emoji, gradient text, glow, glass or stock imagery.
- The trend is a described lean with its record beside it, never advice to buy or sell.
- A chart label may not cover another coin's dot, and a score is printed under its marker.
- Print gives a black-on-white dossier with sources and timestamps.

## Logo

An "M" whose last stroke turns into an upward arrow, in dark ink on an ice-blue gradient badge, with a monoline
wordmark drawn as paths (no font dependency, identical at every size). The mark stays legible at 16px.
Files: `public/moving-mark.svg`, `moving-logo-clean.svg`, `moving-favicon.svg`, plus rendered PNG/JPG for the
favicon, token logo and the X banner. In the app the lockup is inline SVG (`components/Logo.tsx`) so the
wordmark follows the theme.

## Trend, levels and alerts

The dossier's trend section holds a direction, a score from -100 to +100, the four inputs it is made
of, the levels that would prove it wrong, and a walk-forward test of the same rule on the same asset. It is the
site's one opinion, so it is the one claim that always ships with its own track record. Rules:

- The score at day i sees only candles up to day i (tested), so the backtest cannot peek.
- The comparison is always "calling every single day this direction", never a coin flip.
- Fewer than eight independent 7-day windows is called out as too few to lean on.
- If the venue's price does not match the quote, or history is short or stale, no trend is produced at all.
- Alerts are price levels stored in the browser and checked while a tab is open; the page says so.
- Share links (`/s/SYMBOL`) carry a generated 1200x630 card built from the same resolver, engine and history
  gate as the dossier.
