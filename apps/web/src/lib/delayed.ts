import { evaluateFreshness, type MarketCalendar } from '@marsad/core';
import { supabase } from './supabase';

/**
 * Delayed quotes from the Massive stocks snapshot (ADR 0057): the latest stored price per ticker, 15 minutes late,
 * written every 5 minutes in the session by the massive-quotes job. Display only: charts, indicators and rules keep
 * the daily bars.
 */
export interface DelayedQuote {
  ticker: string;
  price: number;
  /** Change from the previous close as a fraction (0.0162 is +1.62%), computed by the job from the two closes. */
  change: number | null;
  /** The snapshot's time (UTC ISO 8601); after the bell, the close it belongs to. */
  priceTime: string | null;
  /** The session the price belongs to (US Eastern date). */
  sessionDate: string | null;
}

/** The job polls every 5 minutes; freshness allows two missed polls (core, `pollIntervalSeconds`). */
export const DELAYED_POLL_SECONDS = 300;

/**
 * Stored delayed quotes for these tickers. A failed read gives none, so the screens keep the daily close: the
 * delayed price is extra, never required.
 */
export async function loadDelayedQuotes(
  tickers: readonly string[],
): Promise<Record<string, DelayedQuote>> {
  if (!supabase || tickers.length === 0) return {};
  const r = await supabase
    .from('price_quotes')
    .select('ticker, price, change, price_time, session_date')
    .eq('source', 'massive')
    .in('ticker', [...new Set(tickers)])
    .limit(300);
  if (r.error) return {};
  const out: Record<string, DelayedQuote> = {};
  for (const x of (r.data ?? []) as Record<string, unknown>[]) {
    const price = Number(x['price']);
    if (!Number.isFinite(price) || price <= 0) continue;
    const ticker = String(x['ticker']);
    out[ticker] = {
      ticker,
      price,
      change: x['change'] === null || x['change'] === undefined ? null : Number(x['change']),
      priceTime: (x['price_time'] as string | null) ?? null,
      sessionDate: (x['session_date'] as string | null) ?? null,
    };
  }
  return out;
}

export interface CurrentDelayed {
  price: number;
  /** Percent (1.62 is +1.62%), or null without a previous close. */
  changePct: number | null;
  /** Core's words: "Delayed 15 min" or "Market closed, last value 16:00 ET". */
  label: string;
  asOf: string;
  sessionDate: string | null;
}

/**
 * The delayed quote when core calls it current (never stale), and when it is not older than the newest stored
 * daily bar; otherwise null, and the screen keeps the daily close.
 */
export function currentDelayed(
  q: DelayedQuote | undefined,
  lastBarDate: string | null,
  now: Date,
  calendar: MarketCalendar | null,
): CurrentDelayed | null {
  if (!q || !q.priceTime || !calendar) return null;
  if (lastBarDate && q.sessionDate && q.sessionDate < lastBarDate) return null;
  const f = evaluateFreshness({
    asOf: new Date(q.priceTime),
    now,
    planTier: 'delayed',
    calendar,
    pollIntervalSeconds: DELAYED_POLL_SECONDS,
  });
  if (f.state !== 'delayed') return null;
  return {
    price: q.price,
    changePct: q.change === null || !Number.isFinite(q.change) ? null : q.change * 100,
    label: f.label,
    asOf: q.priceTime,
    sessionDate: q.sessionDate,
  };
}
