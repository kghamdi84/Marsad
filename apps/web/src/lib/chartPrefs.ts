import { useCallback, useEffect, useState } from 'react';

/**
 * The indicator choice shared by every ticker chart (ADR 0060): Study, Watch's company overview and quick look read
 * the same preference, so a line turned off in one place is off everywhere. Kept in this browser only, under the
 * key Study used before, so earlier choices carry over; storage may be blocked, so every access is guarded.
 */
export interface ChartPrefs {
  sma50: boolean;
  sma200: boolean;
  ema20: boolean;
  rsi: boolean;
  volume: boolean;
  /** Support and resistance zones (levels-2). */
  levels: boolean;
}

export const DEFAULT_CHART_PREFS: ChartPrefs = {
  sma50: true,
  sma200: true,
  ema20: false,
  rsi: false,
  volume: true,
  levels: true,
};

const KEY = 'marsad.study.toggles';
const EVENT = 'marsad:chart-prefs';

function read(): ChartPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ChartPrefs>) : {};
    const out = { ...DEFAULT_CHART_PREFS };
    for (const k of Object.keys(out) as (keyof ChartPrefs)[])
      if (typeof parsed[k] === 'boolean') out[k] = parsed[k];
    return out;
  } catch {
    return DEFAULT_CHART_PREFS;
  }
}

export function useChartPrefs() {
  const [v, setV] = useState<ChartPrefs>(read);
  // Another chart on the page changed it: follow.
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  const set = useCallback((next: ChartPrefs) => {
    setV(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Not remembered; the choice still applies to this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [v, set] as const;
}
