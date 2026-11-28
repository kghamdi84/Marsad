import { describe, expect, it } from 'vitest';
import {
  WATCH_IMPACT_VERSION,
  rankWatchImpact,
  scoreWatchImpact,
  type WatchImpactCandidate,
} from './impact.js';

const TODAY = '2026-11-27';
const at = (hhmm: string) => `2026-11-27T${hhmm}:00Z`;

describe('scoreWatchImpact (impact-1 thresholds, hand-checked)', () => {
  it('halts are High; 8-K items set the level by materiality; low items are left out', () => {
    expect(scoreWatchImpact({ kind: 'halt', ticker: 'A', at: at('16:05') }, TODAY)).toEqual({
      level: 'High',
      score: 100,
    });
    // 1.05 (cybersecurity incident) is high materiality; 1.01 (material agreement) medium; 8.01 low.
    expect(
      scoreWatchImpact(
        { kind: 'filing', ticker: 'A', at: null, form: '8-K', items: ['1.05'] },
        TODAY,
      ),
    ).toEqual({ level: 'High', score: 90 });
    expect(
      scoreWatchImpact(
        { kind: 'filing', ticker: 'A', at: null, form: '8-K', items: ['1.01', '9.01'] },
        TODAY,
      ),
    ).toEqual({ level: 'Medium', score: 60 });
    expect(
      scoreWatchImpact(
        { kind: 'filing', ticker: 'A', at: null, form: '8-K', items: ['8.01'] },
        TODAY,
      ),
    ).toBeNull();
    expect(
      scoreWatchImpact({ kind: 'filing', ticker: 'A', at: null, form: '10-Q' }, TODAY),
    ).toEqual({
      level: 'Medium',
      score: 50,
    });
  });

  it('a move counts only when volume confirms it, at the exact thresholds', () => {
    const move = (changePct: number, volumeRatio: number): WatchImpactCandidate => ({
      kind: 'move',
      ticker: 'A',
      at: null,
      changePct,
      volumeRatio,
    });
    expect(scoreWatchImpact(move(-5, 2), TODAY)).toEqual({ level: 'High', score: 85 });
    expect(scoreWatchImpact(move(9.4, 1.9), TODAY)).toEqual({ level: 'Medium', score: 55 });
    expect(scoreWatchImpact(move(3, 1.5), TODAY)).toEqual({ level: 'Medium', score: 55 });
    expect(scoreWatchImpact(move(2.99, 4), TODAY)).toBeNull();
    expect(scoreWatchImpact(move(12, 1.2), TODAY)).toBeNull();
  });

  it('results due: today or tomorrow High, within 7 days Medium, past or later left out; held adds 10', () => {
    const e = (date: string, held = false): WatchImpactCandidate => ({
      kind: 'earnings',
      ticker: 'A',
      at: null,
      date,
      held,
    });
    expect(scoreWatchImpact(e('2026-11-28'), TODAY)).toEqual({ level: 'High', score: 75 });
    expect(scoreWatchImpact(e('2026-12-01', true), TODAY)).toEqual({ level: 'Medium', score: 55 });
    expect(scoreWatchImpact(e('2026-12-05'), TODAY)).toBeNull();
    expect(scoreWatchImpact(e('2026-11-26'), TODAY)).toBeNull();
  });
});

describe('rankWatchImpact', () => {
  it('orders by score, then newer first, keeps one row per ticker and kind, and stops at five', () => {
    const items = rankWatchImpact(
      [
        { kind: 'filing', ticker: 'MRDN', at: at('15:14'), form: '8-K', items: ['1.01'] },
        { kind: 'move', ticker: 'ORBT', at: at('17:26'), changePct: -9.4, volumeRatio: 3.1 },
        { kind: 'halt', ticker: 'VRDA', at: at('16:05') },
        { kind: 'filing', ticker: 'HLX', at: at('16:52'), form: '8-K', items: ['1.05'] },
        { kind: 'filing', ticker: 'HLX', at: at('16:58'), form: '8-K', items: ['1.05'] },
        { kind: 'earnings', ticker: 'NOVA', at: null, date: '2026-12-01', held: true },
        { kind: 'move', ticker: 'TALN', at: null, changePct: 1.2, volumeRatio: 1.4 },
        { kind: 'filing', ticker: 'CIRR', at: at('15:00'), form: '10-Q' },
      ],
      TODAY,
    );
    expect(items.map((i) => [i.ticker, i.level, i.score])).toEqual([
      ['VRDA', 'High', 100],
      ['HLX', 'High', 90],
      ['ORBT', 'High', 85],
      ['MRDN', 'Medium', 60],
      ['NOVA', 'Medium', 55],
    ]);
    // The newer of the two HLX filings is the one kept.
    expect(items[1]?.at).toBe(at('16:58'));
    expect(items.every((i) => i.version === WATCH_IMPACT_VERSION)).toBe(true);
  });
});
