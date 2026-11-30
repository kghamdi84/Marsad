/**
 * The Regime grid's summary cards and their detail pages (ADR 0060). A module of its own, imported only by those
 * lazily loaded pages, so these strings stay out of the app's entry chunk (bundle budget, ADR 0053).
 */
export const regimeCards = {
  back: 'Back to Regime',
  detailSubtitle: 'Every figure on this page comes from the same stored rows as its summary card.',
  history: 'History',
  historyTable: (title: string) => `${title}: the last values`,
  colDate: 'Date',
  sources: {
    recession: 'FRED',
    fearGreed: 'Marsad fear-greed-1',
    capitulation: 'Marsad capitulation-1',
    study: 'FRED SP500, event-study-2',
    breadth: 'Massive grouped daily',
    rotation: 'Massive daily bars',
    geopolitics: 'Massive news, Caldara and Iacoviello, FRED',
    quality: 'SEC filings, Massive closes',
    measures: 'FRED',
  },
  recessionWhy: (triggered: number, available: number) =>
    available === 5
      ? `${triggered} of 5 signals triggered`
      : `${triggered} of ${available} available signals triggered (5 in total)`,
  recessionGap: (missing: number) =>
    `${missing} of 5 signals have no data, so the level rests on fewer inputs.`,
  fgMonthAgo: 'A month ago',
  fgWhy: (n: number) => `${n} of 7 components`,
  fgMissing: (n: number) => `${n} of 7 components unavailable, so the score rests on fewer inputs.`,
  fgPartial: (date: string, n: number) =>
    `${date} has only ${n} of 7 components so far; this is the newest complete enough day.`,
  capIncomplete: 'Incomplete',
  capWhy: (met: number) => `${met} of 4 conditions met`,
  capMissing: (n: number) =>
    `${n} of 4 inputs have no data stored; the watch is on only when all 4 are met.`,
  capBear: 'Bear case: high volatility can last for weeks while prices keep falling (2008, 2022).',
  studyHeadline: (cond: string) => `Today: ${cond}`,
  studyRow: (h: number) => `${h} sessions`,
  studyMedian: (median: string, n: number) => `Median ${median} · n = ${n}`,
  studyFew: (n: number) => `Insufficient history (${n} of 30)`,
  studyNone: 'Not computed yet',
  breadthHeadline: (pct: string) => `${pct} above their 200-day`,
  breadthAbove50: 'Above their 50-day average',
  breadthAbove200: 'Above their 200-day average',
  breadthNet: 'New highs minus new lows',
  breadthUp: 'Share of volume in advancing names',
  breadthMembers: (n: number) => `Marsad universe, ${n} members (not official index breadth)`,
  rotationHeadline: (lead: string, lag: string) => `${lead} leads, ${lag} lags`,
  rotationWhy: '1 month against SPY',
  geoHeadline: (topic: string, ratio: string) => `${topic} ${ratio}`,
  geoWhy: 'The busiest news topic this week against its usual pace',
  geoNoTopic: 'No topic counts yet',
  qualityHeadline: (passed: number, eligible: number) => `${passed} pass of ${eligible} screened`,
  qualityWhy: (fy: number) => `Fiscal ${fy} figures from SEC filings`,
  qualityTop: 'Highest ranked',
  qualityNone: 'Not screened yet',
  percentileOf: (ordinal: string) => `${ordinal} percentile of the past year`,
  unavailable: 'Data unavailable',
  notYet: 'Not computed yet',
} as const;
