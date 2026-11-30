import { priceLevels, type DailyBar, type PriceLevel } from '@marsad/core';

/**
 * The nearest support and resistance (levels-2) for Watch's company overview. Loaded on demand (a dynamic import),
 * so the levels code stays out of the app's entry chunk (bundle budget, ADR 0053 and ADR 0060).
 */
export function nearestLevels(bars: readonly DailyBar[]): {
  support: PriceLevel | null;
  resistance: PriceLevel | null;
} {
  const lv = priceLevels(bars).levels;
  const pick = (kind: 'support' | 'resistance') =>
    lv
      .filter((l) => l.kind === kind)
      .sort((a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct))[0] ?? null;
  return { support: pick('support'), resistance: pick('resistance') };
}
