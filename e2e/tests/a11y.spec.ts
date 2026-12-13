import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bookViaApi, createEvent, logIn, logInAsAdmin, registerUser, userToken } from './support';

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({
      id,
      help,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

test('login and register pages have no WCAG AA violations', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expectNoViolations(page);

  await page.goto('/register');
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await expectNoViolations(page);
});

test('dashboard, booking dialog and My bookings have no WCAG AA violations', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 8 });
  await createEvent({ seatsAvailable: 0 });
  const user = await registerUser();
  await bookViaApi(event.id, 1, await userToken(user));
  await logIn(page, user);

  await expect(page.getByRole('article', { name: event.name })).toBeVisible();
  await expectNoViolations(page);

  await page
    .getByRole('article', { name: event.name })
    .getByRole('button', { name: 'Book' })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoViolations(page);
  await page.keyboard.press('Escape');

  await page.goto('/bookings');
  await expect(page.getByRole('article', { name: event.name })).toBeVisible();
  await expectNoViolations(page);
});

test('admin form pages have no WCAG AA violations', async ({ page }) => {
  const event = await createEvent();
  await logInAsAdmin(page);

  await page.goto('/admin/events/new');
  await page.getByRole('button', { name: 'Create event' }).click(); // show the error state too
  await expect(page.getByLabel('Code')).toHaveAttribute('aria-invalid', 'true');
  await expectNoViolations(page);

  await page.goto(`/admin/events/${event.id}/edit`);
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible();
  await expectNoViolations(page);
});
