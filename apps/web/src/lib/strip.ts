import { toFixedHalfUp, type DailyBar, type MarketCalendar, type Obs } from '@marsad/core';
import { currentDelayed, type DelayedQuote } from './delayed';
import type { WatchData } from './watch';

/**
 * The ticker strip of the home redesign: SPY, QQQ, IWM, DIA, VIX, 10Y, WTI, GLD, USD, then the watchlist after a
 * divider. Every cell is the newest stored value with its date; nothing is guessed. Funds and stocks come from
 * Massive daily bars, the rest from FRED series. A cell with fewer than two values shows no change.
 */
export interface StripCell {
  key: string;
  label: string;
  /** The stock or fund the cell opens in quick look; null for FRED series (not a security). */
  ticker: string | null;
  price: string | null;
  change: string | null;
  dir: 'up' | 'down' | 'flat' | null;
  /** Up to 20 newest values, oldest first, for the 40×14 sparkline. */
  spark: number[];
  /** The date of the newest value (YYYY-MM-DD), or null when none is stored. */
  asOf: string | null;
  source: 'massive' | 'fred';
  /** Set when the price is the 15-minute-delayed snapshot (ADR 0057): core's label and the snapshot time. */
  delayed?: { label: string; at: string };
  /** FRED series id, for the provenance tooltip. */
  series?: string;
  /** True for the first watchlist cell (drawn after the divider). */
  watchStart?: boolean;
}

const SPARK = 20;
const MINUS = '−';

type Item =
  | { kind: 'bar'; ticker: string }
  | { kind: 'fred'; label: string; series: string; points?: boolean };

/** The handoff's market cells, in order. 10Y moves in percentage points, so its change is not a percent. */
export const STRIP_ORDER: readonly Item[] = [
  { kind: 'bar', ticker: 'SPY' },
  { kind: 'bar', ticker: 'QQQ' },
  { kind: 'bar', ticker: 'IWM' },
  { kind: 'bar', ticker: 'DIA' },
  { kind: 'fred', label: 'VIX', series: 'VIXCLS' },
  { kind: 'fred', label: '10Y', series: 'DGS10', points: true },
  { kind: 'fred', label: 'WTI', series: 'DCOILWTICO' },
  { kind: 'bar', ticker: 'GLD' },
  { kind: 'fred', label: 'USD', series: 'DTWEXBGS' },
];

/** `▲ +1.84%`, `▼ −9.41%` (U+2212), or `0.00%`; with `points`, `▼ −0.04` (percentage points). */
export function signedChange(value: number, points = false): string {
  const digits = 2;
  const abs = toFixedHalfUp(Math.abs(value), digits);
  const unit = points ? '' : '%';
  if (Number(abs) === 0) return `${toFixedHalfUp(0, digits)}${unit}`;
  return value > 0 ? `▲ +${abs}${unit}` : `▼ ${MINUS}${abs}${unit}`;
}

function cellOf(
  key: string,
  label: string,
  values: { date: string; v: number }[],
  extra: Pick<StripCell, 'ticker' | 'source' | 'series'>,
  points: boolean,
): StripCell {
  const last = values.at(-1);
  const prev = values.at(-2);
  if (!last)
    return { key, label, ...extra, price: null, change: null, dir: null, spark: [], asOf: null };
  let change: string | null = null;
  let dir: StripCell['dir'] = null;
  if (prev && prev.v !== 0) {
    const d = points ? last.v - prev.v : (last.v / prev.v - 1) * 100;
    change = signedChange(d, points);
    dir = change.startsWith('▲') ? 'up' : change.startsWith('▼') ? 'down' : 'flat';
  }
  return {
    key,
    label,
    ...extra,
    price: toFixedHalfUp(last.v, 2),
    change,
    dir,
    spark: values.slice(-SPARK).map((x) => x.v),
    asOf: last.date,
  };
}

const fromBars = (bars: readonly DailyBar[] | undefined) =>
  (bars ?? []).map((b) => ({ date: b.date, v: b.close }));
/** One stock or fund from its stored daily bars: the strip cell, reused by the hover preview. */
export function barCell(ticker: string, bars: readonly DailyBar[] | undefined): StripCell {
  return cellOf(ticker, ticker, fromBars(bars), { ticker, source: 'massive' }, false);
}
const fromObs = (obs: readonly Obs[] | undefined) =>
  (obs ?? []).filter((o) => Number.isFinite(o.value)).map((o) => ({ date: o.date, v: o.value }));

export function stripCells(w: Pick<WatchData, 'tickers' | 'bars' | 'series'>): StripCell[] {
  const market = STRIP_ORDER.map((it) =>
    it.kind === 'bar'
      ? cellOf(
          it.ticker,
          it.ticker,
          fromBars(w.bars[it.ticker]),
          { ticker: it.ticker, source: 'massive' },
          false,
        )
      : cellOf(
          it.label,
          it.label,
          fromObs(w.series[it.series]),
          { ticker: null, source: 'fred', series: it.series },
          !!it.points,
        ),
  );
  const shown = new Set(market.map((c) => c.key));
  const watch = w.tickers
    .filter((t) => !shown.has(t))
    .map((t, i) => ({
      ...cellOf(t, t, fromBars(w.bars[t]), { ticker: t, source: 'massive' }, false),
      watchStart: i === 0,
    }));
  return [...market, ...watch];
}

/** A 40×14 sparkline path (or '' with fewer than two points). */
export function sparkPath(values: readonly number[], width = 40, height = 14, pad = 1.5): string {
  if (values.length < 2) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = pad + (1 - (v - lo) / span) * (height - 2 * pad);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

/** The newest stored date among the strip's Massive cells: the as-of of the strip's prices. */
export function stripAsOf(cells: readonly StripCell[]): string | null {
  const dates = cells.filter((c) => c.source === 'massive' && c.asOf).map((c) => c.asOf as string);
  return dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null;
}

/**
 * Puts the delayed snapshot over each Massive cell whose quote core calls current (ADR 0057): the price, the change
 * from the previous close and the label; a new session's price is added to the sparkline. Every other cell keeps
 * its newest stored close. Pure: `now` and the calendar come from the caller.
 */
export function withDelayed(
  cells: readonly StripCell[],
  quotes: Readonly<Record<string, DelayedQuote>> | undefined,
  now: Date,
  calendar: MarketCalendar | null,
): StripCell[] {
  if (!quotes) return [...cells];
  return cells.map((c) => {
    if (c.source !== 'massive' || !c.ticker) return c;
    const d = currentDelayed(quotes[c.ticker], c.asOf, now, calendar);
    if (!d) return c;
    const change = d.changePct === null ? null : signedChange(d.changePct);
    const dir: StripCell['dir'] =
      change === null
        ? null
        : change.startsWith('▲')
          ? 'up'
          : change.startsWith('▼')
            ? 'down'
            : 'flat';
    const newSession = d.sessionDate !== null && (c.asOf === null || d.sessionDate > c.asOf);
    return {
      ...c,
      price: toFixedHalfUp(d.price, 2),
      change,
      dir,
      spark: newSession ? [...c.spark, d.price].slice(-SPARK) : c.spark,
      asOf: d.sessionDate ?? c.asOf,
      delayed: { label: d.label, at: d.asOf },
    };
  });
}
