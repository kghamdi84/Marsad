import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, clampShare, dropPanel, movePanel, parseLayout } from './layout';

describe('watch layout', () => {
  it('repairs a stored layout and falls back on junk', () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('not json')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{"order":["news","x","news"],"shut":["imp","x"],"coFlex":9}')).toEqual({
      order: ['news', 'co', 'imp'],
      shut: ['imp'],
      coFlex: 3,
      feedShut: false,
    });
  });

  it('moves with arrow keys and drops on a target', () => {
    expect(movePanel(['co', 'imp', 'news'], 'co', 1)).toEqual(['imp', 'co', 'news']);
    expect(movePanel(['co', 'imp', 'news'], 'co', -1)).toEqual(['co', 'imp', 'news']);
    expect(dropPanel(['co', 'imp', 'news'], 'co', 'news')).toEqual(['imp', 'news', 'co']);
    expect(dropPanel(['co', 'imp', 'news'], 'news', 'co')).toEqual(['news', 'co', 'imp']);
  });

  it('keeps the overview share between 1 and 3 in quarter steps', () => {
    expect(clampShare(0.2)).toBe(1);
    expect(clampShare(1.6)).toBe(1.5);
    expect(clampShare(2.9)).toBe(3);
    expect(clampShare(Number.NaN)).toBe(DEFAULT_LAYOUT.coFlex);
  });
});
