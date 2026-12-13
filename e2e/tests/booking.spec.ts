import { expect, test } from '@playwright/test';
import { bookViaApi, createEvent, logIn, registerUser, unique, userToken } from './support';

test('a user books tickets, sees them in My bookings and cancels', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 5, pricePaise: 150000 });
  await logIn(page, await registerUser());

  const card = page.getByRole('article', { name: event.name });
  await expect(card).toContainText('5 seats left');
  await card.getByRole('button', { name: 'Book' }).click();

  const dialog = page.getByRole('dialog', { name: `Book ${event.name}` });
  await dialog.getByRole('button', { name: 'Increase tickets' }).click();
  await expect(dialog.getByRole('status', { name: 'Total' })).toHaveText('₹3,000');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();

  await expect(page.getByRole('status', { name: 'Notifications' })).toContainText(
    `Booked 2 tickets for ${event.name}.`,
  );
  await expect(dialog).toBeHidden();
  await expect(card).toContainText('3 seats left');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'My bookings' })
    .click();
  const booking = page.getByRole('article', { name: event.name });
  await expect(booking).toContainText('Confirmed');
  await expect(booking).toContainText('2 tickets');
  await expect(booking).toContainText('₹3,000');

  await booking.getByRole('button', { name: 'Cancel booking' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Cancel booking?' });
  await confirm.getByRole('button', { name: 'Cancel booking' }).click();

  await expect(booking).toContainText('Cancelled');
  await expect(booking.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('status', { name: 'Notifications' })).toContainText(
    `Booking for ${event.name} cancelled.`,
  );

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Events' })
    .click();
  await expect(page.getByRole('article', { name: event.name })).toContainText('5 seats left');
});

test('the Book button is disabled for a sold-out event', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 0 });
  await logIn(page, await registerUser());

  const card = page.getByRole('article', { name: event.name });
  await expect(card.getByText('Sold out')).toBeVisible();
  await expect(card.getByRole('button', { name: 'No seats left' })).toBeDisabled();
});

test('a booking that no longer fits shows the API error in the dialog', async ({ page }) => {
  const event = await createEvent({ seatsAvailable: 2 });
  await logIn(page, await registerUser());

  const card = page.getByRole('article', { name: event.name });
  await card.getByRole('button', { name: 'Book' }).click();
  const dialog = page.getByRole('dialog', { name: `Book ${event.name}` });
  await dialog.getByRole('button', { name: 'Increase tickets' }).click();

  // Someone else takes a seat while the dialog is open.
  await bookViaApi(event.id, 1, await userToken(await registerUser()));
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();

  await expect(dialog.getByRole('alert')).toHaveText('Only 1 seat available');
  await expect(dialog).toBeVisible();
});

test('search filters the events and is kept in the URL', async ({ page }) => {
  const event = await createEvent();
  await logIn(page, await registerUser());

  await page.getByLabel('Name').fill(event.name);
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(
    new RegExp(`name=${encodeURIComponent(event.name).replace(/%20/g, '\\+')}`),
  );
  await expect(page.getByRole('list', { name: 'Events' }).getByRole('article')).toHaveCount(1);

  await page.reload();
  await expect(page.getByLabel('Name')).toHaveValue(event.name);
  await expect(page.getByRole('article', { name: event.name })).toBeVisible();
});

test('venue and price filters combine, and Clear filters brings every event back', async ({
  page,
}) => {
  const run = unique();
  const riverside = `Riverside Hall ${run}`;
  const cheap = await createEvent({ venue: riverside, pricePaise: 50000 });
  const pricey = await createEvent({ venue: riverside, pricePaise: 300000 });
  const elsewhere = await createEvent({ venue: `Hilltop Arena ${run}`, pricePaise: 50000 });
  await logIn(page, await registerUser());
  const events = page.getByRole('list', { name: 'Events' }).getByRole('article');

  await page.getByLabel('Venue').fill(riverside.toLowerCase());
  await page.getByLabel('Max price (₹)').fill('1000');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(events).toHaveCount(1);
  await expect(page.getByRole('article', { name: cheap.name })).toBeVisible();

  await page.getByLabel('Min price (₹)').fill('600');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No events match your filters.')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByLabel('Venue')).toHaveValue('');
  for (const event of [cheap, pricey, elsewhere]) {
    await expect(page.getByRole('article', { name: event.name })).toBeVisible();
  }
});
