# ADR 0057: Delayed quotes from the Massive stocks snapshot

## Status

Accepted, 2026-11-29.

## Context

Khaled bought Massive Stocks Starter (15-minute delayed) on 2026-11-28, and the home redesign (ADR 0055) assumes
delayed prices. Until now every price on screen was the newest stored daily close, so during the session the strip
and the company overview showed yesterday's close. The repository is public, so GitHub Actions minutes on standard
runners cost nothing, and the plan has no call limit: a 5-minute poll is free.

A real response was recorded first (record-fixtures runs 46206317647 and 46206463446, saved as
`fixtures/massive/snapshot-stocks-2026-11-27.json`) after the 2026-11-27 early close:

- The plan sends no `lastTrade` and no `lastQuote`; each ticker has `day`, `min`, `prevDay`, `todaysChange`,
  `todaysChangePerc` and `updated` (nanoseconds).
- `day` equals the official daily bar for every ticker (open, high, low, close, volume and VWAP, compared with the
  daily aggregate recorded in the same run). `min` and `updated` follow after-hours trading (`updated` was 22:00 UTC,
  17:00 ET, four hours after the 13:00 ET close; SPY's last minute high was above the day's high).
- `todaysChange` mixes the two: NVDA's 0.5 is the after-hours minute price minus the previous close, SPY's 11.62 is
  the day close minus it.

## Decision

- **Price**: `day.c`; the change is computed by Marsad from `day.c` and `prevDay.c`, never copied from
  `todaysChange`. A ticker without a positive day close (a cleared snapshot before the first trade) is left out.
- **Time**: `updated`, converted with `toIsoUtc`. When it is later than the session's regular close the quote is
  stamped at the close (`stampAtClose`), because the price is the close, not an after-hours price.
- **Job** `massive-quotes` (`.github/workflows/massive-quotes.yml`, Supabase Cron `gh-massive-quotes`): every 5
  minutes from 13:00 to 21:59 UTC on weekdays; it calls only in the regular session and 15 minutes after the close,
  one request per 100 tickers (strip funds, the starting list, saved watchlists, open holdings). Rows go to
  `price_quotes` with source `massive` and plan tier `delayed`; the run is recorded in `job_runs` and the
  `massive_quotes` source in `source_status`. Health watches it in the regular session only (30 minutes of silence)
  and pauses no rule: the quotes are display only. Daily bars stay the source of record for indicators, rules,
  backtests and alerts.
- **Freshness**: core's `evaluateFreshness` with plan tier `delayed` and a new optional `pollIntervalSeconds`
  (300): the allowed age is the larger of the session limit and two poll intervals, plus the 15-minute delay, so one
  late poll reads "Delayed 15 min" and two missed polls read "Stale". After the bell it reads "Market closed, last
  value 16:00 ET". Never "Live".
- **Screens**: the ticker strip and the company overview show the delayed price over the stored close only while
  core calls it current and it is not older than the newest stored bar; otherwise the stored close stays, labelled
  "End of day". The freshness chip and the tooltips name the source and the label. A failed read of the quotes
  leaves the screens on the stored close.

## Consequences

During the session the strip, the freshness chip and the company overview move every 5 minutes with 15-minute
delayed prices, labelled as such. The first live check is the first weekday session after merge (Monday
2026-11-30 from 14:30 UTC). The hover preview keeps the stored close (labelled "End of day").

## Addendum, 2026-11-30: the first live session

- From 09:45 ET the job ran every 5 minutes with status ok: 22 of 22 strip and watchlist tickers priced, and the
  whole-market run for search (ADR 0060) priced 9,658 tickers, the newest price stamped 15 minutes before the run.
- The runs at 09:30, 09:35 and 09:40 ET failed: with a 15-minute delay the snapshot holds no trade of the day until
  15 minutes after the open, so every day price was empty. That is the plan, not a fault. The jobs now skip in the
  first 15 minutes after the open (no call), and an empty snapshot up to 20 minutes after the open is recorded as
  skipped; later in the session an empty snapshot is still an error. Tests pin both.
- Still to check against the official daily bar after the close: one ticker's last delayed price and the day's
  close (the 2026-11-27 recording matched; ADR 0057 above). Now a nightly check (addendum 3).

## Addendum 2, 2026-11-30: strip prices owner-only

- Khaled, 2026-11-30: "make strip prices owner-only for now". Showing Massive Stocks Starter prices to members may
  count as redistribution under the plan terms, the reason `market_quotes` is owner-only (ADR 0060).
- Migration `20270114000000_price_quotes_owner_only.sql` replaces the member read policy on `price_quotes` with an
  owner read policy (`private.is_mfa() and private.is_app_owner()`). No rows change.
- Members keep the stored daily close on the strip, the freshness chip and the company overview, labelled "End of
  day": a failed or empty read of the quotes already falls back to it. The RLS test pins the new rule (a member
  reads 0 rows; checked failing without the migration).
- To reopen it: Khaled confirms the terms allow display to members, then a migration restores the member policy.

## Addendum 3, 2026-11-30: the nightly close check

- The nightly reconcile job (`reconcile-nightly`, 00:45 UTC, also run by hand) now compares SPY's stored delayed
  price in `price_quotes` (the strip) and in `market_quotes` (search) with Massive's official daily close for the
  same session, within the project's close tolerance (0.05%, at least 0.01).
- A copy whose session has not finished, or whose session is older than the 14 days of bars fetched, is named in
  the run's details (`quoteSkipped`) instead of compared. A difference beyond tolerance fails the run, which the
  Status page shows like any failed job.
- Why it matters: after the bell the strip keeps the delayed price next to the stored daily bar of the same
  session, so a delayed price that is not the close would sit beside the real close unnoticed.

### First run, 2026-11-30 (run 46515766297, 16:20 ET)

- **Result:** the check failed, correctly. Both stored copies of SPY (strip and search) differed from Massive's
  official 2026-11-30 close, 732.92, by 2.870 (allowed 0.3658). The two copies carry the same price, since one job
  writes both.
- **Cause:** the quotes job polled for only 15 minutes after the close, but the Stocks Starter snapshot runs 15
  minutes behind. The last run that wrote (16:10:39 ET) saw trades up to about 15:55 ET, when SPY traded near 735
  (minute closes 734.63 to 735.57 from 15:50 to 15:55 ET, Massive). SPY fell to 732.92 in the last minutes. The
  next run (16:15:17 ET) was outside the window and skipped, so the close never reached either table.
- **Why the label stayed honest:** that price kept its own time (about 15:55 ET, earlier than the close), so it was
  never stamped as the close. But after the bell the strip showed a price 0.4% away from the close for the whole
  evening.
- **Fix:** the quotes job now polls for 35 minutes after the close, the 15-minute delay plus four more polls. The
  first run that sees past 16:00 ET stores the day bar's close stamped at the close. The day bar ignores
  after-hours trades: the 2026-11-27 recording was updated at 17:00 ET and its `day.c` equalled the official close.
  A test pins the window: it runs at 16:10, 16:20 and 16:30 ET and skips at 16:40 ET. It failed against the old
  15-minute window.
- **Not changed:** the Tauric quote job keeps its 15-minute window, because Tauric's delay is not confirmed (ADR
  0041).
- **Confirmed (2026-12-02):**
  - On 1 Dec the quotes job wrote rows on every run from 21:10 to 21:30 UTC, including four after 16:15 ET, and
    skipped from 21:35 UTC (the window ends 35 minutes after the close).
  - The nightly run of 2 Dec at 00:45 UTC (run 46781514939) passed: 20 checks, with `quoteChecks` listing
    `strip 2026-12-01` and `search 2026-12-01`, and nothing under `quoteSkipped`.
  - Both stored SPY prices now match the official close within tolerance.
