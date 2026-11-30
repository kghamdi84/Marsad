import {
  US_EASTERN,
  describeEightK,
  formatClock,
  toFixedHalfUp,
  type DailyBar,
  type WatchImpactCandidate,
} from '@marsad/core';
import { supabase } from './supabase';
import type { StoredSummary } from './summary';
import type { StoredFiling } from './watch';

/**
 * The data model of the Watch home (redesign, 2026-11-28): impact-1 candidates and market feed events built from
 * rows Marsad already stores. Pure except `loadHomeEvents`. Nothing here estimates a missing value.
 */

export interface StoredHalt {
  symbol: string;
  haltedAt: string;
  reason: string;
  resumedAt: string | null;
}

export interface FeedAlert {
  id: string;
  ticker: string | null;
  createdAt: string;
  headline: string;
}

export type FeedKind = 'filing' | 'halt' | 'alert' | 'news' | 'mover';

export interface FeedEvent {
  id: string;
  kind: FeedKind;
  ticker: string | null;
  /** UTC ISO time of the event. */
  at: string;
  text: string;
}

export interface Move {
  ticker: string;
  /** The session of the newest bar (ET date). */
  date: string;
  changePct: number;
  /** Volume against the 20-session average before it, or null with fewer than 20 sessions. */
  volumeRatio: number | null;
}

function client() {
  if (!supabase) throw new Error('not configured');
  return supabase;
}

/** Halts of these tickers and Marsad's delivered alerts since `sinceIso`. Both go through row-level security. */
export async function loadHomeEvents(
  tickers: readonly string[],
  sinceIso: string,
): Promise<{ halts: StoredHalt[]; alerts: FeedAlert[] }> {
  const [h, a] = await Promise.all([
    tickers.length === 0
      ? Promise.resolve({ data: [], error: null })
      : client()
          .from('halts')
          .select('symbol, halted_at, reason_code, reason_meaning, resumption_trade_at')
          .in('symbol', [...tickers])
          .gte('halted_at', sinceIso)
          .order('halted_at', { ascending: false })
          .limit(50),
    client()
      .from('alerts')
      .select('id, ticker, created_at, headline')
      .neq('decision', 'suppress')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  if (h.error) throw new Error(`halts: ${h.error.message}`);
  if (a.error) throw new Error(`alerts: ${a.error.message}`);
  return {
    halts: ((h.data ?? []) as Record<string, unknown>[]).map((r) => ({
      symbol: String(r['symbol']),
      haltedAt: new Date(String(r['halted_at'])).toISOString(),
      reason: r['reason_meaning']
        ? `${String(r['reason_code'])} (${String(r['reason_meaning'])})`
        : String(r['reason_code']),
      resumedAt: r['resumption_trade_at']
        ? new Date(String(r['resumption_trade_at'])).toISOString()
        : null,
    })),
    alerts: ((a.data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: String(r['id']),
      ticker: r['ticker'] === null ? null : String(r['ticker']),
      createdAt: new Date(String(r['created_at'])).toISOString(),
      headline: String(r['headline']),
    })),
  };
}

/** The newest session's change and volume against the 20 sessions before it, from stored bars. */
export function moveOf(ticker: string, bars: readonly DailyBar[] | undefined): Move | null {
  const list = bars ?? [];
  const last = list.at(-1);
  const prev = list.at(-2);
  if (!last || !prev || prev.close === 0) return null;
  const base = list.slice(-21, -1);
  const avg = base.length >= 20 ? base.reduce((s, b) => s + b.volume, 0) / base.length : 0;
  return {
    ticker,
    date: last.date,
    changePct: (last.close / prev.close - 1) * 100,
    volumeRatio: avg > 0 ? last.volume / avg : null,
  };
}

/** `▲ +1.84%`, `▼ −9.41%` (U+2212). */
export function signedPctText(pct: number, digits = 1): string {
  const s = toFixedHalfUp(Math.abs(pct), digits);
  if (Number(s) === 0) return `${toFixedHalfUp(0, digits)}%`;
  return pct > 0 ? `▲ +${s}%` : `▼ −${s}%`;
}

/** The time a bar session ended, for ordering: 16:00 ET as 21:00 UTC (the ET date is what matters). */
const sessionEnd = (date: string) => `${date}T21:00:00.000Z`;

/** impact-1 candidates for the watchlist and holdings since `sinceIso` (the last close). */
export function impactCandidates(input: {
  filings: readonly StoredFiling[];
  halts: readonly StoredHalt[];
  moves: readonly Move[];
  summaries: Readonly<Record<string, StoredSummary>>;
  tickers: readonly string[];
  held: ReadonlySet<string>;
  sinceIso: string;
}): WatchImpactCandidate[] {
  const since = Date.parse(input.sinceIso);
  const watched = new Set(input.tickers);
  const out: WatchImpactCandidate[] = [];
  for (const h of input.halts)
    if (Date.parse(h.haltedAt) >= since)
      out.push({ kind: 'halt', ticker: h.symbol, at: h.haltedAt, held: input.held.has(h.symbol) });
  for (const f of input.filings) {
    const at = f.acceptedAt ?? sessionEnd(f.filingDate);
    if (Date.parse(at) < since) continue;
    for (const tk of f.tickers.filter((x) => watched.has(x) || input.held.has(x)))
      out.push({
        kind: 'filing',
        ticker: tk,
        at,
        form: f.form,
        items: f.items,
        held: input.held.has(tk),
      });
  }
  for (const m of input.moves)
    if (Date.parse(sessionEnd(m.date)) >= since)
      out.push({
        kind: 'move',
        ticker: m.ticker,
        at: sessionEnd(m.date),
        changePct: m.changePct,
        volumeRatio: m.volumeRatio,
        held: input.held.has(m.ticker),
      });
  for (const tk of input.tickers) {
    const date = input.summaries[tk]?.next_earnings_date;
    if (date) out.push({ kind: 'earnings', ticker: tk, at: null, date, held: input.held.has(tk) });
  }
  return out;
}

/** Plain labels of an 8-K's items ("Results of operations, Attached documents"), or the form. */
export function filingLabel(form: string, items: readonly string[]): string {
  if (!form.startsWith('8-K')) return form;
  const d = describeEightK(items);
  const labels = d.items.map((i) => i.plain);
  return labels.length ? labels.join(', ') : `items ${items.join(', ') || 'not listed'}`;
}

/** The market feed: filings, halts, alerts, news and moves, newest first, at most `limit`. */
export function buildFeed(
  input: {
    filings: readonly StoredFiling[];
    halts: readonly StoredHalt[];
    alerts: readonly FeedAlert[];
    news: readonly { id: string; title: string; publishedAt: string; tickers: readonly string[] }[];
    moves: readonly Move[];
  },
  limit = 60,
): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const f of input.filings)
    out.push({
      id: `f:${f.accession}`,
      kind: 'filing',
      ticker: f.tickers[0] ?? null,
      at: f.acceptedAt ?? sessionEnd(f.filingDate),
      text: f.form.startsWith('8-K')
        ? `${f.form}: ${filingLabel(f.form, f.items)}`
        : `${f.form} filed`,
    });
  for (const h of input.halts) {
    out.push({
      id: `h:${h.symbol}:${h.haltedAt}`,
      kind: 'halt',
      ticker: h.symbol,
      at: h.haltedAt,
      text: `Trading halt: ${h.symbol}, ${h.reason}`,
    });
    if (h.resumedAt)
      out.push({
        id: `r:${h.symbol}:${h.haltedAt}`,
        kind: 'halt',
        ticker: h.symbol,
        at: h.resumedAt,
        text: `Halt lifted: ${h.symbol}, trading resumed at ${formatClock(new Date(h.resumedAt), US_EASTERN)} ET`,
      });
  }
  for (const a of input.alerts)
    out.push({
      id: `a:${a.id}`,
      kind: 'alert',
      ticker: a.ticker,
      at: a.createdAt,
      text: a.headline,
    });
  for (const n of input.news)
    out.push({
      id: `n:${n.id}`,
      kind: 'news',
      ticker: n.tickers[0] ?? null,
      at: n.publishedAt,
      text: n.title,
    });
  for (const m of input.moves)
    if (Math.abs(m.changePct) >= 3)
      out.push({
        id: `m:${m.ticker}:${m.date}`,
        kind: 'mover',
        ticker: m.ticker,
        at: sessionEnd(m.date),
        text: `${m.ticker} ${signedPctText(m.changePct)}${
          m.volumeRatio !== null ? `, volume ${toFixedHalfUp(m.volumeRatio, 1)}× usual` : ''
        }`,
      });
  return out
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** "12:41" when the event is on today's ET date, else "27 Nov". */
export function feedTime(iso: string, now: Date): string {
  const d = new Date(iso);
  const day = (x: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: US_EASTERN }).format(x);
  if (day(d) === day(now)) return formatClock(d, US_EASTERN);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: US_EASTERN,
    day: '2-digit',
    month: 'short',
  }).format(d);
}

/** The time a filing counts from: its acceptance, or the close of its filing date when that is unknown. */
export const filingAt = (f: StoredFiling): string => f.acceptedAt ?? sessionEnd(f.filingDate);

/**
 * Filings for Latest news (ADR 0061), newest first, leaving out any filing already pinned as Highest impact in
 * Events, so no item appears twice on Watch.
 */
export function newsFilings(
  filings: readonly StoredFiling[],
  pinned: readonly WatchImpactCandidate[],
): StoredFiling[] {
  const keys = new Set(
    pinned.filter((p) => p.kind === 'filing').map((p) => `${p.ticker}|${p.at}|${p.form}`),
  );
  return [...filings]
    .filter((f) => !f.tickers.some((tk) => keys.has(`${tk}|${filingAt(f)}|${f.form}`)))
    .sort((a, b) => Date.parse(filingAt(b)) - Date.parse(filingAt(a)));
}
