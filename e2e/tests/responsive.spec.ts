import { expect, test, type Page } from '@playwright/test';
import { createEvent, logIn, registerUser } from './support';

async function cardColumns(page: Page): Promise<number> {
  const cards = page.getByRole('list', { name: 'Events' }).getByRole('article');
  await expect(cards.first()).toBeVisible();
  const lefts = await cards.evaluateAll((elements) =>
    elements.map((element) => Math.round(element.getBoundingClientRect().left)),
  );
  return new Set(lefts).size;
}

/** Widest gap between a card and the grid cell holding it, in px. */
async function widestCardGap(page: Page): Promise<number> {
  const cards = page.getByRole('list', { name: 'Events' }).getByRole('article');
  await expect(cards.first()).toBeVisible();
  const gaps = await cards.evaluateAll((elements) =>
    elements.map((element) => {
      const cell = element.parentElement?.getBoundingClientRect().width ?? 0;
      return Math.abs(cell - element.getBoundingClientRect().width);
    }),
  );
  return Math.max(...gaps);
}

const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  await Promise.all([createEvent(), createEvent(), createEvent()]);
  await logIn(page, await registerUser());
});

test.describe('at 360 px', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('the dashboard shows one column without horizontal scrolling', async ({ page }) => {
    expect(await cardColumns(page)).toBe(1);
    expect(await hasHorizontalScroll(page)).toBe(false);
  });

  test('My bookings and the booking dialog fit the screen', async ({ page }) => {
    await page
      .getByRole('list', { name: 'Events' })
      .getByRole('button', { name: 'Book' })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    await page.keyboard.press('Escape');

    await page.goto('/bookings');
    await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
  });
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('the dashboard shows two columns', async ({ page }) => {
    expect(await cardColumns(page)).toBe(2);
    expect(await widestCardGap(page)).toBeLessThan(1);
  });
});

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the dashboard shows three columns', async ({ page }) => {
    expect(await cardColumns(page)).toBe(3);
    expect(await widestCardGap(page)).toBeLessThan(1);
  });
});
