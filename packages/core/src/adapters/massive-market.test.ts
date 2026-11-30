import { describe, expect, it } from 'vitest';
import market from '../../../../fixtures/massive/snapshot-market-2026-11-30-sample.json';
import session from '../../../../fixtures/massive/snapshot-stocks-2026-11-27.json';
import directory from '../../../../fixtures/massive/reference-tickers-etf-2026-11-30-sample.json';
import { HttpClient, TokenBucket, type Clock, type FetchLike } from '../http.js';
import { fetchMarketSnapshot } from './massive-snapshot.js';
import { fetchTickerDirectory, parseDirectory } from './massive-directory.js';
import type { MassiveConfig } from './massive.js';

const NOW = new Date('2026-11-30T09:40:00Z');
const cfg: MassiveConfig = { apiKey: 'k', planTier: 'delayed', now: () => NOW };

function setup(reply: (url: string) => unknown) {
  const urls: string[] = [];
  const clock: Clock = { now: () => NOW.getTime(), sleep: () => Promise.resolve() };
  const fetch: FetchLike = (url) => {
    urls.push(url);
    return Promise.resolve({
      status: 200,
      headers: { get: () => null },
      text: () => Promise.resolve(JSON.stringify(reply(url))),
    });
  };
  return {
    http: new HttpClient({ fetch, clock, bucket: new TokenBucket(100, 100, clock), maxRetries: 0 }),
    urls,
  };
}

// Expected values were read from the recorded files by eye, not from the adapters (ADR 0060).
describe('whole-market snapshot (real responses)', () => {
  it('asks for every ticker (no ticker list) and gives no price before the open, never a zero', async () => {
    const { http, urls } = setup(() => market.body);
    const r = await fetchMarketSnapshot(http, cfg);
    expect(urls[0]).toMatch(/\/v2\/snapshot\/locale\/us\/markets\/stocks\/tickers$/);
    // 04:35 ET on 2026-11-30: the day bar is cleared for every ticker, so nothing is priced; stored rows keep their
    // last session's price.
    expect(r.ok && r.data.value).toEqual([]);
  });

  it('prices each ticker in session from its day close, with the change computed from the two closes', async () => {
    const { http } = setup(() => session.body);
    const r = await fetchMarketSnapshot(http, cfg);
    if (!r.ok) throw new Error('expected data');
    const spy = r.data.value?.find((q) => q.ticker === 'SPY');
    expect(spy).toMatchObject({ price: 728.32, previousClose: 716.7, quoteKind: 'snapshot' });
    expect(spy?.change).toBeCloseTo(728.32 / 716.7 - 1, 10);
    expect(r.data.provenance.endpoint).toBe('/v2/snapshot/locale/us/markets/stocks/tickers');
  });

  it('drops tickers outside the listed format', async () => {
    const body = {
      ...session.body,
      tickers: [
        ...session.body.tickers,
        { ...session.body.tickers[0], ticker: 'x:bad' },
        { ...session.body.tickers[0], ticker: 'TOOLONGTICKER' },
      ],
    };
    const { http } = setup(() => body);
    const r = await fetchMarketSnapshot(http, cfg);
    expect(r.ok && r.data.value?.map((q) => q.ticker)).toEqual(
      session.body.tickers.map((t) => t.ticker),
    );
  });
});

describe('ticker directory (real response, ETFs)', () => {
  it('keeps names, types and identifiers; a missing CIK stays null and the FIGI identifies the fund', () => {
    expect(parseDirectory(directory.body.results, 'ETF')).toEqual([
      {
        ticker: 'SPY',
        name: 'State Street SPDR S&P 500 ETF Trust',
        type: 'ETF',
        cik: '0000884394',
        compositeFigi: 'BBG000BDTBL9',
        shareClassFigi: 'BBG001S72SM3',
        primaryExchange: 'ARCX',
      },
      {
        ticker: 'SPYA',
        name: 'Twin Oak Endure ETF',
        type: 'ETF',
        cik: null,
        compositeFigi: 'BBG01V9WRHX7',
        shareClassFigi: 'BBG01V9WRJT8',
        primaryExchange: 'BATS',
      },
      {
        ticker: 'SPYC',
        name: 'Simplify US Equity PLUS Convexity ETF',
        type: 'ETF',
        cik: '0001810747',
        compositeFigi: 'BBG00X4STNM5',
        shareClassFigi: 'BBG00X4STPH6',
        primaryExchange: 'ARCX',
      },
    ]);
  });

  it('skips rows of another type and rows without a name', () => {
    const rows = [
      { ...directory.body.results[0], type: 'CS' },
      { ...directory.body.results[1], name: '' },
    ];
    expect(parseDirectory(rows, 'ETF')).toEqual([]);
  });

  it('pages through the type with 1,000 a page', async () => {
    const { http, urls } = setup(() => ({ ...directory.body, next_url: undefined }));
    const r = await fetchTickerDirectory(http, cfg, 'ETF');
    expect(urls[0]).toContain(
      '/v3/reference/tickers?market=stocks&type=ETF&active=true&limit=1000',
    );
    expect(r.ok && r.data.value?.length).toBe(3);
  });
});
