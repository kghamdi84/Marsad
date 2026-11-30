import { describe, expect, it } from 'vitest';
import { CHART_PRESETS, DEFAULT_CHART_PREFS, presetOf, toggleLowerPane } from './chartPrefs';

describe('lower panes (ADR 0061): one at a time', () => {
  it('turns one on and off', () => {
    const on = toggleLowerPane(DEFAULT_CHART_PREFS, 'macd');
    expect(on.macd).toBe(true);
    expect(toggleLowerPane(on, 'macd').macd).toBe(false);
  });
  it('a second turns the first off', () => {
    const rsi = { ...DEFAULT_CHART_PREFS, rsi: true };
    expect(toggleLowerPane(rsi, 'atr')).toMatchObject({ rsi: false, macd: false, atr: true });
    expect(toggleLowerPane({ ...DEFAULT_CHART_PREFS, atr: true }, 'rsi')).toMatchObject({
      rsi: true,
      atr: false,
    });
  });
  it('leaves the price lines and levels alone', () => {
    const r = toggleLowerPane({ ...DEFAULT_CHART_PREFS, rsi: true }, 'atr');
    expect(r).toMatchObject({ sma50: true, sma200: true, volume: true, levels: true });
  });
});

describe('presets (ADR 0061)', () => {
  it('Clean is the default: averages, volume and the nearest levels, no lower pane', () => {
    expect(CHART_PRESETS.clean).toEqual(DEFAULT_CHART_PREFS);
    expect(DEFAULT_CHART_PREFS).toMatchObject({
      sma50: true,
      sma200: true,
      volume: true,
      levels: true,
      allLevels: false,
      ema20: false,
      rsi: false,
      macd: false,
      atr: false,
    });
  });
  it('names the preset a choice matches, or none for a custom mix', () => {
    expect(presetOf(DEFAULT_CHART_PREFS)).toBe('clean');
    expect(presetOf(CHART_PRESETS.detailed)).toBe('detailed');
    expect(presetOf({ ...DEFAULT_CHART_PREFS, atr: true })).toBeNull();
  });
});
