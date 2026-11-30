import { describe, expect, it } from 'vitest';
import { buildCalendar } from '@marsad/core';
import { hitPrice, searchText, type TickerHit } from './tickerSearch';

const calendar = buildCalendar(
  [
    {
      date: '2026-11-27',
      exchange: 'NYSE',
      name: 'Thanksgiving',
      status: 'early-close',
      open: '2026-11-27T14:30:00.000Z',
      close: '2026-11-27T18:00:00.000Z',
    },
  ],
  'NYSE',
);
const hit = (over: Partial<TickerHit> = {}): TickerHit => ({
  ticker: 'SPY',
  name: 'State Street SPDR S&P 500 ETF Trust',
  kind: 'ETF',
  price: 728.32,
  changePct: 1.6213,
  priceTime: '2026-11-24T15:00:00Z',
  ...over,
});

describe('search prices (ADR 0060)', () => {
  it('in the session a 20-minute-old price reads "Delayed 15 min"', () => {
    expect(hitPrice(hit(), new Date('2026-11-24T15:20:00Z'), calendar)).toMatchObject({
      kind: 'price',
      price: 728.32,
      label: 'Delayed 15 min',
      stale: false,
      check: false,
    });
  });
  it('after the early close it reads "Market closed" with the close time', () => {
    const p = hitPrice(
      hit({ priceTime: '2026-11-27T18:00:00Z' }),
      new Date('2026-11-28T16:00:00Z'),
      calendar,
    );
    expect(p).toMatchObject({ stale: false });
    expect(p.kind === 'price' && p.label).toMatch(/^Market closed, last value 13:00 ET/);
  });
  it('an old price in the session is stale and keeps its time; it is never relabelled as current', () => {
    expect(hitPrice(hit(), new Date('2026-11-24T16:30:00Z'), calendar)).toMatchObject({
      label: null,
      stale: true,
      timeEt: '10:00',
    });
  });
  it('no stored price is "none", never zero', () => {
    expect(hitPrice(hit({ price: null }), new Date(), calendar)).toEqual({ kind: 'none' });
  });
  it('a move above 25% asks for a check (split or bad print)', () => {
    expect(
      hitPrice(hit({ changePct: -33.16 }), new Date('2026-11-24T15:20:00Z'), calendar),
    ).toMatchObject({ check: true });
  });
  it('strips characters that are not part of a ticker or a name', () => {
    expect(searchText("  brk.b % _ 'x  ")).toBe('brk.b x');
  });
});
