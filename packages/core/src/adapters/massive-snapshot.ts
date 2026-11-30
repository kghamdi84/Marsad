/**
 * Massive stocks snapshot (delayed quotes, ADR 0057). Endpoint and fields confirmed with the Massive connector's
 * endpoint search and a real response recorded on 2026-11-29 (fixtures/massive/snapshot-stocks-2026-11-27.json,
 * Stocks Starter plan).
 *
 * The Starter plan sends no `lastTrade` or `lastQuote`. The price is the day bar's close (`day.c`), which the
 * recorded response showed equal to the official daily bar for every ticker (open, high, low, close, volume and
 * VWAP); the minute bar (`min`) was not (a minute high above the day's high), so it is never used. `updated` is the
 * snapshot's time in nanoseconds, converted through `toIsoUtc`; it follows after-hours trading, so a quote updated
 * after the regular close is stamped at the close (`stampAtClose`). A ticker without a positive day close (before the
 * first trade of the day, when the snapshot has been cleared) is left out: no price beats a wrong one.
 */
import { HttpClient } from '../http.js';
import { etDate } from '../calendar.js';
import { toIsoUtc } from '../timestamps.js';
import { massiveCall, type MassiveConfig } from './massive.js';
import type { AdapterResult } from './result.js';
import type { TauricQuote } from './tauric.js';

export const MASSIVE_SNAPSHOT_ENDPOINT = '/v2/snapshot/locale/us/markets/stocks/tickers';
/** Tickers per request; the endpoint takes a comma-separated list. */
export const MASSIVE_SNAPSHOT_BATCH = 100;

/** One delayed quote, in the shape `price_quotes` stores for every vendor. */
export type SnapshotQuote = TauricQuote;

function pos(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

/** The snapshot's `tickers` array, or null when the body has none. */
export function snapshotItems(json: unknown): unknown[] | null {
  if (json && typeof json === 'object' && Array.isArray((json as { tickers?: unknown }).tickers))
    return (json as { tickers: unknown[] }).tickers;
  return null;
}

/** Parses snapshot rows; a row without a ticker or a positive day close is skipped, never guessed. */
export function parseStockSnapshots(items: readonly unknown[]): SnapshotQuote[] {
  const out: SnapshotQuote[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const ticker = typeof r['ticker'] === 'string' ? r['ticker'] : null;
    const day = (r['day'] ?? {}) as Record<string, unknown>;
    const prev = (r['prevDay'] ?? {}) as Record<string, unknown>;
    const price = pos(day['c']);
    if (!ticker || price === null) continue;
    const previousClose = pos(prev['c']);
    const updated = r['updated'];
    const priceTime =
      (typeof updated === 'number' || typeof updated === 'string') && Number(updated) > 0
        ? toIsoUtc(updated)
        : null;
    const volume = day['v'];
    out.push({
      ticker,
      price,
      priceTime,
      vendorRefreshedAt: priceTime,
      quoteKind: 'snapshot',
      sessionDate: priceTime ? etDate(new Date(priceTime)) : null,
      previousClose,
      previousCloseDate: null,
      // Computed here from the two closes (code calculates), not copied from todaysChangePerc.
      change: previousClose === null ? null : price / previousClose - 1,
      dayVolume:
        typeof volume === 'number' && Number.isFinite(volume) && volume >= 0 ? volume : null,
      marketState: null,
    });
  }
  return out;
}

/**
 * The snapshot's `updated` time follows after-hours trading, but its price is the regular session's close. When
 * the update is later than that session's regular close, the quote is stamped with the close time, so freshness
 * reads "Market closed, last value 16:00 ET" instead of passing the close off as a fresh delayed price.
 */
export function stampAtClose(q: SnapshotQuote, sessionClose: Date | null): SnapshotQuote {
  if (sessionClose === null || q.priceTime === null) return q;
  if (Date.parse(q.priceTime) <= sessionClose.getTime()) return q;
  return { ...q, priceTime: sessionClose.toISOString() };
}

/** The delayed snapshot for up to `MASSIVE_SNAPSHOT_BATCH` tickers in one request. Never cached. */
export function fetchStockSnapshots(
  http: HttpClient,
  cfg: MassiveConfig,
  tickers: readonly string[],
): Promise<AdapterResult<SnapshotQuote[]>> {
  const list = tickers.slice(0, MASSIVE_SNAPSHOT_BATCH).join(',');
  return massiveCall(
    http,
    cfg,
    `${MASSIVE_SNAPSHOT_ENDPOINT}?tickers=${encodeURIComponent(list)}`,
    MASSIVE_SNAPSHOT_ENDPOINT,
    0,
    (items) => {
      const value = parseStockSnapshots(items);
      const times = value.map((q) => q.priceTime).filter((t): t is string => t !== null);
      const newest = times.sort().at(-1);
      return { value, asOf: newest ? new Date(newest) : cfg.now() };
    },
    undefined,
    undefined,
    snapshotItems,
  );
}

/** A US stock or ETF ticker as `price_quotes` and `market_quotes` accept it. */
const LISTED_TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;

/**
 * The whole-market snapshot (ADR 0060): the same endpoint with no ticker list returns every US stock and ETF in one
 * request (13,226 tickers in the response recorded before the open on 2026-11-30, fixture
 * `snapshot-market-2026-11-30-sample.json`). Rows are parsed as for a ticker list: a ticker without a positive day
 * close is left out (before the first trade of the day the snapshot is cleared, so a stored row keeps its last
 * session's price, labelled closed), and tickers outside the listed format are dropped. Never cached.
 */
export function fetchMarketSnapshot(
  http: HttpClient,
  cfg: MassiveConfig,
): Promise<AdapterResult<SnapshotQuote[]>> {
  return massiveCall(
    http,
    cfg,
    MASSIVE_SNAPSHOT_ENDPOINT,
    MASSIVE_SNAPSHOT_ENDPOINT,
    0,
    (items) => {
      const value = parseStockSnapshots(items).filter((q) => LISTED_TICKER.test(q.ticker));
      const times = value.map((q) => q.priceTime).filter((t): t is string => t !== null);
      const newest = times.sort().at(-1);
      return { value, asOf: newest ? new Date(newest) : cfg.now() };
    },
    undefined,
    undefined,
    snapshotItems,
  );
}
