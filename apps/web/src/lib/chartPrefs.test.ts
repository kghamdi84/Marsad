import { describe, expect, it } from 'vitest';
import { DEFAULT_CHART_PREFS, toggleLowerPane } from './chartPrefs';

describe('lower panes (ADR 0060): at most two at once', () => {
  it('turns one on and off', () => {
    const on = toggleLowerPane(DEFAULT_CHART_PREFS, 'macd');
    expect(on.macd).toBe(true);
    expect(toggleLowerPane(on, 'macd').macd).toBe(false);
  });
  it('a third turns off the first of the others, in drawing order (RSI, MACD, ATR)', () => {
    const two = { ...DEFAULT_CHART_PREFS, rsi: true, macd: true };
    expect(toggleLowerPane(two, 'atr')).toMatchObject({ rsi: false, macd: true, atr: true });
    const other = { ...DEFAULT_CHART_PREFS, macd: true, atr: true };
    expect(toggleLowerPane(other, 'rsi')).toMatchObject({ rsi: true, macd: false, atr: true });
  });
  it('leaves the price lines and levels alone', () => {
    const r = toggleLowerPane({ ...DEFAULT_CHART_PREFS, rsi: true, macd: true }, 'atr');
    expect(r).toMatchObject({ sma50: true, sma200: true, volume: true, levels: true });
  });
});
