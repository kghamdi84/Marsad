import { expect, test } from '@playwright/test';
import { scanAfterEach, seedSession } from './helpers';

scanAfterEach();

// Search with delayed prices (ADR 0060): the palette lists stocks and ETFs with their price, type and label.

test('palette: typing a ticker lists it under Stocks and ETFs with its delayed price; Enter on it opens Study', async ({
  page,
}) => {
  await seedSession(page, 'aal2');
  // 10:20 ET on Tuesday 2026-11-24, in the session.
  await page.clock.setFixedTime(new Date('2026-11-24T15:20:00Z'));
  await page.route('**/rest/v1/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/rest/v1/rpc/search_tickers**', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          ticker: 'SPY',
          name: 'State Street SPDR S&P 500 ETF Trust',
          kind: 'ETF',
          cik: '0000884394',
          figi: 'BBG000BDTBL9',
          price: 728.32,
          previous_close: 716.7,
          change: 0.016213,
          quote_kind: 'snapshot',
          price_time: '2026-11-24T15:00:00Z',
          fetched_at: '2026-11-24T15:15:00Z',
          plan_tier: 'delayed',
        },
      ]),
    }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('/');
  const pal = page.getByRole('dialog', { name: 'Command palette' });
  await expect(pal.getByRole('combobox')).toBeFocused();
  await page.keyboard.type('spy');
  const market = pal.getByRole('group', { name: 'Stocks and ETFs' });
  const spy = market.getByRole('option', { name: /SPY/ });
  await expect(spy).toContainText('State Street SPDR S&P 500 ETF Trust');
  await expect(spy).toContainText('728.32');
  await expect(spy).toContainText('▲ +1.62%');
  await expect(spy).toContainText('Delayed 15 min');
  await expect(pal).not.toContainText(/\blive\b/i);
  await spy.click();
  await expect(pal).toBeHidden();
  await expect(page).toHaveURL(/\/study\/SPY$/);
});
