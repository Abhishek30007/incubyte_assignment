import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { API_URL } from '../env';
import {
  adminToken,
  logIn,
  logInAsAdmin,
  registerUser,
  userToken,
  type Credentials,
} from '../tests/support';

const shots = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const report = fileURLToPath(new URL('../../docs/test-report/', import.meta.url));
const DAY_MS = 24 * 60 * 60 * 1000;

interface DemoEvent {
  id: string;
  name: string;
}

async function post<T>(path: string, token: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`POST ${path} → ${response.status}`);
  return (await response.json()) as T;
}

/** Fictional demo events, created relative to now. */
async function seedEvents(): Promise<DemoEvent[]> {
  const token = await adminToken();
  const events = [
    ['JAZZ-MONSOON', 'Monsoon Jazz Nights', 'Blue Note Terrace, Mumbai', 'concert', 3, 120000, 140],
    [
      'TECH-SUMMIT-27',
      'Bengaluru Tech Summit',
      'Convention Centre, Bengaluru',
      'conference',
      9,
      350000,
      600,
    ],
    ['DERBY-FINAL', 'City Derby Final', 'Riverside Stadium, Kolkata', 'sports', 5, 80000, 0],
    ['HAMLET-NOW', 'Hamlet, Reimagined', 'Prithvi Stage, Mumbai', 'theatre', 12, 150000, 8],
    ['STANDUP-SAT', 'Stand-up Saturday', 'The Laugh Loft, Pune', 'comedy', 2, 49900, 60],
    [
      'LANTERN-FEST',
      'Lantern Festival of Lights',
      'Lakeside Grounds, Udaipur',
      'festival',
      20,
      0,
      2500,
    ],
  ] as const;
  const created: DemoEvent[] = [];
  for (const [code, name, venue, category, days, pricePaise, seatsAvailable] of events) {
    created.push(
      await post<DemoEvent>('/api/events', token, {
        code,
        name,
        venue,
        category,
        startsAt: new Date(Date.now() + days * DAY_MS).toISOString(),
        pricePaise,
        seatsAvailable,
      }),
    );
  }
  return created;
}

const byName = (events: DemoEvent[], name: string) => {
  const event = events.find((candidate) => candidate.name === name);
  if (!event) throw new Error(`No demo event ${name}`);
  return event;
};

let events: DemoEvent[];
let priya: Credentials;

test.beforeAll(async () => {
  events = await seedEvents();
  priya = await registerUser();
  const token = await userToken(priya);
  await post(`/api/events/${byName(events, 'Monsoon Jazz Nights').id}/book`, token, { tickets: 2 });
  const { booking } = await post<{ booking: { id: string } }>(
    `/api/events/${byName(events, 'Stand-up Saturday').id}/book`,
    token,
    { tickets: 1 },
  );
  await post(`/api/bookings/${booking.id}/cancel`, token, undefined);
});

const shoot = (page: Page, name: string, fullPage = false) =>
  page.screenshot({ path: `${shots}${name}.png`, fullPage });

test('login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('priya@example.com');
  await shoot(page, 'login');
});

test('events with filters', async ({ page }) => {
  await logIn(page, priya);
  await page.getByLabel('Max price (₹)').fill('2000');
  await page.getByRole('button', { name: 'Search' }).click();
  // Wait for the filtered list itself: Jazz was already visible before the search.
  await expect(page.getByRole('article', { name: 'Bengaluru Tech Summit' })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Monsoon Jazz Nights' })).toBeVisible();
  await shoot(page, 'events', true);
});

test('booking dialog', async ({ page }) => {
  await logIn(page, priya);
  await page
    .getByRole('article', { name: 'Hamlet, Reimagined' })
    .getByRole('button', { name: 'Book' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Book Hamlet, Reimagined' });
  await dialog.getByRole('button', { name: 'Increase tickets' }).click();
  await expect(dialog.getByRole('status', { name: 'Total' })).toHaveText('₹3,000');
  await shoot(page, 'book');
});

test('my bookings', async ({ page }) => {
  await logIn(page, priya);
  await page.goto('/bookings');
  await expect(page.getByRole('article', { name: 'Stand-up Saturday' })).toContainText('Cancelled');
  await shoot(page, 'bookings');
});

test('admin edit page', async ({ page }) => {
  await logInAsAdmin(page);
  await page.goto(`/admin/events/${byName(events, 'Bengaluru Tech Summit').id}/edit`);
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible();
  await shoot(page, 'admin', true);
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });

  test('dashboard at 360 px', async ({ page }) => {
    await logIn(page, priya);
    // The filter panel fills the first screen at this width; show the event cards.
    await page.getByRole('list', { name: 'Events' }).evaluate((list) => list.scrollIntoView());
    await expect(page.getByRole('article', { name: 'Monsoon Jazz Nights' })).toBeVisible();
    await shoot(page, 'mobile');
  });
});

test('backend coverage report', async ({ page }) => {
  await page.goto(pathToFileURL(`${report}backend-coverage/index.html`).href);
  await page.screenshot({ path: `${report}backend-coverage.png`, fullPage: true });
});
