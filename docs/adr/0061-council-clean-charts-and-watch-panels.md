# ADR 0061: Council verdict on clean charts and the Watch panels

- Status: accepted (Khaled, 2026-11-30: "check with day traders experts and have them debate on what is important and
  how to make the charts indicators minimalistic and simple to understand"; then "market feed and latest news looks
  similar. check with the traders experts council on this and see what would they deem most important to keep and do
  that")
- Date: 2026-11-30
- Changes: ADR 0060 sections 5 (support and resistance drawing) and 6 (indicators on every chart), and the Watch
  panels of ADR 0055.

## Context

Khaled's screenshot of Study (NVDA, Daily, 3M) showed:

- 18 toggles above the chart;
- six hatched support and resistance zones with pills such as "R2 · 6 touches · ▲ +12.9%";
- Bollinger bands with in-plot labels;
- volume overlaid on the price pane;
- an ATR pane taking a third of the height;
- seven blocks of text under the chart;
- an empty quarter on the right.

The worst fault was found by reading it: the right axis carried eight level and indicator labels, so its real price
ticks were hidden. A careful reader took the window to span 140 to 185 when it spans 124.50 to 243.37: a 48% fall
read as a drift. The numbers themselves were checked against Massive and are correct. The presentation misled.

On Watch, Latest news and Market feed showed the same six Motley Fool opinion pieces, because the feed includes
every news item. Highest impact held one item in a tall, mostly empty panel. The feed's note still said "Prices are
end of day", which has been wrong since ADR 0057.

Four members ruled independently, then read each other's rulings and argued in a second round:

- an intraday momentum day trader (prop firm, US large caps);
- a swing trader and former sell-side technician;
- a charting product designer who also day trades;
- a trading coach and former risk manager.

## Decision: the chart

### Unanimous

- **The axis is a scale.** It shows real price ticks plus at most three permanent labels: the last close, R1 and S1.
  - No indicator, band, volume or other level writes to the axis: `lastValueVisible` and `priceLineVisible` are off
    and no title is drawn in the plot.
  - Line names and values move to a legend above the plot.
- **Levels never look like targets.** No arrow, no plus sign, no percentage and no pill on the chart.
  - The distance is written in the text as "9.2% above".
  - Touch counts move to Chart details.
- **Levels are drawn quietly.**
  - Each level is a 1 px outlined band (fill at most 0.08) with no hatch.
  - Resistance has a dashed edge and support a solid edge, so the shape and the word carry the meaning, with colour
    third.
  - A small in-pane word ("Resistance", "Support") sits at the band's start.
  - The default is the nearest level on each side. "All levels" shows up to four per side as outlines with no fill.
- **Volume gets its own short pane** (stretch 0.15 against the price pane's 1), with no axis value. Nothing overlays
  the price pane, and the candles keep their full height.
- **Lower panes.** None by default. RSI, MACD or ATR is on demand, one at a time. The price pane keeps at least 75%
  of the plot.
- **Events.** Earnings and splits are on by default. A split marker explains a gap that would otherwise read as a
  crash: it is the corporate-action guard. The other event types are on demand.
- **The right edge is pinned** (`fixRightEdge`, a small right offset). A "Reset view" button restores the chosen
  range.
- **Under the chart, three lines.**
  1. Close and how far it is from the 52-week high, with the typical daily range (ATR 14) in price and as a percent
     of the close.
  2. The trend, with the stretch from the 50- and 200-day averages, and volume against its 20-session average.
  3. The nearest resistance and support with their ranges and distances, in percent and in daily ranges (ATR
     multiples), and "Where price turned before, not a forecast."

  Everything else goes into one "Chart details" disclosure: all levels with touches, ADX, the method, the event
  legend, the marker list, the intraday note and the source. Insufficient-history warnings stay visible.

- **ADX** leaves the default text ("trending" reads like a signal) and stays in Chart details.

### Settled by vote or by the chair

- **R1 and S1 on the axis: yes** (three for, the swing trader against).
  - The level price is what a trader reads anyway.
  - The cap of three permanent labels keeps the ticks.
- **The window's high and low: two small labels by default** (two for, two against; chair's decision).
  - The value is marked above the highest bar and below the lowest, which is the usual platform pattern.
  - The deciding fact: on NVDA's own year of bars, levels-2 finds no support at all. The 124.50 low was a single
    pivot, and levels need two touches, so the one level every trader would mark first was missing.
  - The labels are a plain max and min of the visible bars, in core with known-answer tests, not a new levels version.
- **The text line uses the 52-week high**, because it is stable across range buttons and matches the Watch and quick
  look tiles. The window's extremes are on the chart itself.
- **One "Indicators" control** (chair's decision on a two-two split).
  - Presets Clean (the default) and Detailed sit at the top.
  - Grouped rows follow: Lines, Lower pane (one), Levels, Events.
  - Timeframe, range and Reset view stay outside it.
  - It replaces the 18 chips.
- **A new storage key** for the shared preference, so every device starts on Clean once.

## Decision: Watch

All four members agreed.

- **Two panels, no overlap**, where there were four.
  - **Events.** Highest impact folds into the market feed as up to three pinned rows ("Highest impact since the
    close").
    - Filings, halts, Marsad alerts and movers follow, newest first, up to 8 rows, then "Show more".
    - The filters are All, Filings, Halts, Alerts and Movers; the News filter goes.
    - Pause stays.
    - The note reads "Prices delayed 15 min. Filings and halts as published."
    - When nothing qualifies, the panel says so and names the state of its feeds, never a blank panel.
  - **News.** Clustered tier 1 and 2 headlines, newest first, 6 clusters.
    - Opinion and tier 3 or 4 pieces are hidden behind one row ("6 opinion and tier 3 pieces hidden. Show"). When
      shown, each stays labelled.
    - Opinion never counts toward impact and never raises an alert.
    - When no tier 1 or 2 item exists, the panel says so above the hidden row.
- **The reason** (coach and swing trader): six "Is SoFi Stock a Buy?" pieces in two panels frame each stock as a buy
  or no-buy choice, push the primary filing out of view, and make a trader feel informed through repetition rather
  than evidence. Marsad leaves that decision to Khaled.
- **Layout on wide screens.** The company overview on the start side and a column holding Events above News on the
  end side. Each panel takes its content's height up to a maximum, so a short panel never leaves a tall empty box.

## Consequences

The default chart answers three questions in five seconds:

- where the stock is against its range;
- how far the nearest turn is, in percent and in normal days of movement;
- whether volume is unusual.

Nothing on the chart reads as a target or a signal. Every indicator is still one tap away. Watch shows each item
once, primary sources first, and opinion only when asked for.

Dissent recorded:

- The swing trader would keep level prices off the axis.
- The day trader and the coach would leave the window's high and low to the axis and the text.

## Addendum: final review of the built result (2026-11-30)

The four members reviewed the live build as first-time viewers, using NVDA's real bars (before and after, desktop
and phone) and the Watch page. Each read the after chart correctly in five seconds:

- a downtrend about 26% below both averages;
- 38% under the 243.37 high;
- one resistance band near 170, about 1.6 daily ranges away;
- a wide 8.6% daily range.

Verdicts:

- **Study chart:** PASS from all four.
- **Watch:** FAIL from three, until the lower "News and filings" card stops leading with opinion.

Fixes from the review, all built:

- **News and filings (Watch):** only a tier 1 or 2 story that is not opinion can be the highlight or sit in the
  list. Opinion and tier 3 or 4 pieces wait behind one labelled row. With none, the card says "No tier 1 or 2 story
  since the last close, so no highlight."
- **No level on a side:** the line names the window's high or low with its distance. For example, "no repeated
  turning point below; the 3-month low 124.50 (20 Nov 2026) is 17.3% below (about 2.0 daily ranges)". The distance
  comes from core `distanceFromClose`, with known-answer tests.
- **The axis tag** for R1 or S1 is the band's edge nearest the close (170.31, not the midpoint 170.67), so it
  matches the text.
- **Line 2** states each average once: "25.6% below the 50-day average ($202.28) and 25.7% below the 200-day
  ($202.68)".
- **The freshness line** names its subject: "Daily bars up to date: last session 27 Nov 2026". It stays visible,
  since silence never looks like calm.
- **On phones,** the Indicators sheet is an overlay from the bottom (at most 55% of the screen, with Done), and the
  chart scrolls to the top so a toggle's effect is visible.
- **The Watch overview's** corner labels have a backing, so they never sit on the line.

### Confirmation round

After the fixes, all four members confirmed each of their points as fixed against new screenshots. **Study: PASS
from all four. Watch: PASS from all four.**

The hidden row now reads "Hide the 2 opinion and tier 3 or 4 pieces" when open (designer).

News in one place (momentum trader and coach, done in the same round):

- **Latest news** is the one place for news. It carries the realtime state ("Updating: new stories appear as they
  are stored") and a "New" tag on a story stored while the page is open. A vendor link that is not https is shown
  as text, never as a link (the guard the lower card had).
- **The lower card** is now "Filings ranked by impact". It keeps impact-1 ranking and "why it matters" for filings
  only, and its tab reads Filings.
- **What was given up:** impact scores are no longer shown for news items. Every news item is still labelled with
  its tier and, where it applies, as opinion.

### Final build and phone review

The four members reviewed the exact build that went live, at commit e80a35d, on desktop, iPad and a 390 by 844
phone.

- **Verdict:** Study and Watch PASS from all four, with nothing blocking.
- **What they read on Study in five seconds:**
  - NVDA fell from 243.37 to 150.49, about 26% under both averages;
  - resistance at 170.31, about 1.6 daily ranges above;
  - the 3-month low about 2 daily ranges below;
  - an 8.6% daily range;
  - nothing that prompts a trade.
- **Watch on the phone:** stale data and empty states are stated, every story appears once, and opinion stays
  collapsed.
- **Wording change:** three members asked to reword the hidden row. It now reads "1 opinion or lower-tier piece
  hidden. Show".

### Filings folded into Latest news (Khaled, 2026-11-30)

Khaled asked to fold the filings card into Latest news as well. Watch now has one place for news and filings:

- **Latest news** lists tier 1 and 2 stories and SEC filings together, newest first, up to 8 rows. Each row shows:
  - its source and tier (filings: SEC EDGAR, tier 1);
  - its age;
  - a "New" tag when it arrives while the page is open;
  - a link: to the document on SEC.gov for a filing, and to the article only when the link is https.

  Opinion and tier 3 or 4 pieces stay behind one row.

- **Events** keeps halts, Marsad alerts and movers, plus the top three Highest impact rows pinned. A filing pinned
  there is left out of Latest news (`newsFilings` in `lib/home.ts`, unit tested), so nothing appears twice. The
  tape's Filings filter goes with the filings.
- **The lower tabs** hold Calendar and Dividends only. The old "News and filings" card (`NewsCard.tsx`) is removed.
- **What was given up:** the per-item impact score and the "why it matters" line for news and filings outside the
  pinned top three. The pinned rows still say why (for example "8-K filed: Executive or director change").

The four members reviewed Watch after the fold, on desktop and phone. All four failed it on one contradiction: the
tape said "No events in the last two days" directly under a pinned 8-K. Fixed:

- The tape's empty line now reads "No halts, alerts or movers in the last two days".
- Its note now reads "Prices delayed 15 min. Halts as published."
- The cockpit names every filing it counts, up to three, so "2 Tier 1 filings" lists both.

After the fix, all four members confirmed each point as fixed against new desktop and phone screenshots. **Watch:
PASS from all four.**
