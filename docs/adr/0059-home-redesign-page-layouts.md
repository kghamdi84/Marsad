# ADR 0059: Home redesign, the page layouts

## Status

Accepted, 2026-11-29. Follows ADR 0056 (the card look on every page).

## Context

ADR 0056 gave every page the handoff's card look but kept each page's v2 structure: one section at a time behind a
switch under the heading. The handoff's page screenshots (03 to 13) lay the pages out differently: the page tabs sit at
the end of the header, and the first view of a page is a grid of cards that shows most of its content at once.

## Decision

- **Header tabs.** The view switch moves into the page header's end slot on Markets, Portfolio, Study, Journal, Alerts,
  Status and Settings. It wraps under the title when the row is too narrow (phones, iPad portrait). `TabList` and
  `TabPanel` are split out of `Tabs` so a tab row can sit in the header while its panel sits further down; Study and
  Journal use them with the same ids as before.
- **Overview first.** Markets, Portfolio, Status and Settings gain an Overview view, first and default, that shows the
  page as a grid of cards (`AutoGrid`, 380 px columns):
  - Markets: indexes and macro tiles (from the delayed snapshot, ADR 0057, else the stored close), the summary,
    sectors, movers, breadth and rates and spreads.
  - Portfolio: the summary card, the holdings table, then exposure and review side by side.
  - Status: the summary, every data source, then job runs, costs and caps, system alerts and latency.
  - Settings: every card. Each section is a `display: contents` wrapper, so its cards sit in the one grid and stay
    mounted (an unsaved edit survives a switch).
  - Every other view stays and keep their `?view=` URLs, so links from alerts, briefs and push still open them.
- **Regime** (the Markets regime view) drops its area switch: the label card, then every gauge and context card in the
  grid; a summary row scrolls to its card and moves focus there. The view carries the Regime title, as the menu item
  that opens it.
- **Study:** a Company card with the recently viewed companies as chips (the open one first, `aria-current`) and the
  search, then the chart, then the selected section.
- **Lab:** the stage counts in a titled card, the playbook list and the detail as two cards side by side.
- **Screener:** compact 28 px preset chips (44 px on touch), as the handoff's density rule says.
- No numbers, sources or calculations change. Nothing reads "Live".

## Consequences

The first screen of each page answers more without a tap, at the cost of longer pages; the switch narrows a page to
one section when that is all Khaled wants. Tests that assumed the old default view were updated to the new layout and
keep their data assertions. The entry chunk stays under its budget (343,188 of 361,904 bytes).
