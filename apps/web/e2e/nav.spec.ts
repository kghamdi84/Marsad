import { expect, test, type Locator, type Page } from '@playwright/test';
import { scanAfterEach, seedSession } from './helpers';

scanAfterEach();

// Home redesign navigation (Claude Design handoff, 2026-11-28): a left menu of every page, 220 px expanded or
// 56 px as icons (forced under 1200 px), a drawer on phones; g-shortcuts, `[` and the command palette.

async function empty(page: Page) {
  await seedSession(page, 'aal2');
  await page.route('**/rest/v1/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  // The Ask function, before its key is added.
  await page.route('**/functions/v1/**', (r) =>
    r.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ state: 'not-configured', budget: null }),
    }),
  );
}

/** Each link's accessible name, in order: its aria-label when it has one (icons), else its text. */
const names = (links: Locator) =>
  links.evaluateAll((els) =>
    els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()),
  );

const ORDER = [
  'Watch',
  'Markets',
  'Portfolio',
  'Screener',
  'Study',
  'Journal',
  'Lab',
  'Alerts',
  'Regime',
  'Ask',
  'Status',
  'Settings',
];

test('desktop: the left menu lists every page in order; g-shortcuts, [ and the palette work', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'iPad width forces icons; covered below.');
  await empty(page);
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main menu' });
  await expect(nav.getByRole('link')).toHaveCount(12);
  expect(await names(nav.getByRole('link'))).toEqual(ORDER);
  await expect(nav.getByRole('link', { name: 'Watch' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'Portfolio' }).click();
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(nav.getByRole('link', { name: 'Portfolio' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  for (const [letter, path] of [
    ['m', /\/markets$/],
    ['s', /\/study$/],
    ['j', /\/journal$/],
    ['u', /\/status$/],
    ['e', /\/settings$/],
    ['r', /\/markets\?view=regime$/],
    ['w', /\/$/],
  ] as const) {
    await page.keyboard.press('g');
    await page.keyboard.press(letter);
    await expect(page).toHaveURL(path);
  }
  await page.keyboard.press('g');
  await page.keyboard.press('r');
  await expect(nav.getByRole('link', { name: 'Regime' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Markets' })).not.toHaveAttribute('aria-current');

  // `[` collapses the menu to icons (names move to aria-label) and expands it again.
  await page.keyboard.press('[');
  await expect(nav.getByRole('link', { name: 'Lab' })).toHaveText('');
  await page.keyboard.press('[');
  await expect(nav.getByRole('link', { name: 'Lab' })).toHaveText('Lab');

  // The palette: `/` opens it, typing filters, Enter runs, and it closes.
  await page.keyboard.press('/');
  const pal = page.getByRole('dialog', { name: 'Command palette' });
  await expect(pal).toBeVisible();
  await expect(pal.getByRole('combobox')).toBeFocused();
  await page.keyboard.type('Ask');
  await page.keyboard.press('Enter');
  await expect(pal).toBeHidden();
  await expect(page).toHaveURL(/\/ask$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ask' })).toBeVisible();
});

test('iPad: the floating tab bar replaces the side menu, and its Menu holds every page (ADR 0062)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'ipad', 'The iPad project is the touch screen.');
  await empty(page);
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toHaveCount(0);
  const tabs = page.getByRole('navigation', { name: 'Main tabs' });
  expect(await names(tabs.getByRole('link'))).toEqual(['Watch', 'Markets', 'Study', 'Alerts']);
  for (const el of await tabs.getByRole('link').all())
    expect((await el.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await tabs.getByRole('link', { name: 'Study' }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(tabs.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
  await tabs.getByRole('button', { name: 'Menu', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Main menu' });
  await expect(drawer.getByRole('link')).toHaveCount(12);
  expect(await names(drawer.getByRole('link'))).toEqual(ORDER);
});

test.describe('on a phone', () => {
  // Playwright reads fixtures from a destructuring pattern; this hook needs none of them.
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== 'desktop',
      'One phone run is enough; the viewport is set here.',
    );
  });

  for (const width of [390, 320])
    test(`phone at ${width} points: the tab bar's Menu opens the drawer, 44-point targets (ADR 0062)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await empty(page);
      await page.goto('/');
      await expect(page.getByRole('navigation', { name: 'Main menu' })).toHaveCount(0);
      const tabs = page.getByRole('navigation', { name: 'Main tabs' });
      for (const el of await tabs.getByRole('link').all()) {
        const box = await el.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= width).toBe(true);
      }
      const button = tabs.getByRole('button', { name: 'Menu', exact: true });
      await button.click();
      const drawer = page.getByRole('dialog', { name: 'Main menu' });
      await expect(drawer.getByRole('link')).toHaveCount(12);
      expect(await names(drawer.getByRole('link'))).toEqual(ORDER);
      for (const el of await drawer.getByRole('link').all()) {
        const box = await el.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
      }
      await drawer.getByRole('link', { name: 'Journal' }).click();
      await expect(page).toHaveURL(/\/journal$/);
      await expect(drawer).toBeHidden();
      await button.click();
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });

  test('phone at 320 points in Arabic: the drawer opens with the Arabic names', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.addInitScript(() =>
      localStorage.setItem(
        'marsad.display',
        JSON.stringify({ theme: 'dark', lang: 'ar', zone: 'Asia/Riyadh' }),
      ),
    );
    await empty(page);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'التبويبات الرئيسية' })
      .getByRole('button', { name: 'القائمة', exact: true })
      .click();
    const drawer = page.getByRole('dialog', { name: 'القائمة الرئيسية' });
    for (const name of ['المراقبة', 'الدراسة', 'المحفظة', 'الأسواق', 'التنبيهات']) {
      const link = drawer.getByRole('link', { name });
      await expect(link).toBeVisible();
      expect(await link.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
});
