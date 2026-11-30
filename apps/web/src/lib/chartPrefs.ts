import { useCallback, useEffect, useState } from 'react';

/**
 * The indicator choice shared by every ticker chart (ADR 0060): Study, Watch's company overview and quick look read
 * the same preference, so a line turned off in one place is off everywhere. Kept in this browser only; storage may be
 * blocked, so every access is guarded. ADR 0061 moved it to a new key, so every device starts once on Clean.
 */
export interface ChartPrefs {
  sma50: boolean;
  sma200: boolean;
  ema20: boolean;
  rsi: boolean;
  volume: boolean;
  /** Study only: MACD (12, 26, 9) and ATR 14 panes. */
  macd: boolean;
  atr: boolean;
  /** Support and resistance (levels-2): the nearest on each side. */
  levels: boolean;
  /** Every level, up to four a side, as outlines (ADR 0061); off by default. */
  allLevels: boolean;
}

export const DEFAULT_CHART_PREFS: ChartPrefs = {
  sma50: true,
  sma200: true,
  ema20: false,
  rsi: false,
  volume: true,
  macd: false,
  atr: false,
  levels: true,
  allLevels: false,
};

/**
 * The two presets of the Indicators sheet (ADR 0061). Clean is the default: candles, the 50- and 200-day averages,
 * volume in its own short pane and the nearest level on each side. Detailed adds EMA 20, every level and the RSI pane.
 */
export const CHART_PRESETS = {
  clean: DEFAULT_CHART_PREFS,
  detailed: {
    ...DEFAULT_CHART_PREFS,
    ema20: true,
    rsi: true,
    allLevels: true,
  },
} as const satisfies Record<string, ChartPrefs>;

export type ChartPreset = keyof typeof CHART_PRESETS;

/** The preset these preferences match exactly, or null when they are a custom mix. */
export function presetOf(p: ChartPrefs): ChartPreset | null {
  for (const k of Object.keys(CHART_PRESETS) as ChartPreset[]) {
    const v = CHART_PRESETS[k];
    if ((Object.keys(v) as (keyof ChartPrefs)[]).every((x) => v[x] === p[x])) return k;
  }
  return null;
}

/** The lower panes, in the order the chart draws them; one at most is on (ADR 0061). */
export const LOWER_PANES = ['rsi', 'macd', 'atr'] as const;
export const MAX_LOWER_PANES = 1;

/** Turning a lower pane on turns the other off, so price keeps most of the height. */
export function toggleLowerPane(p: ChartPrefs, k: (typeof LOWER_PANES)[number]): ChartPrefs {
  const next = { ...p, [k]: !p[k] };
  if (!next[k]) return next;
  const on = LOWER_PANES.filter((x) => next[x]);
  if (on.length > MAX_LOWER_PANES) {
    const drop = on.find((x) => x !== k);
    if (drop) next[drop] = false;
  }
  return next;
}

const KEY = 'marsad.chart.prefs.v2';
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
