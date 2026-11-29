# ADR 0058: Arabic card titles and view switches

## Status

Accepted, 2026-11-29.

## Context

The home redesign handoff scopes Arabic to "the shell, menu, titles and messages; company names and headlines stay
as published". The shell, the menu, page titles and the Watch panels were in Arabic; card titles and the view
switches on every other page were still English. The page strings are about 4,500 lines read directly by
components, so a full Arabic mirror of card bodies is a much larger change and outside the handoff's scope.

## Decision

- `strings/titlesAr.ts` holds Arabic for every card and section title and every view-switch and tab label, keyed by
  the exact English text (about 220 entries). Form names (10-K, 13F, 8-K), tickers, vendor names (Massive, Tauric,
  Piotroski) and Sahm stay as written.
- `useTitle()` and `<Tr text=…/>` (`lib/display.tsx`) return the Arabic text when the display language is Arabic and
  the title is known, otherwise the English text unchanged. They draw the shared `Card` title, the Study panel
  title, the hand-built card headings, `Segmented`, `Tabs`, the Journal tabs and the research toggles.
- Terms follow the menu's existing Arabic (النظام السوقي for Regime, السجل for Journal, الفرز for Screener) and
  common Arabic financial usage (المراكز المكشوفة for short interest, التداول دون حق التوزيع for ex-dividend).

## Consequences

In Arabic every page reads with Arabic titles and switches; card bodies, numbers and company text stay in English
as the handoff says. A new English title without an Arabic entry shows in English until one is added. Accessible
names follow the visible text in both languages.
