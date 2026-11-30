import { describe, expect, it } from 'vitest';
import type { DailyBar } from '@marsad/core';
import {
  buildFeed,
  feedTime,
  filingLabel,
  impactCandidates,
  moveOf,
  newsFilings,
  signedPctText,
} from './home';
import type { StoredFiling } from './watch';

const bar = (date: string, close: number, volume: number): DailyBar => ({
  date,
  open: close,
  high: close,
  low: close,
  close,
  volume,
  vwap: null,
});

describe('moveOf', () => {
  it('computes the 1-day change and the volume against the 20 sessions before it', () => {
    const bars = Array.from({ length: 21 }, (_, i) =>
      bar(`2026-10-${String(i + 1).padStart(2, '0')}`, 100, 1000),
    );
    bars.push(bar('2026-10-22', 90.6, 3100));
    const m = moveOf('ORBT', bars);
    expect(m?.changePct).toBeCloseTo(-9.4, 10);
    expect(m?.volumeRatio).toBeCloseTo(3.1, 10);
    expect(moveOf('X', [bar('2026-10-01', 1, 1)])).toBeNull();
    // Fewer than 20 earlier sessions: no volume ratio, never a guess.
    expect(
      moveOf('Y', [bar('2026-10-01', 10, 5), bar('2026-10-02', 11, 5)])?.volumeRatio,
    ).toBeNull();
  });
});

describe('signedPctText', () => {
  it('uses the arrow, the sign and U+2212', () => {
    expect(signedPctText(11.4)).toBe('▲ +11.4%');
    expect(signedPctText(-9.43)).toBe('▼ −9.4%');
    expect(signedPctText(0.01)).toBe('0.0%');
  });
});

const filing = (over: Partial<StoredFiling>): StoredFiling => ({
  accession: 'a1',
  cik: '1',
  form: '8-K',
  filingDate: '2026-11-27',
  acceptedAt: '2026-11-27T16:52:00.000Z',
  primaryDocument: null,
  items: ['2.02', '9.01'],
  tickers: ['HLX'],
  ...over,
});

describe('impactCandidates and the feed', () => {
  it('keeps only events since the last close, for watched or held tickers', () => {
    const c = impactCandidates({
      filings: [filing({}), filing({ accession: 'old', acceptedAt: '2026-11-25T16:00:00.000Z' })],
      halts: [
        { symbol: 'VRDA', haltedAt: '2026-11-27T16:05:00.000Z', reason: 'T1', resumedAt: null },
      ],
      moves: [{ ticker: 'ORBT', date: '2026-11-27', changePct: -9.4, volumeRatio: 3.1 }],
      summaries: {},
      tickers: ['HLX', 'ORBT'],
      held: new Set(['VRDA']),
      sinceIso: '2026-11-26T21:00:00.000Z',
    });
    expect(c.map((x) => [x.kind, x.ticker, x.held])).toEqual([
      ['halt', 'VRDA', true],
      ['filing', 'HLX', false],
      ['move', 'ORBT', false],
    ]);
  });

  it('labels 8-K items in plain words and orders the feed newest first', () => {
    expect(filingLabel('10-Q', [])).toBe('10-Q');
    expect(filingLabel('8-K', ['2.02'])).toMatch(/results/i);
    const feed = buildFeed({
      filings: [filing({})],
      halts: [
        {
          symbol: 'VRDA',
          haltedAt: '2026-11-27T16:05:00.000Z',
          reason: 'T1 (news pending)',
          resumedAt: '2026-11-27T16:20:00.000Z',
        },
      ],
      alerts: [
        {
          id: 'x',
          ticker: 'ORBT',
          createdAt: '2026-11-27T17:36:00.000Z',
          headline: 'ORBT under 56.00',
        },
      ],
      news: [
        { id: 'n1', title: 'Story', publishedAt: '2026-11-27T17:00:00.000Z', tickers: ['HLX'] },
      ],
      moves: [
        { ticker: 'ORBT', date: '2026-11-26', changePct: -9.4, volumeRatio: 3.1 },
        { ticker: 'TALN', date: '2026-11-26', changePct: 1.2, volumeRatio: 1.4 },
      ],
    });
    expect(feed.map((e) => e.kind)).toEqual(['alert', 'news', 'filing', 'halt', 'halt', 'mover']);
    expect(feed.find((e) => e.id.startsWith('r:'))?.text).toBe(
      'Halt lifted: VRDA, trading resumed at 11:20 ET',
    );
    expect(feed.find((e) => e.kind === 'mover')?.text).toBe('ORBT ▼ −9.4%, volume 3.1× usual');
  });

  it('shows ET clock time for today and a date otherwise', () => {
    const now = new Date('2026-11-27T17:41:00Z');
    expect(feedTime('2026-11-27T17:36:00Z', now)).toBe('12:36');
    expect(feedTime('2026-11-25T17:36:00Z', now)).toBe('25 Nov');
  });
});

describe('newsFilings (ADR 0061)', () => {
  it('lists filings newest first and leaves out one already pinned as Highest impact', () => {
    const old = filing({
      accession: 'a0',
      acceptedAt: '2026-11-26T14:00:00.000Z',
      tickers: ['NVDA'],
    });
    const pinnedOne = filing({ accession: 'a1' });
    const fresh = filing({
      accession: 'a2',
      acceptedAt: '2026-11-27T20:00:00.000Z',
      tickers: ['RKLB'],
    });
    const out = newsFilings(
      [old, pinnedOne, fresh],
      [{ kind: 'filing', ticker: 'HLX', at: '2026-11-27T16:52:00.000Z', form: '8-K' }],
    );
    expect(out.map((f) => f.accession)).toEqual(['a2', 'a0']);
  });
  it('dates a filing without an acceptance time at the close of its filing date', () => {
    const f = filing({ acceptedAt: null, filingDate: '2026-11-25' });
    expect(newsFilings([f], [])[0]?.accession).toBe('a1');
    expect(
      newsFilings(
        [f],
        [{ kind: 'filing', ticker: 'HLX', at: '2026-11-25T21:00:00.000Z', form: '8-K' }],
      ),
    ).toEqual([]);
  });
});
