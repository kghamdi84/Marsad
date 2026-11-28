import { describe, expect, it } from 'vitest';
import { filterPalette, type PaletteItem } from './CommandPalette';

const item = (id: string, group: PaletteItem['group'], label: string): PaletteItem => ({
  id,
  group,
  label,
  run: () => undefined,
});
const items = [item('p:ask', 'pages', 'Ask'), item('t:NVDA', 'tickers', 'Quick look: NVDA')];
const adhoc = (tk: string) => [item(`q:${tk}`, 'tickers', `Quick look: ${tk}`)];

describe('filterPalette', () => {
  it('puts a page that matches before a typed ticker, and adds no duplicate for a known ticker', () => {
    expect(filterPalette(items, 'Ask', adhoc).map((i) => i.id)).toEqual(['p:ask', 'q:ASK']);
    expect(filterPalette(items, 'nvda', adhoc).map((i) => i.id)).toEqual(['t:NVDA']);
    expect(filterPalette(items, 'rklb', adhoc).map((i) => i.id)).toEqual(['q:RKLB']);
    expect(filterPalette(items, '', adhoc)).toHaveLength(2);
    expect(filterPalette(items, 'what is 2+2', adhoc)).toEqual([]);
  });
});
