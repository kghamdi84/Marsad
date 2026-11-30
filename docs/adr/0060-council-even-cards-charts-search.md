# ADR 0060: Council verdict on even cards, detail pages, themes, chart levels and indicators, and search prices

- Status: accepted (Khaled, 2026-11-30: "check with the council then apply the verdict"; the second request was
  added to the same job)
- Date: 2026-11-30

## Context

Khaled asked for two things on 2026-11-30.

1. A black or grey dark option; even, aligned cards with no wasted space; summarized cards (the most significant
   information on top, details expanded or on a new, well designed page with current charts where useful).
2. A clear, distinct drawing of support and resistance; the indicators that can sit on every ticker chart; search
   that shows the current price for any ticker or ETF while typing.

Six members ruled independently in two rounds:

- information architect
- visual and systems designer
- swing trader
- long-term income investor
- data integrity and accessibility auditor
- software architect

Their screens of production showed why the rows are uneven. Each Regime card shows its full detail inline (5 to 7 check
rows, prose, tables), so a row is as tall as its longest card. The Quality table was crammed into 380 px with
three-line names and a sideways scroll. Three summaries also read calmer than the data:

- Capitulation said "Off, 0 of 4 met" while 3 of its 4 inputs had no data.
- Fear and Greed showed "3, Extreme fear" in large type with 2 of 7 components for the day.
- Highest impact said "Nothing high impact" without saying whether its feed was current.

## Decision

### 1. Themes

- Four themes: Navy dark (default, stored as `dark`), Black (true black, for OLED), Graphite (neutral grey) and
  Daylight.
- The dark themes keep the meaning colours: blue up, orange down, warn and crit.
- Settings > Display holds a four-way choice. The menu and palette switch flips between Daylight and the dark theme
  chosen last (`lastDark`, kept on the device).
- The phone status bar colour follows each theme.
- `theme-contrast.test.ts` reads `styles.css` and requires the following on every ground:
  - text and status colours at least 4.5:1;
  - status text on its own soft pill at least 4.5:1;
  - control borders and the focus ring at least 3:1.
- The test found four failures in the existing themes, now fixed:
  - Navy: crit text on its pill was 4.20:1 (crit is now #ff8a8d).
  - Navy: up text on its pill was 4.49:1 (the soft fill is now 14%).
  - Navy: control borders were 2.6:1 (line-strong is now 55%).
  - Daylight: control borders were 1.8:1 (line-strong is now #7d89a1).

### 2. Even cards: the grid rule

- **Height:** equal height comes from layout, never from clipping.
  - `CardGrid` stretches each row (`items-stretch`), and each card is a column with its footer pinned to the bottom.
  - No fixed pixel heights, no scroll inside a card, no `dense` packing (it breaks reading and focus order).
- **Size classes:** 1x (one column) and 2x (two columns, for tables and comparisons). The 2x span is gated by a
  container query, so it never creates an extra column on a phone.
- **Columns:** 3 on wide screens, 2 on iPad, 1 on phones. On one column, cards take their natural height.
- **Content budget:** evenness comes from moving detail out of the grid, not from trimming. A summary card holds at
  most 5 rows.
- **No inline expand in a grid card:** it grows every card in the row and brings the gaps back. Short rule text goes
  in the existing "About this data" popover.

### 3. The summary card (`SummaryCard`)

From top to bottom:

1. Title, and a freshness or state chip in words.
2. One headline figure or state. When coverage is partial, the coverage is part of the headline (for example "3,
   Extreme fear, 2 of 7 components").
3. One line of why.
4. A warning line whenever an input is unavailable or stale, under 30 cases, or affected by a disclosure lag.
5. At most 5 rows.
6. A footer: source and as-of at the start, "More details" (44 points) at the end.

Rules:

- `status` and `asOf` are required props, so a card cannot compile without its provenance.
- Warnings, coverage counts, freshness labels and "Insufficient history (n of 30)" are never behind a tap and never
  clamped.
- A card whose inputs are missing says "Incomplete" or "Data unavailable", never a calm state. For example,
  Capitulation reads "Incomplete, 3 of 4 inputs unavailable".
- A required bear case stays visible, shortened to one line, with the full text on the detail page.

### 4. Detail pages

- "More details" opens a page, or a view that already exists (Markets movers, sectors and calendar; the Portfolio and
  Status views; Study).
- New pages: `/markets/regime/$card`, with these cards:
  - recession
  - fear-greed
  - capitulation
  - event-study
  - breadth
  - rotation
  - geopolitics
  - quality
  - volatility
  - uncertainty
  - credit
- Each page is a lazy chunk and reads the same queries as the grid.
- An unknown card goes back to the grid. Back returns to `/markets?view=regime#<card>`, and focus goes to the
  page's heading.
- Page structure:
  1. back link and the page title;
  2. the card's provenance (source, as-of, formula version, from the same payload);
  3. a strip of headline tiles;
  4. a full-width chart where stored history exists;
  5. a full-width table, which is also the chart's text alternative;
  6. method and sources, and the bear case.
- Charts use stored data only: FRED series with thresholds, breadth history, Fear and Greed history, VIX against
  VIX3M, credit spreads, the event-study intervals (drawn only where n is at least 30).

### 5. Support and resistance

- **Version.** `levels-2` keeps every `levels-1` rule: swing pivots with N = 5, a 1.5% cluster, at least 2 touches,
  at most 4 levels per side. It adds `low` and `high`, the cluster's lowest and highest pivot, so a level can be drawn
  as a zone. Known-answer tests pin both versions; `levels-1` stays for replay.
- **Zone.** Each level is a zone from `low` to `high`, from its first touch to the right edge, drawn behind the
  candles.
  - Support: a solid soft fill with solid edges.
  - Resistance: a diagonal hatch with dashed edges.
  - The word and the pattern carry the meaning; colour is the third signal.
- **Strength.** Strength shows as the touch count in words and as fill opacity in three steps (2, 3 to 4, 5 or more
  touches).
- **Pill.** Each zone has a pill at the end edge, for example "R1 · 3 touches · ▲ +4.2%". The pill on the nearest
  level on each side (S1 and R1) is bolder.
- **Caption and text list.** Every chart with levels carries the caption "Levels where price turned before. Not a
  forecast." Under the chart, a text list of the levels serves screen readers.
- **Where it shows:**
  - Study: all levels; S1 and R1 only on phones.
  - Quick look: the nearest level on each side.
  - Watch company overview: thin S1 and R1 zones, plus the line "Nearest support … (−x%), resistance … (+y%)".
  - Hover preview: none.
- **Rendering.** On Study, a Lightweight Charts series primitive; on the overview, SVG rectangles with a shared hatch
  pattern.
- **Missing data.** Fewer than 2 touches or too few bars draws nothing and says so.

### 6. Indicators

- **On every ticker chart (one shared preference):**
  - Volume, SMA 50, SMA 200, support and resistance: on by default.
  - Event markers.
- **On Study:**
  - EMA 20, Bollinger (20, 2), RSI 14, MACD (12, 26, 9) and ATR 14, with at most 2 lower panes.
  - ADX 14 and relative volume shown as readouts.
- **Line styles** differ without colour: SMA 50 solid, SMA 200 long dash, EMA 20 dotted.
- **Insufficient history.** When there is not enough history for a period, the chart says "Insufficient history (n of
  200)" rather than drawing a short line.
- **Left off the charts:**
  - VWAP: Marsad stores daily bars only, so it would be a wrong number.
  - Stochastic, Stochastic RSI, Williams %R, CCI, Ultimate Oscillator, ROC and Bull Bear Power: they repeat RSI and
    MACD. They stay as values in the Technicals view.

### 7. Search with current prices

- **Snapshot job.** The `massive-quotes` job also makes one whole-market snapshot request each run (the same endpoint
  with no ticker list; Stocks Starter, 15 minutes delayed). It upserts one narrow row per ticker into
  `market_quotes`: ticker, price, previous close, change, day volume, the vendor's trade time, fetched time, plan
  tier. There is no history; the table holds about 11,000 rows. The run time and row count go to `job_runs`.
- **Ticker directory.** A weekly job fills `market_tickers` from Massive reference tickers: ticker, name, type (stock
  or ETF and others), FIGI, CIK, active. This gives ETFs their names and identity by FIGI and CIK.
- **Search function.** `search_tickers(q)` returns names, type and the delayed price in one round trip. The browser
  never holds the Massive key, and there is no Edge Function and no vendor call per keystroke.
- **Labels.** Every price carries its label and time:
  - "Delayed 15 min · 10:42 ET" in session;
  - "Market closed, last value 16:00 ET" otherwise;
  - "Stale" when its trade time is old for the session.
- **Missing or suspect prices.** A missing row reads "Price unavailable", never 0 or a blank. A day move above 25%
  shows "check" (the bad-print guard). Never the word "Live".
- **Licence.** Showing Massive prices to friends may count as redistribution under the Stocks Starter terms, so
  `market_quotes` is owner-only until Khaled checks the terms.

## Build order

Each batch is typechecked, tested, run through e2e and checked against the bundle budget.

1. Themes and the contrast test (done in this batch).
2. `CardGrid`, `SummaryCard` and the summary-contract test.
3. Search data (migration, job, function, directory job), then the search UI.
4. `levels-2`, then the zones on Study, Quick look and Watch.
5. The shared indicator preference and the Study panes.
6. The Regime cards as summaries, their detail pages and the three honesty fixes.
7. The Markets overview, Portfolio, Status and Watch, with Highest impact shrinking to one line when empty and
   saying how current its feed is.

## Consequences

The grid reads evenly because each card holds its summary, and its detail has a page built for it. Warnings never
move behind a tap. Search answers "what is it trading at" for any listed ticker or ETF on the plan already paid for,
always labelled as delayed. The work is large, so it ships in the batches above.

## Addendum, 2026-11-30: closing the gaps

Khaled asked to complete every pending redesign phase. An audit of this ADR against the code found three items
not yet built; they are now built:

- **Relative volume** (section 6): Study's readouts add "Relative volume: 1.40x the 20-session average" from core's
  `rvol` (the last volume over the 20 sessions before it), or "insufficient history".
- **Insufficient history** (section 6): when SMA 50, SMA 200 or EMA 20 is on and fewer bars are stored than its
  period, Study says "SMA 200: insufficient history (150 of 200)" in the warning colour, and the Watch overview
  says the same under its chart, instead of leaving the line silently missing.
- **Detail page structure** (section 4): each Regime detail page now opens with the card's summary (headline,
  coverage warning, source and as-of), then the history chart, then the full card. On the detail page the summary
  drops its "More details" link, takes `-summary` ids and is named "<title> summary" for screen readers, so it
  never clashes with the full card below it (`SummaryOnDetail` context in `ui/SummaryCard.tsx`).

Checked and already in place: the levels caption and text list, S1 and R1 only on phones, the overview's shared
hatch pattern, the event study's 90% interval bars (drawn inside the event-study card), the search labels, and
Highest impact's one-line empty state. Everything else open on the checklist needs a paid plan (Supabase Pro,
Massive options or real-time data).
