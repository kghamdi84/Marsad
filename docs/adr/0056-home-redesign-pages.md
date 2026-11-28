# ADR 0056: Home redesign, the other pages (phases C to E)

## Status

Accepted, 2026-11-28. Follows ADR 0055 (shell and Watch).

## Context

The handoff gives every page other than Watch one layout: a 20 px heading with a subtitle, optional page tabs, then
cards in an auto-fit grid of 380 px columns. Each card has a 36 px title bar with a line under it, 13 px titles, a
note or control on the end side, 12 px padding and an 8 px radius; tiles are 11 px labels over 14 px values. The
pages already hold the right content (v2 redesign and later batches), so this phase changes their look, not what they
show.

## Decision

- The shared pieces carry the change, so all 11 pages move at once: `PageHeader` (20/600 heading, 13 px subtitle),
  `Card` (the PageCard title bar and body), `cardClass` (8 px radius, 12 px padding) for the cards built by hand,
  `Tile`, the view switch (`Segmented`), `Tabs` and the Journal and research tab rows (28 px controls on a mouse,
  44 px on touch, as the handoff's density rule says).
- Hand-built card titles use the same 13 px style, and the hand-built tiles and surface cards use the same radius and
  padding, so no page mixes the old and new card.
- Portfolio's Analysis and Income views put their two cards side by side in the 380 px grid when there is room.
- Touch targets stay 44 px on coarse pointers everywhere (CLAUDE.md); text inputs keep 16 px so iPad Safari does not
  zoom on focus.
- No numbers, labels or data sources change. Nothing reads "Live".

## Consequences

Every page reads as one product with Watch. Pages keep their existing sections and switches, so links with `?view=`
still work. A later pass can move each page's switch into its header (the handoff's place for page tabs) once the
switches are reviewed page by page.
