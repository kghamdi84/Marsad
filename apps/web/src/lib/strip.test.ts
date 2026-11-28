import { describe, expect, it } from 'vitest';
import type { DailyBar } from '@marsad/core';
import { barCell, signedChange, sparkPath, stripAsOf, stripCells } from './strip';

const bar = (date: string, close: number): DailyBar => ({
  date,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1,
  vwap: null,
});

describe('signedChange', () => {
  it('writes the sign, the arrow and U+2212 for a fall; 10Y in points', () => {
    expect(signedChange(1.84)).toBe('▲ +1.84%');
    expect(signedChange(-9.405)).toBe('▼ −9.41%');
    expect(signedChange(0.001)).toBe('0.00%');
    expect(signedChange(-0.04, true)).toBe('▼ −0.04');
  });
});

describe('stripCells', () => {
  it('keeps the handoff order, adds the watchlist after a divider, and never guesses a missing value', () => {
    const cells = stripCells({
      tickers: ['SPY', 'NVDA', 'EOSE'],
      bars: {
        SPY: [bar('2026-11-25', 100), bar('2026-11-27', 101)],
        NVDA: [bar('2026-11-26', 200), bar('2026-11-27', 190)],
      },
      series: {
        DGS10: [
          { date: '2026-11-25', value: 4.17 },
          { date: '2026-11-26', value: 4.13 },
        ],
      },
    });
    expect(cells.map((c) => c.key)).toEqual([
      'SPY',
      'QQQ',
      'IWM',
      'DIA',
      'VIX',
      '10Y',
      'WTI',
      'GLD',
      'USD',
      'NVDA',
      'EOSE',
    ]);
    const spy = cells[0];
    expect(spy).toMatchObject({
      price: '101.00',
      change: '▲ +1.00%',
      dir: 'up',
      asOf: '2026-11-27',
    });
    expect(cells.find((c) => c.key === '10Y')).toMatchObject({
      price: '4.13',
      change: '▼ −0.04',
      ticker: null,
      source: 'fred',
    });
    expect(cells.find((c) => c.key === 'QQQ')).toMatchObject({
      price: null,
      change: null,
      asOf: null,
    });
    expect(cells.find((c) => c.key === 'NVDA')).toMatchObject({
      watchStart: true,
      change: '▼ −5.00%',
    });
    expect(cells.find((c) => c.key === 'EOSE')).toMatchObject({ price: null, watchStart: false });
    expect(stripAsOf(cells)).toBe('2026-11-27');
  });
});

describe('sparkPath', () => {
  it('spans the box and needs two points', () => {
    expect(sparkPath([1])).toBe('');
    expect(sparkPath([1, 2], 40, 14, 1.5)).toBe('M0.0 12.5 L40.0 1.5');
  });
});

describe('barCell', () => {
  it('gives the newest close, its change against the prior close and the as-of date', () => {
    const c = barCell('NVDA', [bar('2026-11-25', 100), bar('2026-11-26', 98)]);
    expect(c.price).toBe('98.00');
    expect(c.change).toBe('▼ −2.00%');
    expect(c.dir).toBe('down');
    expect(c.asOf).toBe('2026-11-26');
    expect(c.spark).toEqual([100, 98]);
  });
  it('says nothing when no bars are stored', () => {
    const c = barCell('NVDA', undefined);
    expect([c.price, c.change, c.asOf]).toEqual([null, null, null]);
  });
});
