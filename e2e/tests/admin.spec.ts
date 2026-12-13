import { expect, test } from '@playwright/test';
import {
  bookViaApi,
  createEvent,
  localDateTimeInDays,
  logInAsAdmin,
  registerUser,
  unique,
  userToken,
} from './support';

test('an admin creates, edits, adds seats to and deletes an event', async ({ page }) => {
  const suffix = unique();
  const name = `Admin Gig ${suffix}`;
  const notifications = page.getByRole('status', { name: 'Notifications' });
  await logInAsAdmin(page);

  await page.getByRole('link', { name: 'New event' }).click();
  await page.getByLabel('Code').fill(`gig-${suffix}`);
  await page.getByLabel('Category').selectOption('comedy');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Venue').fill('Canvas Laugh Club, Mumbai');
  await page.getByLabel('Starts at').fill(localDateTimeInDays(10));
  await page.getByLabel('Price (₹)').fill('499');
  await page.getByLabel('Seats').fill('5');
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(notifications).toContainText(`Event ${name} created.`);
  const card = page.getByRole('article', { name });
  await expect(card).toContainText(`GIG-${suffix}`);
  await expect(card).toContainText('₹499.00');

  await card.getByRole('link', { name: `Edit ${name}` }).click();
  await expect(page.getByLabel('Code')).toHaveValue(`GIG-${suffix}`);
  await page.getByLabel('Name').fill(`${name} Live`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(notifications).toContainText(`Event ${name} Live updated.`);

  await page
    .getByRole('article', { name: `${name} Live` })
    .getByRole('link', { name: /^Edit/ })
    .click();
  const seats = page.getByRole('region', { name: 'Seats' });
  await expect(seats).toContainText('5 seats available');
  await seats.getByLabel('Seats to add').fill('10');
  await seats.getByRole('button', { name: 'Add seats' }).click();
  await expect(seats).toContainText('15 seats available');
  await expect(notifications).toContainText('Added 10 seats.');

  await page
    .getByRole('region', { name: 'Delete event' })
    .getByRole('button', { name: 'Delete event' })
    .click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete event?' });
  await confirm.getByRole('button', { name: 'Delete event' }).click();

  await expect(notifications).toContainText(`Event ${name} Live deleted.`);
  await expect(page.getByRole('article', { name: `${name} Live` })).toHaveCount(0);
});

test('the form rejects a duplicate code with the API message on the field', async ({ page }) => {
  const existing = await createEvent();
  await logInAsAdmin(page);

  await page.goto('/admin/events/new');
  await page.getByLabel('Code').fill(existing.code);
  await page.getByLabel('Category').selectOption('concert');
  await page.getByLabel('Name').fill('Duplicate');
  await page.getByLabel('Venue').fill('Somewhere');
  await page.getByLabel('Starts at').fill(localDateTimeInDays(3));
  await page.getByLabel('Price (₹)').fill('100');
  await page.getByLabel('Seats').fill('10');
  await page.getByRole('button', { name: 'Create event' }).click();

  await expect(page.getByLabel('Code')).toHaveAccessibleDescription(
    `Event code ${existing.code} is already in use`,
  );
  await expect(page).toHaveURL(/\/admin\/events\/new$/);
});

test('an event with confirmed bookings cannot be deleted', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 5 });
  await bookViaApi(event.id, 1, await userToken(await registerUser()));
  await logInAsAdmin(page);

  await page.goto(`/admin/events/${event.id}/edit`);
  await page
    .getByRole('region', { name: 'Delete event' })
    .getByRole('button', { name: 'Delete event' })
    .click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete event?' });
  await confirm.getByRole('button', { name: 'Delete event' }).click();

  await expect(confirm.getByRole('alert')).toHaveText(
    'Event has confirmed bookings and cannot be deleted',
  );
  await confirm.getByRole('button', { name: 'Keep event' }).click();
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible();
});
