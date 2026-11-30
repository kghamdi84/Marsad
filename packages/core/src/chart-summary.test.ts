import { describe, expect, it } from 'vitest';
import {
  CHART_SUMMARY_VERSION,
  chartSummary,
  distanceFromClose,
  windowExtremes,
} from './chart-summary.js';
import type { PriceLevel } from './levels.js';
import type { DailyBar } from './study.js';

/**
 * Hand-checked data: 260 weekday-free sessions, close 100 + 0.5 i, high close + 1, low close - 1, volume 1,000 except
 * the last (2,000). Every true range is 2 (high minus low 2; the gap from the previous close is 1.5), so ATR 14 is 2.
 * Last close 229.5; SMA 50 = 229.5 - 0.5 x 24.5 = 217.25; SMA 200 = 229.5 - 0.5 x 99.5 = 179.75; the 52-week high is
 * the last high, 230.5.
 */
function bars(): DailyBar[] {
  const out: DailyBar[] = [];
  const start = Date.UTC(2025, 0, 1);
  for (let i = 0; i < 260; i += 1) {
    const close = 100 + 0.5 * i;
    out.push({
      date: new Date(start + i * 86_400_000).toISOString().slice(0, 10),
      open: close,
      high: close + 1,
      low: close - 1,
      close,
      volume: i === 259 ? 2000 : 1000,
    } as DailyBar);
  }
  return out;
}

const level = (kind: PriceLevel['kind'], price: number, touches = 3): PriceLevel => ({
  kind,
  price,
  low: price - 1,
  high: price + 1,
  touches,
  distancePct: (price / 229.5 - 1) * 100,
  from: '2025-03-01',
  to: '2025-06-01',
});

describe('chartSummary (chart-summary-1)', () => {
  it('matches the hand-computed figures within 1e-9', () => {
    const s = chartSummary(bars(), [
      level('resistance', 250),
      level('resistance', 240),
      level('support', 225),
      level('support', 200),
    ]);
    expect(s).not.toBeNull();
    if (!s) return;
    expect(s.formulaVersion).toBe(CHART_SUMMARY_VERSION);
    expect(s.close).toBe(229.5);
    expect(s.high52).toEqual({ value: 230.5, date: bars()[259]?.date, sessions: 252 });
    expect(s.pctFromHigh52).toBeCloseTo((229.5 / 230.5 - 1) * 100, 9); // -0.43384
    expect(s.atr14).toBeCloseTo(2, 9);
    expect(s.atrPct).toBeCloseTo((2 / 229.5) * 100, 9); // 0.87146
    expect(s.sma50).toBeCloseTo(217.25, 9);
    expect(s.sma200).toBeCloseTo(179.75, 9);
    expect(s.vsSma50).toBeCloseTo((229.5 / 217.25 - 1) * 100, 9); // +5.63867
    expect(s.vsSma200).toBeCloseTo((229.5 / 179.75 - 1) * 100, 9); // +27.67733
    expect(s.rvol20).toBeCloseTo(2, 9);
    // The nearest on each side, by distance from the close; daily ranges are |level - close| / ATR.
    expect(s.resistance).toMatchObject({ price: 240, low: 239, high: 241, touches: 3 });
    expect(s.resistance?.pct).toBeCloseTo((240 / 229.5 - 1) * 100, 9); // +4.57516
    expect(s.resistance?.atrMultiple).toBeCloseTo(5.25, 9);
    expect(s.support).toMatchObject({ price: 225 });
    expect(s.support?.pct).toBeCloseTo((225 / 229.5 - 1) * 100, 9); // -1.96078
    expect(s.support?.atrMultiple).toBeCloseTo(2.25, 9);
  });

  it('says unavailable rather than computing from too little history', () => {
    const short = bars().slice(-30);
    const s = chartSummary(short, []);
    expect(s?.sma50).toBeNull();
    expect(s?.sma200).toBeNull();
    expect(s?.vsSma50).toBeNull();
    expect(s?.vsSma200).toBeNull();
    expect(s?.resistance).toBeNull();
    expect(s?.support).toBeNull();
    expect(s?.high52.sessions).toBe(30);
    // ATR needs 14 true ranges and relative volume 20 prior sessions; both exist in 30 bars.
    expect(s?.atr14).toBeCloseTo(2, 9);
    expect(
      chartSummary(bars().slice(-10), [level('support', 225)])?.support?.atrMultiple,
    ).toBeNull();
    expect(chartSummary([], [])).toBeNull();
  });
});

describe('windowExtremes', () => {
  const b = (date: string, high: number, low: number) =>
    ({ date, open: low, high, low, close: high, volume: 1 }) as DailyBar;
  const rows = [
    b('2026-10-01', 240, 230),
    b('2026-10-02', 243.37, 238),
    b('2026-11-19', 158, 145.71),
    b('2026-11-20', 143.72, 124.5),
    b('2026-11-23', 171.5, 156.93),
    b('2026-11-24', 171.5, 150.5),
  ];

  it('finds the highest high and the lowest low on or after the window start, first occurrence on a tie', () => {
    expect(windowExtremes(rows, '2026-10-01')).toEqual({
      high: { value: 243.37, date: '2026-10-02' },
      low: { value: 124.5, date: '2026-11-20' },
    });
    expect(windowExtremes(rows, '2026-11-21')).toEqual({
      high: { value: 171.5, date: '2026-11-23' },
      low: { value: 150.5, date: '2026-11-24' },
    });
  });

  it('is null when no bar is in the window', () => {
    expect(windowExtremes(rows, '2027-01-01')).toBeNull();
  });
});

describe('distanceFromClose', () => {
  it('matches NVDA on 27 Nov 2026: the 3M low 124.50 against the close 150.49, ATR 12.90', () => {
    const d = distanceFromClose(150.49, 124.5, 12.9);
    expect(d.pct).toBeCloseTo((124.5 / 150.49 - 1) * 100, 9); // -17.2703
    expect(d.pct).toBeCloseTo(-17.27, 2);
    expect(d.atrMultiple).toBeCloseTo((150.49 - 124.5) / 12.9, 9); // 2.0147
    expect(d.atrMultiple).toBeCloseTo(2.01, 2);
  });
  it('has no daily ranges without ATR', () => {
    const d = distanceFromClose(100, 110, null);
    expect(d.pct).toBeCloseTo(10, 9);
    expect(d.atrMultiple).toBeNull();
    expect(distanceFromClose(100, 110, 0).atrMultiple).toBeNull();
  });
});
