import { describe, expect, it } from 'vitest';
import recorded from '../../fixtures/massive/snapshot-stocks-2026-11-27.json';
import directory from '../../fixtures/massive/reference-tickers-etf-2026-11-30-sample.json';
import upcoming from '../../fixtures/massive/market-status-upcoming.json';
import {
  HttpClient,
  TokenBucket,
  type Clock,
  type DirectoryTicker,
  type FetchLike,
  type JobRunRecord,
  type SnapshotQuote,
  type UpcomingRow,
} from '@marsad/core';
import {
  MIN_MARKET_QUOTES,
  runDirectoryJob,
  runMarketQuotesJob,
  type MarketStore,
} from './market-jobs.js';
import type { SourceStatusUpdate } from './store.js';

/** The recorded session snapshot, repeated under made-up tickers so it reads as a whole market. */
function wholeMarket(n: number) {
  const base = recorded.body.tickers;
  const tickers = Array.from({ length: n }, (_, i) => {
    const row = base[i % base.length] as (typeof base)[number];
    return i < base.length ? row : { ...row, ticker: `T${i}` };
  });
  return { ...recorded.body, tickers, count: n };
}

function setup(at: Date, reply: (url: string) => unknown) {
  const log = {
    runs: [] as JobRunRecord[],
    status: [] as SourceStatusUpdate[],
    quotes: [] as SnapshotQuote[],
    directory: [] as DirectoryTicker[],
    urls: [] as string[],
  };
  const store: MarketStore = {
    getHolidays: () => Promise.resolve(upcoming.data as UpcomingRow[]),
    upsertMarketQuotes: (q) => {
      log.quotes.push(...q);
      return Promise.resolve(q.length);
    },
    upsertDirectory: (d) => {
      log.directory.push(...d);
      return Promise.resolve(d.length);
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
      status: 200,
      headers: { get: () => null },
      text: () => Promise.resolve(JSON.stringify(reply(url))),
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

describe('whole-market quotes for search (ADR 0060)', () => {
  it('outside the session it calls nothing and records skipped', async () => {
    const t = setup(new Date('2026-11-28T16:00:00Z'), () => wholeMarket(2000)); // Saturday
    const run = await runMarketQuotesJob(t.deps);
    expect(run).toMatchObject({ job: 'massive-market-quotes', status: 'skipped' });
    expect(t.log.urls).toEqual([]);
    expect(t.log.runs).toHaveLength(1);
  });

  it('after the early close it stores every priced ticker, stamped at the close, with its own source status', async () => {
    // 13:10 ET on 2026-11-27, 10 minutes after the 13:00 early close.
    const t = setup(new Date('2026-11-27T18:10:00Z'), () => wholeMarket(2000));
    const run = await runMarketQuotesJob(t.deps);
    expect(run.status).toBe('ok');
    expect(t.log.urls[0]).toMatch(/\/v2\/snapshot\/locale\/us\/markets\/stocks\/tickers$/);
    expect(t.log.quotes).toHaveLength(2000);
    const spy = t.log.quotes.find((q) => q.ticker === 'SPY');
    expect(spy).toMatchObject({ price: 728.32, priceTime: '2026-11-27T18:00:00.000Z' });
    expect(t.log.status[0]).toMatchObject({ source: 'massive_market', planTier: 'delayed' });
  });

  it('a response with fewer than the minimum priced tickers is an error, not a quiet market', async () => {
    const t = setup(new Date('2026-11-27T18:10:00Z'), () => recorded.body);
    const run = await runMarketQuotesJob(t.deps);
    expect(run.status).toBe('error');
    expect(run.error).toContain(`expected at least ${MIN_MARKET_QUOTES}`);
    expect(t.log.quotes).toEqual([]);
  });
});

describe('ticker directory (ADR 0060)', () => {
  it('reads stocks, ETFs and ADRs, keeps one row per ticker, and records the counts', async () => {
    const t = setup(new Date('2026-11-30T05:30:00Z'), (url) => {
      const type = /type=([A-Z]+)/.exec(url)?.[1];
      const rows = directory.body.results.map((r) => ({ ...r, type }));
      return { status: 'OK', results: rows };
    });
    const run = await runDirectoryJob(t.deps);
    expect(run.status).toBe('ok');
    expect(t.log.urls.map((u) => /type=([A-Z]+)/.exec(u)?.[1])).toEqual(['CS', 'ETF', 'ADRC']);
    // The same three tickers under each type: the first (common stock) row wins.
    expect(t.log.directory.map((d) => [d.ticker, d.type])).toEqual([
      ['SPY', 'CS'],
      ['SPYA', 'CS'],
      ['SPYC', 'CS'],
    ]);
    expect(run.details).toEqual({ CS: 3, ETF: 3, ADRC: 3 });
  });

  it('an empty type is an error', async () => {
    const t = setup(new Date('2026-11-30T05:30:00Z'), () => ({ status: 'OK', results: [] }));
    const run = await runDirectoryJob(t.deps);
    expect(run.status).toBe('error');
    expect(t.log.directory).toEqual([]);
  });
});
