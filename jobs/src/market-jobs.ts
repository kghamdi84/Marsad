/**
 * Search prices (ADR 0060): the whole-market delayed snapshot and the ticker directory.
 *
 * - `runMarketQuotesJob` runs after the curated quotes in the same 5-minute workflow, in the same window (the
 *   regular session and 15 minutes after the close). One request returns every US stock and ETF; each row is upserted
 *   into `market_quotes` (one row per ticker, no history). A ticker with no trade yet today keeps its stored row.
 * - `runDirectoryJob` runs daily with the reference data: names, types, CIK and FIGI of every active common stock,
 *   ETF and ADR into `market_tickers`, so search can name ETFs and match by identifier.
 *
 * Each writes its own `job_runs` row and source status, so a failure in one never hides the other.
 */
import {
  DIRECTORY_TYPES,
  evaluateFreshness,
  fetchMarketSnapshot,
  fetchTickerDirectory,
  runJob,
  stampAtClose,
  worstState,
  type DirectoryTicker,
  type HttpClient,
  type JobRunRecord,
  type MassiveConfig,
  type SnapshotQuote,
  type UpcomingRow,
} from '@marsad/core';
import { QUOTE_POLL_SECONDS, quoteWindow } from './massive-quotes-job.js';
import type { SourceStatusUpdate } from './store.js';

export interface MarketStore {
  getHolidays(exchange: string): Promise<UpcomingRow[]>;
  upsertMarketQuotes(quotes: readonly SnapshotQuote[], fetchedAt: Date): Promise<number>;
  upsertDirectory(rows: readonly DirectoryTicker[], seenAt: Date): Promise<number>;
  recordRun(run: JobRunRecord): Promise<void>;
  updateSourceStatus(update: SourceStatusUpdate): Promise<void>;
}

export interface MarketDeps {
  http: HttpClient;
  cfg: MassiveConfig;
  store: MarketStore;
  now: () => Date;
}

/** Fewer priced tickers than this in session means a partial or broken response, not a quiet market. */
export const MIN_MARKET_QUOTES = 1000;

export async function runMarketQuotesJob(deps: MarketDeps): Promise<JobRunRecord> {
  const { store, now, http, cfg } = deps;
  const run = await runJob(
    'massive-market-quotes',
    async () => {
      const at = now();
      const window = quoteWindow(await store.getHolidays('NYSE'), at);
      if (window.skip) return { rows: 0, skipped: window.skip };
      const r = await fetchMarketSnapshot(http, cfg);
      if (!r.ok) throw new Error(`Massive market snapshot unavailable: ${r.display} (${r.kind})`);
      const quotes = (r.data.value ?? []).map((q) => stampAtClose(q, window.sessionClose));
      if (quotes.length === 0 && window.warmingUp)
        return { rows: 0, skipped: 'no delayed trade yet in the first minutes after the open' };
      if (quotes.length < MIN_MARKET_QUOTES)
        throw new Error(
          `Massive market snapshot priced only ${quotes.length} tickers (expected at least ${MIN_MARKET_QUOTES})`,
        );
      const rows = await store.upsertMarketQuotes(quotes, at);
      const newest = quotes
        .map((q) => q.priceTime)
        .filter((t): t is string => t !== null)
        .sort()
        .at(-1);
      const state = evaluateFreshness({
        asOf: newest ? new Date(newest) : null,
        now: at,
        planTier: 'delayed',
        calendar: window.calendar,
        pollIntervalSeconds: QUOTE_POLL_SECONDS,
      }).state;
      await store.updateSourceStatus({
        source: 'massive_market',
        lastMessageAt: at,
        latencyMs: r.latencyMs,
        planTier: 'delayed',
        state: worstState([state]),
        note: `${quotes.length} delayed prices for search (whole-market snapshot, Stocks Starter, 15 minutes; ADR 0060)`,
      });
      return { rows, details: { priced: quotes.length, newest: newest ?? null } };
    },
    () => now().getTime(),
  );
  await store.recordRun(run);
  return run;
}

export async function runDirectoryJob(deps: MarketDeps): Promise<JobRunRecord> {
  const { store, now, http, cfg } = deps;
  const run = await runJob(
    'massive-directory',
    async () => {
      const at = now();
      const all: DirectoryTicker[] = [];
      const counts: Record<string, number> = {};
      let latencyMs = 0;
      for (const type of DIRECTORY_TYPES) {
        const r = await fetchTickerDirectory(http, cfg, type);
        if (!r.ok) throw new Error(`Massive ticker directory (${type}) unavailable: ${r.display}`);
        const rows = r.data.value ?? [];
        counts[type] = rows.length;
        latencyMs += r.latencyMs;
        all.push(...rows);
      }
      if ((counts['CS'] ?? 0) === 0 || (counts['ETF'] ?? 0) === 0)
        throw new Error(`Massive ticker directory looks empty: ${JSON.stringify(counts)}`);
      // One row per ticker: a ticker listed under two types keeps the first (common stock before ETF before ADR).
      const seen = new Set<string>();
      const unique = all.filter((d) => (seen.has(d.ticker) ? false : (seen.add(d.ticker), true)));
      const rows = await store.upsertDirectory(unique, at);
      await store.updateSourceStatus({
        source: 'massive_directory',
        lastMessageAt: at,
        latencyMs,
        planTier: 'end-of-day',
        state: 'live',
        note: `${unique.length} tickers: ${counts['CS'] ?? 0} common stocks, ${counts['ETF'] ?? 0} ETFs, ${counts['ADRC'] ?? 0} ADRs (ADR 0060)`,
      });
      return { rows, details: counts };
    },
    () => now().getTime(),
  );
  await store.recordRun(run);
  return run;
}
