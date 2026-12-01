import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';
import { openSection, seedSession, scanAfterEach, studyTab } from './helpers';

scanAfterEach();

/** 260 weekday bars ending on `last`, rising 0.5 a day so every average and the trend are defined. */
function bars(last: string) {
  const out: Record<string, unknown>[] = [];
  const d = new Date(`${last}T00:00:00Z`);
  while (out.length < 260) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
      // k counts back from the last bar, so the last close is 300 and the one before it 299.5.
      const k = out.length;
      const close = 300 - k * 0.5;
      out.unshift({
        date: d.toISOString().slice(0, 10),
        open: close - 1,
        high: close + 2,
        low: close - 2,
        close,
        volume: 1_000_000 + k,
        vwap: close,
      });
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return out;
}

const filings = [
  {
    accession: '0001045810-26-000090',
    form: '8-K',
    filing_date: '2026-11-23',
    accepted_at: '2026-11-23T13:57:54Z',
    primary_document: 'nvda-20261122.htm',
    items: ['5.02', '9.01'],
  },
  {
    accession: '0001696841-26-000016',
    form: '4',
    filing_date: '2026-11-23',
    accepted_at: '2026-11-23T21:54:28Z',
    primary_document: 'xslF345X06/wk-form4_1795470863.xml',
    items: [],
  },
];

function json(route: Route, body: unknown) {
  const wantsObject = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
  const payload = wantsObject && Array.isArray(body) ? (body[0] ?? null) : body;
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(payload),
  });
}

async function mock(page: Page, lastBar: string, withFilings = true) {
  await seedSession(page, 'aal2');
  // 20:00 ET on Tuesday 2026-11-24: that day's session has finished, so its bar is expected.
  await page.clock.setFixedTime(new Date('2026-11-25T01:00:00Z'));
  await page.route('**/rest/v1/daily_bars**', (r) => json(r, bars(lastBar)));
  await page.route('**/rest/v1/instruments**', (r) =>
    json(r, [{ cik: '0001045810', name: 'NVIDIA CORP' }]),
  );
  await page.route('**/rest/v1/filings**', (r) => json(r, withFilings ? filings : []));
  await page.route('**/rest/v1/splits**', (r) => json(r, []));
  await page.route('**/rest/v1/market_holidays**', (r) => json(r, []));
  // The data panels load on their own. Empty by default; tests that care register their own rows after this.
  for (const table of [
    'financial_facts',
    'insider_filings',
    'insider_transactions',
    'news_articles',
    'short_interest',
    'short_volume',
    'dividends',
    // The company brief's own inputs (company-brief-1).
    'annual_sections',
    'quarterly_sections',
    'regime_daily',
    'watchlist_items',
    'holdings',
    'strength_rank_daily',
    'halts',
    'alerts',
  ])
    await page.route(`**/rest/v1/${table}**`, (r) => json(r, []));
}

test('the company page shows the summary, a drawn chart, labelled filings and honest placeholders', async ({
  page,
}) => {
  await mock(page, '2026-11-24');
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/study/NVDA');

  await expect(page.getByRole('heading', { name: /NVDA/ })).toBeVisible();
  await expect(page.getByText('NVIDIA CORP')).toBeVisible();

  // Summary: last close $300.00, up 0.17% (a 299.50 prior close), trend and provenance in words.
  await expect(page.getByText('$300.00').first()).toBeVisible();
  await expect(page.getByText('▲ +0.17%')).toBeVisible();
  // The trend in words (ADR 0061 final review): 300 against SMA 50 287.75 (300 - 0.5 x 24.5) and SMA 200 250.25.
  await expect(page.getByTestId('chart-lines')).toContainText(
    '4.3% above the 50-day average ($287.75) and 19.9% above the 200-day ($250.25)',
  );
  await expect(
    page.getByText(/Source: Massive daily bars, end-of-day, split-adjusted/),
  ).toBeVisible();
  await expect(page.getByText('Daily bars up to date: last session 24 Nov 2026')).toBeVisible();

  // The chart really draws (canvas elements exist and have size).
  const canvas = page
    .getByRole('figure', { name: /Daily candlestick chart for NVDA, last bar 2026-11-24/ })
    .locator('canvas')
    .first();
  await expect(canvas).toBeVisible();
  expect((await canvas.boundingBox())?.width).toBeGreaterThan(300);
  // Pointing at the chart shows the day and close under the crosshair (the brief sits above it, so scroll first).
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (box) await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await expect(page.getByTestId('chart-readout')).toHaveText(
    /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} · \d+\.\d{2}$/,
  );

  // The chart card (ADR 0061): one Indicators control on the Clean preset; its sheet holds the lines, one lower pane
  // (RSI 14 with its value: a steady rise has no losses, so 100.0), levels and events. The range stays outside it.
  await page.getByRole('button', { name: /^Indicators/ }).click();
  const sheet = page.getByRole('region', { name: 'Indicators and events' });
  await expect(sheet.getByRole('radio', { name: 'Clean' })).toBeChecked();
  await expect(sheet.getByRole('checkbox', { name: 'SMA 50' })).toBeChecked();
  await expect(sheet.getByRole('radio', { name: 'RSI 14: 100.0' })).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Chart range' }).getByRole('button', { name: '1Y' }),
  ).toHaveAttribute('aria-pressed', 'true');
  // The three lines under the chart (chart-summary-1): the close 0.7% under the 52-week high of 302.00 (300 / 302),
  // ATR 14 of 4.00 (every true range is high minus low, 4), above both averages.
  const chartLines = page.getByTestId('chart-lines');
  await expect(chartLines).toContainText(
    'Close $300.00 (24 Nov 2026) · 0.7% below the 52-week high $302.00',
  );
  await expect(chartLines).toContainText('typical daily range (ATR 14) $4.00, 1.3% of the close');
  await expect(chartLines).toContainText('volume 1.00 times its 20-session average');
  // A steady rise has no repeated turning point, so the side is never blank (ADR 0061 final review): the 1-year low
  // is the low of the first bar in the window, 172.00 (close 174 - 2), 42.7% below 300 and (300 - 172) / 4 = 32.0
  // daily ranges away.
  await expect(page.getByTestId('chart-levels-line')).toContainText(
    'no repeated turning point below; the 1-year low 172.00',
  );
  await expect(page.getByTestId('chart-levels-line')).toContainText(
    'is 42.7% below (about 32.0 daily ranges)',
  );
  await expect(page.getByTestId('short-sma200')).toHaveCount(0);
  // Chart details: the 52-week range (closes rise 0.5 a day for 252 sessions, highs 2 above and lows 2 below) and the
  // readouts, with relative volume the last volume over the 20 before it (1,000,000 / 1,000,010.5).
  await page.locator('summary', { hasText: 'Chart details' }).click();
  await expect(page.getByText(/52-week range \$172\.50 to \$302\.00/)).toBeVisible();
  await expect(page.getByText(/Relative volume: 1\.00x the 20-session average/)).toBeVisible();

  // Events: earnings and splits by default. The 8-K at 08:57 ET pre-market on the 23rd is an "Other 8-K", so it shows
  // once turned on, on the 23rd's bar; its detail line appears when it is picked. F is an 8-K that is not results.
  await sheet.getByRole('checkbox', { name: 'Other 8-Ks' }).check();
  await expect(page.getByText('All chart markers (1)')).toBeVisible();
  await page
    .getByRole('button', { name: '2026-11-23: 8-K: Executive or director change (High)' })
    .click();
  await expect(
    page.getByText('F · 23 Nov 2026 · 8-K: Executive or director change (High)'),
  ).toBeVisible();

  // The company brief (company-brief-1), on Company > Overview (ADR 0062): computed by code from stored data.
  await studyTab(page, 'Overview');
  const brief = page.getByRole('region', { name: 'Company brief' });
  await expect(brief.getByText('Code-based checks, not advice')).toBeVisible();
  // Returns from the closes (they rise 0.5 a session to 300.00): 21 sessions 300 / 289.5, 63 sessions 300 / 268.5,
  // 252 sessions 300 / 174. The stubbed SPY bars are the same rows, so SPY shows the same returns.
  const nvdaRow = brief.getByRole('row', { name: /^NVDA/ });
  await expect(nvdaRow).toContainText('▲ +3.6%');
  await expect(nvdaRow).toContainText('▲ +11.7%');
  await expect(nvdaRow).toContainText('▲ +72.4%');
  await expect(brief.getByRole('row', { name: /^SPY/ })).toContainText('▲ +72.4%');
  // The 200-day average of the last 200 closes: 300 - 0.5 x 99.5 = 250.25.
  await expect(
    brief.getByText('Above its 200-day average: close $300.00 against $250.25 on 24 Nov 2026.'),
  ).toBeVisible();
  // Missing inputs say so, never a guess: no facts, no news, no regime, no sector fund set.
  await expect(brief.getByText('Not available').first()).toBeVisible();
  await expect(brief.getByText('No stories stored in 30 days.')).toBeVisible();
  await expect(brief.getByText('Not available: no regime has been computed yet.')).toBeVisible();
  await expect(brief.getByText(/Sector fund: none set/).first()).toBeVisible();
  // The newest 8-K in plain words, with its date and link; Marsad does not forecast.
  await expect(
    brief.getByText(
      'Executive or director change; Attached documents and exhibits (8-K, filed 23 Nov 2026)',
    ),
  ).toBeVisible();
  await expect(brief.getByText('High materiality')).toBeVisible();
  await expect(brief.getByRole('link', { name: 'Filing on SEC' })).toHaveAttribute(
    'href',
    'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm',
  );
  await expect(brief.getByText(/Marsad does not forecast/)).toBeVisible();
  await expect(
    brief.getByText(/Formula company-brief-1 \(reusing snapshot-1, investor-1/),
  ).toBeVisible();

  // Snapshot (squeezed into the Financials tab): no XBRL facts stored here, so the figures say not reported.
  await openSection(page, 'Financials');
  const snapshot = page.getByRole('region', { name: 'Snapshot' });
  await expect(snapshot.getByText('Market value', { exact: true })).toBeVisible();
  await expect(snapshot.getByText('Not reported').first()).toBeVisible();
  // News and filings are tabs of the one company area (squeezed); each is one tap away.
  await studyTab(page, 'News');
  await expect(page.getByRole('heading', { name: 'Latest company news' })).toBeVisible();
  await studyTab(page, 'Filings');
  await expect(page.getByRole('heading', { name: 'Filings and announcements' })).toBeVisible();

  // Anything the free plan cannot give says so, and says what it would take (Overview, open first).
  await studyTab(page, 'Overview');
  await expect(page.getByText('Requires a higher Massive plan.').first()).toBeVisible();
  await expect(
    page.getByText('Earnings against estimates, surprise and implied move'),
  ).toBeVisible();

  // The 8-K is labelled in plain words with its materiality; the Form 4 shows its reporting lag (the Filings tab,
  // which the brief's link opens).
  await brief.getByRole('button', { name: 'Open Filings' }).click();
  await expect(page.getByRole('tab', { name: 'Filings', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Item 5.02: Executive or director change')).toBeVisible();
  await expect(page.getByText('Item 9.01: Attached documents and exhibits')).toBeVisible();
  await expect(page.getByText('High', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText(/Filed within two business days after the trade/).first(),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /View on SEC/ }).first()).toHaveAttribute(
    'href',
    'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm',
  );
  // Quarterly risk factors are built now (ADR 0036): the other half of the risk factor diff toggle.
  await studyTab(page, 'Filings');
  await page.getByRole('button', { name: 'Quarter on quarter (10-Q)' }).click();
  await expect(
    page.getByRole('heading', { name: 'Risk factors, quarter over quarter (10-Q)' }),
  ).toBeVisible();
  await studyTab(page, 'Ownership');
  await expect(page.getByRole('heading', { name: 'Institutional holders (13F)' })).toBeVisible();
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/study.png`, fullPage: true });
});

test('silence never looks like calm: a bar older than the last finished session is labelled stale', async ({
  page,
}) => {
  await mock(page, '2026-11-23');
  await page.goto('/study/NVDA');
  await expect(
    page.getByText('STALE: latest bar is 2026-11-23, expected 2026-11-24'),
  ).toBeVisible();
});

test('an average without enough stored history says so instead of drawing a short line (ADR 0060)', async ({
  page,
}) => {
  await mock(page, '2026-11-24');
  await page.route('**/rest/v1/daily_bars**', (r) => json(r, bars('2026-11-24').slice(-150)));
  await page.goto('/study/NVDA');
  await expect(page.getByTestId('short-sma200')).toHaveText(
    'SMA 200: insufficient history (150 of 200)',
  );
  await expect(page.getByTestId('short-sma50')).toHaveCount(0);
});

test('a ticker with no stored bars says so instead of showing an empty chart', async ({ page }) => {
  await seedSession(page, 'aal2');
  await page.route('**/rest/v1/**', (r) => json(r, []));
  await page.goto('/study/RKLB');
  await expect(page.getByText(/No daily bars stored for this ticker yet/)).toBeVisible();
  await expect(page.getByText(/No company record yet/)).toBeVisible();
  await studyTab(page, 'Filings');
  await expect(page.getByText('No filings stored for this company.')).toBeVisible();
});

test('the Study list opens a company and rejects a bad ticker', async ({ page }) => {
  await seedSession(page, 'aal2');
  await page.route('**/rest/v1/**', (r) => json(r, []));
  await page.goto('/study');
  await expect(page.getByRole('link', { name: 'NVDA' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'SPY' })).toBeVisible();
  await page.getByLabel('Search a ticker or company').fill('nvda; drop');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('alert')).toContainText('is not a valid ticker');
  await page.getByLabel('Search a ticker or company').fill('rklb');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page).toHaveURL(/\/study\/RKLB$/);
});

test('search lists stocks and ETFs with their delayed price while typing; Enter opens a single match (ADR 0060)', async ({
  page,
}) => {
  await mock(page, '2026-11-24');
  await page.goto('/study/NVDA');
  // One call to search_tickers with the cleaned text; the browser never sees the vendor or its key.
  const asked: string[] = [];
  const row = (
    ticker: string,
    name: string,
    kind: string | null,
    price: number | null,
    change: number | null,
  ) => ({
    ticker,
    name,
    kind,
    cik: null,
    figi: null,
    price,
    previous_close: price,
    change,
    quote_kind: price === null ? null : 'snapshot',
    // 16:00 ET close on Tuesday 2026-11-24; the page clock is 20:00 ET that evening.
    price_time: price === null ? null : '2026-11-24T21:00:00Z',
    fetched_at: '2026-11-24T21:05:00Z',
    plan_tier: 'delayed',
  });
  await page.route('**/rest/v1/rpc/search_tickers**', async (r) => {
    const q = (r.request().postDataJSON() as { q: string }).q;
    asked.push(q);
    if (q.toLowerCase() === 'semi')
      return json(r, [
        row('SMH', 'VanEck Semiconductor ETF', 'ETF', 312.5, 0.0123),
        row('AMD', 'Advanced Micro Devices', 'CS', 141.2, -0.0211),
        row('SEMI', 'Old Semi Holdings', null, null, null),
        row('VWAV', 'Tiny Semi Corp', 'CS', 0.0261, -0.3316),
      ]);
    if (q === 'Rocket Lab') return json(r, [row('RKLB', 'Rocket Lab Corp', 'CS', 52.1, 0.031)]);
    return json(r, []);
  });
  // The header's search opens from its icon (ADR 0062).
  await page.getByRole('button', { name: 'Search ticker or company' }).click();
  const search = page.getByRole('searchbox', { name: 'Search ticker or company' });
  await search.fill('semi');
  const matches = page.getByRole('navigation', { name: 'Matching companies' });
  const smh = matches.getByRole('link', { name: /SMH/ });
  await expect(smh).toContainText('VanEck Semiconductor ETF');
  await expect(smh).toContainText('ETF');
  await expect(smh).toContainText('312.50');
  await expect(smh).toContainText('▲ +1.23%');
  await expect(smh).toContainText('Market closed, last value 16:00 ET');
  await expect(matches.getByRole('link', { name: /AMD/ })).toContainText('▼ −2.11%');
  // No stored price reads as unavailable, never zero; a move above 25% asks for a check.
  await expect(matches.getByRole('link', { name: /SEMI/ })).toContainText('Price unavailable');
  await expect(matches.getByRole('link', { name: /VWAV/ })).toContainText('Check');
  await expect(matches).not.toContainText(/live/i);
  expect(asked).toContain('semi');
  // Enter with a single match opens it.
  await search.fill('Rocket Lab');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/study\/RKLB$/);
});

test('the chart draws under the production Content Security Policy, with no violations', async ({
  page,
}) => {
  // The exact policy Netlify sends, read from the deployed headers file. `vite preview` does not apply it,
  // so without this a chart library that needs inline styles would pass every test and break in production.
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  const policy = /Content-Security-Policy: (.+)/.exec(headers)?.[1];
  if (!policy) throw new Error('No Content-Security-Policy in public/_headers');
  const csp = policy.replaceAll('hwdwivilqdydmxhycapy.supabase.co', 'e2e-test-project.supabase.co');

  await mock(page, '2026-11-24');
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { __csp: string[] }).__csp.push(
        `${e.violatedDirective}: ${e.blockedURI}`,
      ),
    );
  });
  await page.route(
    (url) => url.pathname.startsWith('/study'),
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': csp },
      });
    },
  );
  await page.goto('/study/NVDA');
  const canvas = page
    .getByRole('figure', { name: /Daily candlestick chart/ })
    .locator('canvas')
    .first();
  await expect(canvas).toBeVisible();
  expect((await canvas.boundingBox())?.width).toBeGreaterThan(300);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('study: the chart first, then one view at a time behind the top tabs and pills (ADR 0062)', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop',
      'One phone run is enough; the viewport is set here.',
    );
    await mock(page, '2026-11-24');
    await page.goto('/study/NVDA');
    await expect(page.getByRole('heading', { level: 1, name: 'NVDA' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Chart', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await studyTab(page, 'Overview');
    await expect(page.getByRole('region', { name: 'Thesis card' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Institutional holders (13F)' })).toHaveCount(0);
    await studyTab(page, 'Ownership');
    await expect(page.getByRole('heading', { name: 'Institutional holders (13F)' })).toBeVisible();
    // The page never scrolls sideways on a phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
});

test('with Tauric as the quote source, its latest price sits under the Massive close, by Marsad clock (ADR 0041)', async ({
  page,
}) => {
  await mock(page, '2026-11-24');
  await page.route('**/rest/v1/user_settings**', (r) => json(r, [{ quote_source: 'tauric' }]));
  await page.route('**/rest/v1/job_runs**', (r) => json(r, []));
  await page.route('**/rest/v1/price_quotes**', (r) =>
    json(r, [
      {
        ticker: 'NVDA',
        price: 300.4,
        change: 0.003,
        quote_kind: 'snapshot',
        price_time: '2026-11-24T21:00:00Z',
        session_date: '2026-11-24',
        fetched_at: '2026-11-24T21:05:00Z',
      },
    ]),
  );
  await page.goto('/study/NVDA');
  await expect(page.getByText('$300.00').first()).toBeVisible();
  // 20:00 ET, market closed: the quote is the last one of the session, and it is still not called live.
  await expect(page.getByTestId('latest-quote')).toHaveText(
    'Latest from Tauric $300.40 · Market closed, last value 16:00 ET',
  );
});

test('with Tauric chosen, a ticker it does not carry says so under the close (ADR 0041)', async ({
  page,
}) => {
  await mock(page, '2026-11-24');
  await page.route('**/rest/v1/user_settings**', (r) => json(r, [{ quote_source: 'tauric' }]));
  await page.route('**/rest/v1/price_quotes**', (r) => json(r, []));
  await page.route('**/rest/v1/job_runs**', (r) =>
    json(r, [{ details: { notCovered: ['NVDA'] } }]),
  );
  await page.goto('/study/NVDA');
  await expect(page.getByText('$300.00').first()).toBeVisible();
  await expect(page.getByTestId('latest-quote')).toHaveText('Tauric does not cover NVDA');
});
