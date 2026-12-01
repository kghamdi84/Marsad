/**
 * Delayed quotes from the Massive stocks snapshot (ADR 0057). Every 5 minutes in the regular session and for 15
 * minutes after the close, one request per 100 tickers (the strip's funds, the starting list, saved watchlists and
 * open holdings); outside that the run records skipped and calls nothing. Display only: daily bars stay the source
 * of record for indicators, rules, backtests and alerts.
 */
import {
  MASSIVE_SNAPSHOT_BATCH,
  STARTING_TICKERS,
  buildCalendar,
  evaluateFreshness,
  fetchStockSnapshots,
  lastRegularClose,
  runJob,
  sessionInfo,
  stampAtClose,
  worstState,
  type HttpClient,
  type JobRunRecord,
  type MassiveConfig,
  type SnapshotQuote,
  type UpcomingRow,
} from '@marsad/core';
import type { SourceStatusUpdate } from './store.js';

export interface MassiveQuotesStore {
  getHolidays(exchange: string): Promise<UpcomingRow[]>;
  getWatchlistTickers(): Promise<string[]>;
  getHoldingTickers(): Promise<string[]>;
  upsertQuotes(quotes: readonly SnapshotQuote[], fetchedAt: Date): Promise<number>;
  recordRun(run: JobRunRecord): Promise<void>;
  updateSourceStatus(update: SourceStatusUpdate): Promise<void>;
}

export interface MassiveQuotesDeps {
  http: HttpClient;
  cfg: MassiveConfig;
  store: MassiveQuotesStore;
  now: () => Date;
}

/** The strip's funds that are not on the starting list (QQQ, IWM, DIA and SPY are). */
export const STRIP_FUNDS = ['SPY', 'QQQ', 'IWM', 'DIA', 'GLD'] as const;
/** The plan's delay, and the minutes after the open in which an empty snapshot is expected (ADR 0057). */
const DELAY_MINUTES = 15;
/**
 * Polling continues this long after the close. The snapshot runs 15 minutes behind, so a run before 16:15 ET still
 * sees a pre-close price (seen live on 2026-11-30: the last run, at 16:10 ET, stored SPY at its 15:55 ET price, 2.87
 * from the official 732.92 close). The 20 minutes past the delay give the close four polls to arrive.
 */
const AFTER_CLOSE_MINUTES = DELAY_MINUTES + 20;
const WARMUP_MINUTES = 20;
/** The workflow's schedule: every 5 minutes. Freshness allows two missed polls (ADR 0057). */
export const QUOTE_POLL_SECONDS = 300;

/** Strip funds, the starting list, watchlists and holdings, without repeats, in that order. */
export function snapshotTickers(
  watchlists: readonly string[],
  holdings: readonly string[],
): string[] {
  return [...new Set([...STRIP_FUNDS, ...STARTING_TICKERS, ...watchlists, ...holdings])];
}

/**
 * When the delayed-quote jobs run (ADR 0057): in the regular session and for 35 minutes after the close. Outside
 * that, `skip` says why and nothing is called. `sessionClose` is the close a price is stamped at after the bell.
 */
export function quoteWindow(holidays: UpcomingRow[], at: Date) {
  const calendar = buildCalendar(holidays, 'NYSE');
  const info = sessionInfo(at, calendar);
  const close = lastRegularClose(at, calendar);
  const justClosed =
    close !== null &&
    at.getTime() >= close.getTime() &&
    at.getTime() - close.getTime() <= AFTER_CLOSE_MINUTES * 60_000;
  // Stocks Starter is 15 minutes delayed: until 15 minutes after the open the snapshot has no trade of the day, so
  // the run skips instead of failing (seen live on 2026-11-30: 09:30, 09:35 and 09:40 ET returned no price).
  const sinceOpen =
    info.state === 'regular' && info.regularOpen
      ? at.getTime() - info.regularOpen.getTime()
      : Number.POSITIVE_INFINITY;
  const skip =
    info.calendarCovered && info.state !== 'regular' && !justClosed
      ? `outside the regular session (${info.state})`
      : sinceOpen < DELAY_MINUTES * 60_000
        ? 'the 15-minute delay has not reached the open yet'
        : null;
  return {
    calendar,
    info,
    close,
    skip,
    sessionClose: info.state === 'regular' ? null : close,
    // A few minutes after that, an empty answer still means the first delayed trade has not arrived.
    warmingUp: sinceOpen < WARMUP_MINUTES * 60_000,
  };
}

export async function runMassiveQuotesJob(deps: MassiveQuotesDeps): Promise<JobRunRecord> {
  const { store, now, http, cfg } = deps;
  const run = await runJob(
    'massive-quotes',
    async () => {
      const at = now();
      const window = quoteWindow(await store.getHolidays('NYSE'), at);
      if (window.skip) return { rows: 0, skipped: window.skip };
      const { calendar, info, close } = window;
      const tickers = snapshotTickers(
        await store.getWatchlistTickers(),
        await store.getHoldingTickers(),
      );
      const quotes: SnapshotQuote[] = [];
      let latencyMs = 0;
      for (let i = 0; i < tickers.length; i += MASSIVE_SNAPSHOT_BATCH) {
        const r = await fetchStockSnapshots(
          http,
          cfg,
          tickers.slice(i, i + MASSIVE_SNAPSHOT_BATCH),
        );
        if (!r.ok) throw new Error(`Massive snapshot unavailable: ${r.display} (${r.kind})`);
        latencyMs += r.latencyMs;
        // After the bell the snapshot keeps updating with after-hours trades, but its price is the close.
        const sessionClose = info.state === 'regular' ? null : close;
        quotes.push(...(r.data.value ?? []).map((q) => stampAtClose(q, sessionClose)));
      }
      if (quotes.length === 0) {
        if (window.warmingUp)
          return { rows: 0, skipped: 'no delayed trade yet in the first minutes after the open' };
        throw new Error(`Massive returned no usable quote for ${tickers.length} tickers`);
      }
      const fetchedAt = at;
      const rows = await store.upsertQuotes(quotes, fetchedAt);
      const states = quotes.map(
        (q) =>
          evaluateFreshness({
            asOf: q.priceTime ? new Date(q.priceTime) : null,
            now: at,
            planTier: 'delayed',
            calendar,
            pollIntervalSeconds: QUOTE_POLL_SECONDS,
          }).state,
      );
      const got = new Set(quotes.map((q) => q.ticker));
      const missing = tickers.filter((t) => !got.has(t));
      await store.updateSourceStatus({
        source: 'massive_quotes',
        lastMessageAt: fetchedAt,
        latencyMs,
        planTier: 'delayed',
        state: worstState(states),
        note:
          `${quotes.length} of ${tickers.length} delayed quotes (Stocks Starter, 15 minutes; ADR 0057)` +
          (missing.length > 0 ? `; no price yet: ${missing.slice(0, 8).join(', ')}` : ''),
      });
      return { rows, details: { tickers: tickers.length, quotes: quotes.length, missing } };
    },
    () => now().getTime(),
  );
  await store.recordRun(run);
  return run;
}
