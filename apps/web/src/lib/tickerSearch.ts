import {
  buildCalendar,
  evaluateFreshness,
  type MarketCalendar,
  type UpcomingRow,
} from '@marsad/core';
import { DELAYED_POLL_SECONDS } from './delayed';
import { supabase } from './supabase';

/**
 * Ticker and company search with the delayed price (ADR 0060): one call to `search_tickers`, which merges the
 * ticker directory (stocks, ETFs and ADRs) with the SEC instruments and joins the whole-market snapshot. Row-level
 * security decides who sees prices: a member gets names without them.
 */
export interface TickerHit {
  ticker: string;
  name: string | null;
  /** CS (stock), ETF or ADRC (ADR); null for a name known only from SEC filings. */
  kind: 'CS' | 'ETF' | 'ADRC' | null;
  price: number | null;
  /** Percent (1.62 is +1.62%), computed by the job from the two closes; null without a previous close. */
  changePct: number | null;
  priceTime: string | null;
}

/** Only letters, digits, spaces and a few name characters reach the database. */
export function searchText(text: string): string {
  return text
    .replace(/[^A-Za-z0-9 .&-]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export async function searchTickers(text: string, limit = 8): Promise<TickerHit[]> {
  const q = searchText(text);
  if (!supabase || q === '') return [];
  const r = await supabase.rpc('search_tickers', { q, lim: limit });
  if (r.error) throw new Error(r.error.message);
  return ((r.data ?? []) as Record<string, unknown>[]).map((x) => {
    const price = x['price'] === null ? null : Number(x['price']);
    const change = x['change'] === null ? null : Number(x['change']);
    const kind = x['kind'];
    return {
      ticker: String(x['ticker']),
      name: typeof x['name'] === 'string' ? x['name'] : null,
      kind: kind === 'CS' || kind === 'ETF' || kind === 'ADRC' ? kind : null,
      price: price !== null && Number.isFinite(price) && price > 0 ? price : null,
      changePct: change !== null && Number.isFinite(change) ? change * 100 : null,
      priceTime: typeof x['price_time'] === 'string' ? x['price_time'] : null,
    };
  });
}

/** A move this large is checked against splits and bad prints before it is believed (integrity rule 6). */
export const CHECK_MOVE_PCT = 25;

export type HitPrice =
  | { kind: 'none' }
  | {
      kind: 'price';
      price: number;
      changePct: number | null;
      /** Core's words ("Delayed 15 min", "Market closed, last value 16:00 ET"), or null when stale. */
      label: string | null;
      stale: boolean;
      /** The price time in ET (HH:MM), shown with a stale price. */
      timeEt: string | null;
      check: boolean;
    };

const etTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
  });

/** How a search result's price reads now: its freshness label, or stale with its time, or no price at all. */
export function hitPrice(hit: TickerHit, now: Date, calendar: MarketCalendar | null): HitPrice {
  if (hit.price === null) return { kind: 'none' };
  const check = hit.changePct !== null && Math.abs(hit.changePct) > CHECK_MOVE_PCT;
  const timeEt = hit.priceTime ? etTime(hit.priceTime) : null;
  if (!hit.priceTime || !calendar)
    return {
      kind: 'price',
      price: hit.price,
      changePct: hit.changePct,
      label: null,
      stale: true,
      timeEt,
      check,
    };
  const f = evaluateFreshness({
    asOf: new Date(hit.priceTime),
    now,
    planTier: 'delayed',
    calendar,
    pollIntervalSeconds: DELAYED_POLL_SECONDS,
  });
  const fresh = f.state === 'delayed';
  return {
    kind: 'price',
    price: hit.price,
    changePct: hit.changePct,
    label: fresh ? f.label : null,
    stale: !fresh,
    timeEt,
    check,
  };
}

/**
 * The NYSE calendar for the search labels, from the stored holidays alone, so a search price never depends on any
 * other read. Shared by the palette and the company search (query key `market-calendar`).
 */
export async function loadMarketCalendar(): Promise<MarketCalendar> {
  if (!supabase) throw new Error('not configured');
  const h = await supabase
    .from('market_holidays')
    .select('date, exchange, name, status, open_at, close_at')
    .eq('exchange', 'NYSE');
  if (h.error) throw new Error(`market_holidays: ${h.error.message}`);
  const rows: UpcomingRow[] = ((h.data ?? []) as Record<string, string | null>[]).map((x) => ({
    date: String(x['date']),
    exchange: String(x['exchange']),
    name: String(x['name']),
    status: String(x['status']),
    ...(x['open_at'] ? { open: x['open_at'] } : {}),
    ...(x['close_at'] ? { close: x['close_at'] } : {}),
  }));
  return buildCalendar(rows, 'NYSE');
}
