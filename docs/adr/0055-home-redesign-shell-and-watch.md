# ADR 0055: Home redesign, shell and Watch (Claude Design handoff, 2026-11-28)

## Status

Accepted. Phases A (shell) and B (Watch) built; the other pages keep their v2 layout inside the new shell until
phases C to E restyle them.

## Context

Khaled approved the "Marsad home" handoff from Claude Design: a left menu, a top bar with the session and the price
freshness, a ticker strip, and a Watch home that puts the company overview, the highest-impact items, the latest
news and a market feed above the fold. The handoff is a design reference (an HTML prototype with sample data); it is
rebuilt in the existing stack and never imported.

## Decision

**Shell** (`components/Shell.tsx`, `components/shell/`).

- Left menu: 220 px expanded, 56 px as icons (tooltips name the item and its shortcut), remembered in
  `marsad-home.menu`; forced to icons under 1200 px and a drawer from a top-left button under 700 px. No top
  navigation and no bottom tab bar. Order: Watch, Markets, Portfolio, Screener, Study, Journal, Lab, Alerts, Regime
  (the Markets regime view), Ask; Status and Settings pinned at the bottom with the theme, the language and collapse.
- Top bar: the search opens the command palette (`/`, Cmd+K); the density switch (compact 28 px, comfortable 36 px
  rows, `marsad-home.density`, hidden on touch where 44 px is automatic); the session chip (Pre, Open, After,
  Closed, a note, ET and Riyadh; it opens the market sheet); the price freshness chip; a warning pill naming stale
  sources (kept from v2 so a silent feed never looks calm); the alerts bell with the count of the last 24 hours.
- Ticker strip: SPY, QQQ, IWM, DIA, VIX, 10Y, WTI, GLD, USD, then the watchlist; static, scrolls sideways; each
  cell shows the newest stored value, its signed change and a 40×14 sparkline, or "Data unavailable".
- Freshness is judged by core's `evaluateFreshness`. Prices are Massive daily bars today, so the chip reads
  "End of day, DATE" or "Stale, AGE" and is drawn neutral or yellow; never "Live". A label without a date is
  always given its as-of date.
- Shortcuts: `/` and Cmd+K, `g` then a letter (w m p f s j l a r k u e), `[`. They yield to text fields and to an
  open modal.
- Request budget: pages other than Watch read the strip in three requests (`loadStrip`); Watch shares its full
  read. Measured: Watch 32 REST requests, Portfolio 18 (`e2e/requests.spec.ts`).

**Watch** (`routes/Watch.tsx`, `components/home/`, `lib/home.ts`).

- Company overview, Highest impact and Latest news side by side from 900 px of content width; the market feed is a
  320 px right column from 1150 px and docked under the strip below that. Panels reorder (drag or arrow keys),
  collapse to a 44 px rail, and the overview's share resizes from 1 to 3 parts; remembered in
  `marsad-home.layout`. The selected ticker is remembered in `marsad-home.sel`.
- Highest impact is `impact-1` (`packages/core/src/impact.ts`, exported as `rankWatchImpact`): halts, 8-Ks by item
  materiality, periodic reports, moves confirmed by volume (5% on 2× average High, 3% on 1.5× Medium) and results
  due within 7 days, since the last close, one row per ticker and kind, top five. Thresholds are Marsad defaults and
  versioned with the formula.
- Latest news is core's `clusterNews` with source tiers and opinion labels. The market feed lists filings, halts
  (and their resumption), alerts, news and moves of 3% or more from the last two days, with filters and a Pause
  queue that counts what arrived.
- Hovering a ticker chip with a mouse for 350 ms opens a small preview (last stored close, change, 20-session
  sparkline, as-of date) read from bars already in the query cache, so it costs no request; touch and keyboard
  open quick look with the chip.
- The cards Watch had before (today's cockpit, watchlist, news and filings, calendar, dividends, sectors, movers,
  gaps) stay below the fold, so nothing was removed.

## Not done yet (honest scope)

- Intraday prices. Massive Stocks Starter (15-minute delayed) is bought, but no job stores intraday quotes yet, so
  the 1D chart range says so and prices are end of day. A Massive snapshot step in the existing 5-minute quotes
  workflow is the planned source; until then nothing is labelled delayed or live.
- Phases C to E (the PageView and PageCard restyle of the other pages).

## Consequences

Every route renders inside the new shell in both themes and in Arabic (right to left). The e2e suite covers the
menu, shortcuts, palette, drawer, the strip and the Watch panels; unit tests cover impact-1, the strip model, the
layout model and the feed model.
