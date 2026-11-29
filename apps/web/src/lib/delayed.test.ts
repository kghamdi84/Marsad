import { describe, expect, it } from 'vitest';
import { buildCalendar } from '@marsad/core';
import { currentDelayed, type DelayedQuote } from './delayed';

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
const q = (priceTime: string, sessionDate = priceTime.slice(0, 10)): DelayedQuote => ({
  ticker: 'SPY',
  price: 728.32,
  change: 0.016213199,
  priceTime,
  sessionDate,
});

describe('currentDelayed', () => {
  it('in the session: 20 minutes old is current and reads "Delayed 15 min"', () => {
    const c = currentDelayed(
      q('2026-11-24T15:00:00Z'),
      '2026-11-23',
      new Date('2026-11-24T15:20:00Z'),
      calendar,
    );
    expect(c).toMatchObject({ price: 728.32, label: 'Delayed 15 min' });
    expect(c?.changePct).toBeCloseTo(1.6213199, 6);
  });
  it('26 minutes old in the session is stale, so the daily close stays', () => {
    expect(
      currentDelayed(
        q('2026-11-24T15:00:00Z'),
        '2026-11-23',
        new Date('2026-11-24T15:26:00Z'),
        calendar,
      ),
    ).toBeNull();
  });
  it('after the early close, stamped at the close: "Market closed, last value 13:00 ET"', () => {
    const c = currentDelayed(
      q('2026-11-27T18:00:00.000Z'),
      '2026-11-25',
      new Date('2026-11-28T16:00:00Z'),
      calendar,
    );
    expect(c?.label).toBe('Market closed, last value 13:00 ET');
  });
  it('a quote from a session older than the newest stored bar is never shown', () => {
    expect(
      currentDelayed(
        q('2026-11-24T15:00:00Z'),
        '2026-11-25',
        new Date('2026-11-24T15:05:00Z'),
        calendar,
      ),
    ).toBeNull();
  });
  it('without a quote, a time or a calendar there is nothing to show', () => {
    expect(currentDelayed(undefined, null, new Date(), calendar)).toBeNull();
    expect(
      currentDelayed({ ...q('2026-11-24T15:00:00Z'), priceTime: null }, null, new Date(), calendar),
    ).toBeNull();
    expect(currentDelayed(q('2026-11-24T15:00:00Z'), null, new Date(), null)).toBeNull();
  });
});
