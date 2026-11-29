import { describe, expect, it } from 'vitest';
import { titlesAr } from './titlesAr';

describe('titlesAr', () => {
  it('has no em dash and no empty translation', () => {
    for (const [en, ar] of Object.entries(titlesAr)) {
      expect(ar, en).not.toBe('');
      expect(ar.includes('—'), en).toBe(false);
    }
  });
  it('keeps form names, tickers and vendor names as written', () => {
    expect(titlesAr['Institutional holders (13F)']).toContain('13F');
    expect(titlesAr['Portfolio vs SPY']).toContain('SPY');
    expect(titlesAr['AI analysis (Tauric AI)']).toContain('Tauric AI');
  });
  it('matches the menu for the pages it names', () => {
    expect(titlesAr['Regime']).toBe('النظام السوقي');
    expect(titlesAr['Journal']).toBe('السجل');
    expect(titlesAr['Screener']).toBe('الفرز');
  });
});
