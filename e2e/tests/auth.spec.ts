import { expect, test } from '@playwright/test';
import { logIn, registerUser, unique } from './support';

test('a visitor registers, lands on the dashboard, logs out and logs back in', async ({ page }) => {
  const suffix = unique().toLowerCase();
  const email = `asha-${suffix}@example.com`;

  await page.goto('/register');
  await page.getByLabel('Name').fill('Asha Rao');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('asha-password');
  await page.getByLabel('Confirm password').fill('asha-password');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByText('Asha Rao')).toBeVisible();

  await nav.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

  await logIn(page, { email, password: 'asha-password' });
});

test('logged-out visitors are sent to log in', async ({ page }) => {
  await page.goto('/bookings');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('wrong credentials are reported on the login form', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('users see Not authorised on admin pages and no admin links', async ({ page }) => {
  await logIn(page, await registerUser());

  await expect(page.getByRole('link', { name: 'New event' })).toHaveCount(0);
  await page.goto('/admin/events/new');
  await expect(page.getByRole('heading', { name: 'Not authorised' })).toBeVisible();
});
