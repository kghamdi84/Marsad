/**
 * impact-1: the "Highest impact" list on Watch (home redesign, 2026-11-28). A pure ranking over events Marsad
 * already stores, for the watchlist and holdings, since the last close:
 *
 * - a trading halt: High;
 * - an 8-K: its highest item materiality (filings.ts) sets High or Medium; low or unrecognised items are left out;
 *   a 10-Q or 10-K is Medium;
 * - a move confirmed by volume: High at an absolute 1-day change of 5% or more on at least 2 times the 20-day
 *   average volume, Medium at 3% on 1.5 times; a move without that volume is left out (no volume, no claim);
 * - results due: High on the day or the next calendar day, Medium within 7 days.
 *
 * Scores order the list (halt 100, 8-K high 90, move high 85, results soon 75, 8-K medium 60, move medium 55,
 * periodic report 50, results within a week 45), a held position adds 10, and ties go to the newer event. The
 * score is stored with each item so the order can be explained. Thresholds are Marsad defaults, not research
 * results, and are versioned with the formula.
 */
import { describeEightK } from './filings.js';

export const WATCH_IMPACT_VERSION = 'impact-1';

export type WatchImpactKind = 'halt' | 'filing' | 'move' | 'earnings';
export type WatchImpactLevel = 'High' | 'Medium';

export interface WatchImpactCandidate {
  kind: WatchImpactKind;
  ticker: string;
  /** When it happened (UTC ISO), or null for a calendar date. */
  at: string | null;
  /** True when the ticker is an open holding. */
  held?: boolean;
  /** Filings: the form and its 8-K item numbers. */
  form?: string;
  items?: readonly string[];
  /** Moves: the 1-day change in percent and the volume against its 20-day average. */
  changePct?: number | null;
  volumeRatio?: number | null;
  /** Earnings: the results date (YYYY-MM-DD, ET). */
  date?: string;
}

export interface WatchImpactItem extends WatchImpactCandidate {
  level: WatchImpactLevel;
  score: number;
  version: typeof WATCH_IMPACT_VERSION;
}

const DAY = 86_400_000;
const PERIODIC = new Set(['10-Q', '10-Q/A', '10-K', '10-K/A']);

/** Level and score of one candidate, or null when it does not count as high impact. */
export function scoreWatchImpact(
  c: WatchImpactCandidate,
  today: string,
): { level: WatchImpactLevel; score: number } | null {
  let base: { level: WatchImpactLevel; score: number } | null = null;
  switch (c.kind) {
    case 'halt':
      base = { level: 'High', score: 100 };
      break;
    case 'filing': {
      const form = c.form ?? '';
      if (form === '8-K' || form === '8-K/A') {
        const m = describeEightK(c.items ?? []).materiality;
        if (m === 'high') base = { level: 'High', score: 90 };
        else if (m === 'medium') base = { level: 'Medium', score: 60 };
      } else if (PERIODIC.has(form)) base = { level: 'Medium', score: 50 };
      break;
    }
    case 'move': {
      const chg = Math.abs(c.changePct ?? 0);
      const vol = c.volumeRatio ?? 0;
      if (!Number.isFinite(chg) || !Number.isFinite(vol)) break;
      if (chg >= 5 && vol >= 2) base = { level: 'High', score: 85 };
      else if (chg >= 3 && vol >= 1.5) base = { level: 'Medium', score: 55 };
      break;
    }
    case 'earnings': {
      if (!c.date) break;
      const days = Math.round(
        (Date.parse(`${c.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY,
      );
      if (days < 0) break;
      if (days <= 1) base = { level: 'High', score: 75 };
      else if (days <= 7) base = { level: 'Medium', score: 45 };
      break;
    }
  }
  if (!base) return null;
  return { level: base.level, score: base.score + (c.held ? 10 : 0) };
}

/** The highest-impact items, best first, at most `limit` (5 on Watch). `today` is the ET date. */
export function rankWatchImpact(
  candidates: readonly WatchImpactCandidate[],
  today: string,
  limit = 5,
): WatchImpactItem[] {
  const scored: WatchImpactItem[] = [];
  for (const c of candidates) {
    const s = scoreWatchImpact(c, today);
    if (s) scored.push({ ...c, ...s, version: WATCH_IMPACT_VERSION });
  }
  const time = (x: WatchImpactItem) => (x.at ? Date.parse(x.at) : 0);
  scored.sort((a, b) => b.score - a.score || time(b) - time(a) || a.ticker.localeCompare(b.ticker));
  // One row per ticker and kind: a second 8-K of the same company does not push others off the list.
  const seen = new Set<string>();
  const out: WatchImpactItem[] = [];
  for (const x of scored) {
    const key = `${x.kind}:${x.ticker}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(x);
    if (out.length === limit) break;
  }
  return out;
}
