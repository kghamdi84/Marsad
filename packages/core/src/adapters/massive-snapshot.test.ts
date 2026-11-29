import { describe, expect, it } from 'vitest';
import recorded from '../../../../fixtures/massive/snapshot-stocks-2026-11-27.json';
import { parseStockSnapshots, snapshotItems, stampAtClose } from './massive-snapshot.js';

// Real response, Stocks Starter plan, recorded after the 2026-11-27 early close (13:00 ET = 18:00 UTC). The
// official daily bars recorded in the same run (record-fixtures run 46206463446) closed SPY 728.32, NVDA 150.49,
// GLD 334.4, AAPL 358.54: the day bar's close. The minute bar (SPY 731.3) and `updated` (22:00 UTC, 17:00 ET) are
// after-hours trading, and the vendor's todaysChange mixes the two (NVDA 0.5 is the after-hours minute price
// minus the previous close; SPY 11.62 is the day close minus it), so Marsad computes the change itself.
const quotes = parseStockSnapshots(snapshotItems(recorded.body) ?? []);
const by = new Map(quotes.map((q) => [q.ticker, q]));

describe('parseStockSnapshots (recorded response)', () => {
  it('reads every ticker, with the day close as the price', () => {
    expect(quotes.map((q) => q.ticker).sort()).toEqual(['AAPL', 'GLD', 'NVDA', 'SPY']);
    expect(by.get('SPY')?.price).toBe(728.32);
    expect(by.get('NVDA')?.price).toBe(150.49);
    expect(by.get('GLD')?.price).toBe(334.4);
    expect(by.get('AAPL')?.price).toBe(358.54);
  });
  it('converts the nanosecond update time and dates the session in US Eastern', () => {
    const spy = by.get('SPY');
    // 1795816800000000000 ns is 2026-11-27 22:00:00 UTC (checked independently).
    expect(spy?.priceTime).toBe('2026-11-27T22:00:00.000Z');
    expect(spy?.sessionDate).toBe('2026-11-27');
    expect(spy?.quoteKind).toBe('snapshot');
  });
  it('computes the change from the two closes, matching the vendor percent within rounding', () => {
    const spy = by.get('SPY');
    expect(spy?.previousClose).toBe(716.7);
    // 728.32 / 716.7 - 1 = 0.016213199...; the vendor sent 1.6213199386075072 (percent).
    expect(spy?.change).toBeCloseTo(0.016213199386075072, 12);
    // NVDA: 150.49 / 149.3 - 1, not the vendor's 0.5 / 149.3 (an after-hours price).
    expect(by.get('NVDA')?.change).toBeCloseTo(150.49 / 149.3 - 1, 12);
    expect(spy?.dayVolume).toBe(40442230);
  });
});

describe('stampAtClose', () => {
  const close = new Date('2026-11-27T18:00:00Z'); // 13:00 ET early close
  it('stamps a quote updated after the regular close with the close time: the price is the close', () => {
    const q = stampAtClose(by.get('SPY')!, close);
    expect(q.priceTime).toBe('2026-11-27T18:00:00.000Z');
    expect(q.price).toBe(728.32);
  });
  it('leaves a quote from inside the session alone', () => {
    const inSession = { ...by.get('SPY')!, priceTime: '2026-11-27T17:30:00.000Z' };
    expect(stampAtClose(inSession, close).priceTime).toBe('2026-11-27T17:30:00.000Z');
    expect(stampAtClose(inSession, null).priceTime).toBe('2026-11-27T17:30:00.000Z');
  });
});

describe('parseStockSnapshots (guards)', () => {
  it('leaves out a ticker with no positive day close (cleared snapshot before the first trade)', () => {
    expect(
      parseStockSnapshots([
        { ticker: 'AAA', day: { c: 0 }, prevDay: { c: 10 }, updated: 1795816800000000000 },
        { ticker: 'BBB', prevDay: { c: 10 } },
        { day: { c: 5 } },
        null,
      ]),
    ).toEqual([]);
  });
  it('keeps a price without a previous close, with no change', () => {
    const [q] = parseStockSnapshots([{ ticker: 'NEW', day: { c: 12.5, v: 100 } }]);
    expect(q?.price).toBe(12.5);
    expect(q?.change).toBeNull();
    expect(q?.priceTime).toBeNull();
    expect(q?.sessionDate).toBeNull();
  });
  it('finds the rows under tickers, and nothing in another shape', () => {
    expect(snapshotItems({ tickers: [1] })).toEqual([1]);
    expect(snapshotItems({ results: [1] })).toBeNull();
    expect(snapshotItems(null)).toBeNull();
  });
});
