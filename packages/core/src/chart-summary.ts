/**
 * The three lines under a price chart (ADR 0061, chart-summary-1), computed once here so every chart says the same:
 *
 * 1. the last close against the 52-week high, and the typical daily range (ATR 14) in price and as a percent of the
 *    close;
 * 2. the close against the 50- and 200-day averages (percent above or below each), and the last volume against the
 *    20 sessions before it;
 * 3. the nearest resistance and support, each as a percent of the close and in daily ranges (the distance divided by
 *    ATR 14), so "9.2% above" also reads as "about 1.1 normal days of movement".
 *
 * A figure that needs more history than exists is null (data unavailable), never computed from too little. Levels are
 * passed in from `priceLevels` (levels-2) and are not recomputed.
 */
import { atr, rvol, sma } from './indicators.js';
import type { PriceLevel } from './levels.js';
import type { DailyBar } from './study.js';

export const CHART_SUMMARY_VERSION = 'chart-summary-1';

/** Sessions in the 52-week window, as Study's range and `summarizeBars`. */
const YEAR_SESSIONS = 252;

export interface LevelDistance {
  kind: 'support' | 'resistance';
  low: number;
  high: number;
  /** The level's price (the mean of its pivots, levels-2). */
  price: number;
  touches: number;
  /** Percent from the close to the level, signed (positive above). */
  pct: number;
  /** |level - close| / ATR 14: how many typical daily ranges away. Null without ATR. */
  atrMultiple: number | null;
}

export interface ChartSummary {
  formulaVersion: string;
  asOf: string;
  close: number;
  /** The highest high of the last 252 sessions (fewer when less history exists), with its date. */
  high52: { value: number; date: string; sessions: number };
  /** Percent from that high to the close (zero or negative). */
  pctFromHigh52: number;
  atr14: number | null;
  /** ATR 14 as a percent of the close. */
  atrPct: number | null;
  sma50: number | null;
  sma200: number | null;
  /** Percent from each average to the close, signed (negative: the close is below the average). */
  vsSma50: number | null;
  vsSma200: number | null;
  /** The last volume over the mean of the 20 sessions before it. */
  rvol20: number | null;
  resistance: LevelDistance | null;
  support: LevelDistance | null;
}

const last = <T>(a: readonly T[]): T | null => (a.length > 0 ? (a[a.length - 1] as T) : null);

/** The nearest level of a kind, by distance from the close; null when there is none. */
function nearest(
  levels: readonly PriceLevel[],
  kind: 'support' | 'resistance',
  close: number,
  atr14: number | null,
): LevelDistance | null {
  const own = levels
    .filter((l) => l.kind === kind)
    .sort((a, b) => Math.abs(a.price - close) - Math.abs(b.price - close));
  const l = own[0];
  if (!l) return null;
  return {
    kind,
    low: l.low,
    high: l.high,
    price: l.price,
    touches: l.touches,
    pct: (l.price / close - 1) * 100,
    atrMultiple: atr14 === null || atr14 <= 0 ? null : Math.abs(l.price - close) / atr14,
  };
}

/** The chart summary for ascending daily bars; null without bars. */
export function chartSummary(
  bars: readonly DailyBar[],
  levels: readonly PriceLevel[],
): ChartSummary | null {
  const final = last(bars);
  if (final === null) return null;
  const closes = bars.map((b) => b.close);
  const close = final.close;
  const year = bars.slice(-YEAR_SESSIONS);
  let top = year[0] as DailyBar;
  for (const b of year) if (b.high > top.high) top = b;
  const atr14 = last(
    atr(
      bars.map((b) => b.high),
      bars.map((b) => b.low),
      closes,
      14,
    ),
  );
  const s50 = last(sma(closes, 50));
  const s200 = last(sma(closes, 200));
  const vs = (avg: number | null) => (avg === null || avg === 0 ? null : (close / avg - 1) * 100);
  return {
    formulaVersion: CHART_SUMMARY_VERSION,
    asOf: final.date,
    close,
    high52: { value: top.high, date: top.date, sessions: year.length },
    pctFromHigh52: (close / top.high - 1) * 100,
    atr14,
    atrPct: atr14 === null || close === 0 ? null : (atr14 / close) * 100,
    sma50: s50,
    sma200: s200,
    vsSma50: vs(s50),
    vsSma200: vs(s200),
    rvol20: last(
      rvol(
        bars.map((b) => b.volume),
        20,
      ),
    ),
    resistance: nearest(levels, 'resistance', close, atr14),
    support: nearest(levels, 'support', close, atr14),
  };
}

export interface WindowExtremes {
  high: { value: number; date: string };
  low: { value: number; date: string };
}

/**
 * The highest high and lowest low of the bars on or after `from` (the chart's visible window), each with the date of
 * its first occurrence. Marked on the chart so the range is read correctly even when no level exists near it (ADR
 * 0061). Null when no bar is in the window.
 */
export function windowExtremes(bars: readonly DailyBar[], from: string): WindowExtremes | null {
  let hi: DailyBar | null = null;
  let lo: DailyBar | null = null;
  for (const b of bars) {
    if (b.date < from) continue;
    if (hi === null || b.high > hi.high) hi = b;
    if (lo === null || b.low < lo.low) lo = b;
  }
  if (hi === null || lo === null) return null;
  return { high: { value: hi.high, date: hi.date }, low: { value: lo.low, date: lo.date } };
}

/**
 * How far a price is from the close: percent (signed, positive above) and in daily ranges (|price - close| / ATR 14,
 * null without ATR). Used for the window's high or low when no level exists on that side (ADR 0061).
 */
export function distanceFromClose(
  close: number,
  price: number,
  atr14: number | null,
): { pct: number; atrMultiple: number | null } {
  return {
    pct: (price / close - 1) * 100,
    atrMultiple: atr14 === null || atr14 <= 0 ? null : Math.abs(price - close) / atr14,
  };
}
