# ADR 0062: Webull-style layout and Midnight palette

- Status: accepted (Khaled, 2026-12-01: "what i care about mostly is the UI. I'd like the UI to look similar", with
  16 screenshots of Webull's iPad app on CRWV)
- Date: 2026-12-01
- Changes: the default dark theme (ADR 0060), the shell's navigation on touch screens (ADR 0055) and the Study
  company page (ADR 0059).

## Context

Marsad already holds most of what Webull's company page shows (analysts, financials, earnings, technicals,
ownership, filings, dividends). Khaled cares about the presentation. Webull's iPad layout keeps context: the
watchlist, the company page and the quote are on screen together, and only the centre changes. The page itself is
two levels of tabs over one long scroll of sections.

## Decision

### Palette (measured, not guessed)

The default theme ("Navy dark", stored as `dark`) takes the colours measured from the screenshots:

- canvas `#0f1629`, cards `#171e32`, raised rows and pills `#1d2438`, panel dividers `#0d1222`;
- text `#fafbff`, secondary text `#b8bdd1`;
- the floating bar `#262d40`;
- the accent (selected tabs, chips and rows, shown as accent text on its own tint, as Webull does) `#64a2ff`, a little
  lighter than Webull's `#3c88f7` so the text passes WCAG AA on its tint (4.5:1, tested).

Marsad keeps its own up and down colours: blue up (`#5cc8ff`, a cyan-blue so it never reads as the blue of a
selected tab) and orange down, always with a sign and an arrow. Webull's green and pink are not used, because
CLAUDE.md fixes blue and orange for colour-blind safety. This is an open decision for Khaled.

### Cards and controls

- Cards and tiles lose their borders: 16 px radius, 16 px padding, 17 px section titles.
- Header tabs are free-standing pills: the selected one on the raised colour with accent text.
- Segmented controls are rounded tracks.
- Every selected state (chips, filters, current rows) is accent text on the accent tint instead of a white fill.

### Navigation on touch screens

On touch screens (Khaled's iPad) and phones the side menu is replaced by a floating tab bar centred at the bottom:
Watch, Markets, Study, Alerts and Menu. Menu opens the full menu as a drawer. A mouse keeps the side menu. The top
bar keeps the session and freshness chips, because silence must never look like calm.

### The company page

At 1100 px and wider the page has three columns:

1. **Watchlist rail:** each watchlist ticker with its name, price and day change. The price is the delayed quote
   while it is current, else the last close. The open company is tinted and marked current.
2. **Centre:** a round badge with the ticker's letters, the ticker, the company name, the Shariah aid status and
   the search. Then the top tabs, Chart, News, Analysis and Company, with a bold selected tab and a caret. Under
   each, its views as pills:
   - Chart: the chart;
   - News: News, Filings;
   - Analysis: Analysts, Earnings, Technicals;
   - Company: Overview, Financials, Dividends, Ownership, Shariah aid.
3. **Quote rail:** the delayed price while current (with core's label and the ET time), else the last close with
   its date. Then the last completed session's open, high, low, previous close, volume and 20-session average
   volume, labelled with that session's date, and the 52-week range from core's bar summary.

Narrower screens show one column: the price under the header and the recently viewed companies as a row of chips.
The ticker strip is hidden only where the rails carry the same information. The page opens on the Chart tab (a new
storage key, `marsad.study.section.v2`). Old `?view=` links still open their view, now inside its tab.

## What is not copied

The study of the screenshots found faults Marsad must not repeat:

- ownership categories adding up to 119.78%;
- a "−200.00% in 1M" change in a share of ownership;
- price-target percentages computed from a stale price (51.78 while 51.68 is shown);
- a P/E on the previous close, not labelled;
- SEC filings shown under "Dividends";
- unrendered Markdown in AI text;
- year-on-year percentages on negative bases.

Nor is Webull's buy, sell and target framing (the "Buy" gauge, the price-target fan, "2 Bullish / 2 Bearish"
counts) copied, or a flashing last digit, which would imply live prices.

## Consequences

- On the iPad, Marsad looks and moves like Webull's company page, with every Marsad number keeping its source,
  as-of time and freshness label.
- Pages other than Study keep their layouts and take the new palette, cards and tab bar.
- End-to-end tests that used the side menu on the iPad project now use the tab bar or its Menu drawer.
- Still to do: Webull's chart-with-values pattern for Financials (each bar's value printed under it, with a range
  slider), an EPS actual-against-estimate chart and a rank column for Peers.

## Addendum: design reviews (2026-12-01)

A design reviewer compared each build with Khaled's Webull screenshots. The scores were 6/10, 7/10 and then 8/10;
at 8 the reviewer judged that a Webull iPad user would call it similar. The fixes between rounds:

- flat sections with 20 px titles;
- the search as an icon;
- a single-column Overview with full-width label and value rows;
- a bordered chart frame;
- each bar's value printed under it;
- snapshot tiles in one row whose text wraps instead of overflowing;
- the footer kept clear of the tab bar.

Left open:

- the Technicals view's "bullish" and "bearish" readings, which are existing Marsad content and a decision for
  Khaled;
- the chart's "Resistance" word stays at the band's start, as the day-trader review placed it (ADR 0061);
- the TradingView mark stays in the chart: its licence requires the attribution, and the production CSP pins the
  logo's exact style (ADR 0002).

Done after the third review: the Piotroski detail is one row ("The 9 tests, each with its figures") that opens the
tests, with the score kept in the section's title row.

## Addendum: Khaled's decisions (2026-12-01)

- The live UI looks similar enough to Webull on his iPad: done as built.
- Up and down stay blue and orange, with a sign and an arrow.
- The Technicals view keeps its "bullish" and "bearish" readings and their count.
