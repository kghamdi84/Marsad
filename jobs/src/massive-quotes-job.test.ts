import { describe, expect, it } from 'vitest';
import recorded from '../../fixtures/massive/snapshot-stocks-2026-11-27.json';
import upcoming from '../../fixtures/massive/market-status-upcoming.json';
import {
  HttpClient,
  TokenBucket,
  type Clock,
  type FetchLike,
  type JobRunRecord,
  type SnapshotQuote,
  type UpcomingRow,
} from '@marsad/core';
import {
  quoteWindow,
  runMassiveQuotesJob,
  snapshotTickers,
  type MassiveQuotesStore,
} from './massive-quotes-job.js';
import type { SourceStatusUpdate } from './store.js';

function setup(at: Date, status = 200, body = JSON.stringify(recorded.body)) {
  const log = {
    runs: [] as JobRunRecord[],
    status: [] as SourceStatusUpdate[],
    quotes: [] as SnapshotQuote[],
    urls: [] as string[],
  };
  const store: MassiveQuotesStore = {
    getHolidays: () => Promise.resolve(upcoming.data as UpcomingRow[]),
    getWatchlistTickers: () => Promise.resolve(['NVDA', 'AAPL']),
    getHoldingTickers: () => Promise.resolve(['AAPL', 'KO']),
    upsertQuotes: (q) => {
      log.quotes.push(...q);
      return Promise.resolve(q.length);
    },
    recordRun: (r) => {
      log.runs.push(r);
      return Promise.resolve();
    },
    updateSourceStatus: (u) => {
      log.status.push(u);
      return Promise.resolve();
    },
  };
  const clock: Clock = { now: () => at.getTime(), sleep: () => Promise.resolve() };
  const fetch: FetchLike = (url) => {
    log.urls.push(url);
    return Promise.resolve({
      status,
      headers: { get: () => null },
      text: () => Promise.resolve(body),
    });
  };
  const http = new HttpClient({
    fetch,
    clock,
    bucket: new TokenBucket(100, 100, clock),
    maxRetries: 0,
  });
  const deps = {
    http,
    cfg: { apiKey: 'k', planTier: 'delayed' as const, now: () => at },
    store,
    now: () => at,
  };
  return { deps, log };
}

describe('snapshotTickers', () => {
  it('strip funds first, then the starting list, watchlists and holdings, each once', () => {
    const t = snapshotTickers(['NVDA', 'AAPL'], ['AAPL', 'KO']);
    expect(t.slice(0, 5)).toEqual(['SPY', 'QQQ', 'IWM', 'DIA', 'GLD']);
    expect(t.slice(-2)).toEqual(['AAPL', 'KO']);
    expect(new Set(t).size).toBe(t.length);
    // 5 strip funds, 10 starting stocks (the 4 core funds are among the strip funds), AAPL and KO.
    expect(t).toHaveLength(17);
  });
});

describe('runMassiveQuotesJob', () => {
  it('just after the early close: stores the day close stamped at the close, as delayed data', async () => {
    const at = new Date('2026-11-27T18:10:00Z'); // 13:10 ET, 10 minutes after the 13:00 early close
    const t = setup(at);
    const run = await runMassiveQuotesJob(t.deps);
    expect(run.status).toBe('ok');
    expect(t.log.urls).toHaveLength(1);
    expect(t.log.urls[0]).toContain(
      '/v2/snapshot/locale/us/markets/stocks/tickers?tickers=SPY%2CQQQ',
    );
    const spy = t.log.quotes.find((q) => q.ticker === 'SPY');
    expect(spy?.price).toBe(728.32);
    // The snapshot said 22:00 UTC (after-hours); the price is the close, so it is stamped 18:00 UTC.
    expect(spy?.priceTime).toBe('2026-11-27T18:00:00.000Z');
    expect(t.log.status[0]).toMatchObject({
      source: 'massive_quotes',
      planTier: 'delayed',
      state: 'delayed',
    });
    expect(t.log.status[0]?.note).toMatch(
      /^4 of 17 delayed quotes .*; no price yet: QQQ, IWM, DIA,/,
    );
    expect(t.log.runs[0]?.job).toBe('massive-quotes');
  });
  // Seen live on 2026-11-30: the window ended 15 minutes after the close, so the last run (16:10 ET) stored the
  // 15-minute-delayed 15:55 ET price and the close never arrived. The window now outlasts the delay.
  it('keeps polling until the delayed snapshot has passed the close, then stops', () => {
    const holidays = upcoming.data as UpcomingRow[];
    const at = (iso: string) => quoteWindow(holidays, new Date(iso));
    for (const iso of ['2026-11-24T21:10:00Z', '2026-11-24T21:20:00Z', '2026-11-24T21:30:00Z']) {
      const w = at(iso); // 16:10, 16:20 and 16:30 ET
      expect(w.skip).toBeNull();
      expect(w.sessionClose?.toISOString()).toBe('2026-11-24T21:00:00.000Z');
    }
    expect(at('2026-11-24T21:40:00Z').skip).toBe('outside the regular session (after-hours)'); // 16:40 ET
  });
  it('outside the session: records skipped and calls nothing', async () => {
    const t = setup(new Date('2026-11-28T16:00:00Z')); // Saturday
    const run = await runMassiveQuotesJob(t.deps);
    expect(run.status).toBe('skipped');
    expect(t.log.urls).toHaveLength(0);
    expect(t.log.quotes).toHaveLength(0);
  });
  it('a refused request writes nothing and fails the run, so the silence shows', async () => {
    const t = setup(
      new Date('2026-11-24T15:00:00Z'),
      403,
      '{"status":"NOT_AUTHORIZED","message":"plan"}',
    );
    const run = await runMassiveQuotesJob(t.deps);
    expect(run.status).toBe('error');
    expect(t.log.quotes).toHaveLength(0);
    expect(t.log.status).toHaveLength(0);
  });
  // Seen live on 2026-11-30: at 09:30, 09:35 and 09:40 ET the 15-minute-delayed snapshot had no trade of the day.
  it('in the first 15 minutes after the open the delay has not reached the open: skipped, no call', async () => {
    const t = setup(new Date('2026-11-24T14:35:00Z')); // 09:35 ET
    const run = await runMassiveQuotesJob(t.deps);
    expect(run.status).toBe('skipped');
    expect(run.details).toMatchObject({
      skipped: 'the 15-minute delay has not reached the open yet',
    });
    expect(t.log.urls).toHaveLength(0);
  });
  it('an empty snapshot a few minutes later is still expected; later in the day it is an error', async () => {
    const empty = JSON.stringify({ status: 'OK', count: 0, tickers: [] });
    const early = setup(new Date('2026-11-24T14:47:00Z'), 200, empty); // 09:47 ET
    expect((await runMassiveQuotesJob(early.deps)).status).toBe('skipped');
    const late = setup(new Date('2026-11-24T16:00:00Z'), 200, empty); // 11:00 ET
    expect((await runMassiveQuotesJob(late.deps)).status).toBe('error');
  });
});
