import { t } from '../../strings';

const r = t.regime;

/**
 * The Regime cards and their detail pages (ADR 0060): each slug is a page at `/markets/regime/$card`; `heading`
 * is the id of the summary card's heading on the grid, so Back returns to it and moves focus there.
 */
export const REGIME_CARDS = {
  recession: { title: r.recession.title, heading: 'recession' },
  'fear-greed': { title: r.fearGreed.title, heading: 'fear-greed' },
  capitulation: { title: r.capitulation.title, heading: 'capitulation' },
  'event-study': { title: r.study.title, heading: 'study' },
  breadth: { title: r.breadth.title, heading: 'breadth' },
  rotation: { title: r.rotation.title, heading: 'rotation' },
  geopolitics: { title: r.geopolitics.title, heading: 'geopolitics' },
  quality: { title: r.quality.title, heading: 'quality' },
  volatility: { title: r.volatility.title, heading: 'volatility' },
  credit: { title: r.credit.title, heading: 'credit' },
  uncertainty: { title: r.uncertainty.title, heading: 'uncertainty' },
} as const;

export type RegimeCard = keyof typeof REGIME_CARDS;

export const isRegimeCard = (s: string): s is RegimeCard => Object.hasOwn(REGIME_CARDS, s);
