import { expect, type Page } from '@playwright/test';
import { ADMIN, API_URL } from '../env';

export const unique = (): string => Math.random().toString(36).slice(2, 8).toUpperCase();

const DAY_MS = 24 * 60 * 60 * 1000;

async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${response.status}`);
  return (await response.json()) as T;
}

export async function adminToken(): Promise<string> {
  const { token } = await api<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(ADMIN),
  });
  return token;
}

export interface CreatedEvent {
  id: string;
  code: string;
  name: string;
  seatsAvailable: number;
}

/** Creates an upcoming event through the API (relative to the real clock). */
export async function createEvent(
  overrides: Partial<{
    name: string;
    venue: string;
    seatsAvailable: number;
    pricePaise: number;
  }> = {},
): Promise<CreatedEvent> {
  const suffix = unique();
  return api<CreatedEvent>('/api/events', {
    method: 'POST',
    token: await adminToken(),
    body: JSON.stringify({
      code: `E2E-${suffix}`,
      name: overrides.name ?? `E2E Show ${suffix}`,
      venue: overrides.venue ?? 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
      pricePaise: overrides.pricePaise ?? 150000,
      seatsAvailable: overrides.seatsAvailable ?? 5,
    }),
  });
}

export interface Credentials {
  name: string;
  email: string;
  password: string;
}

export async function registerUser(): Promise<Credentials> {
  const suffix = unique().toLowerCase();
  const user = {
    name: `Priya ${suffix}`,
    email: `priya-${suffix}@example.com`,
    password: 'priya-password',
  };
  await api('/api/auth/register', { method: 'POST', body: JSON.stringify(user) });
  return user;
}

export async function logIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
}

export const logInAsAdmin = (page: Page) => logIn(page, ADMIN);

const pad = (value: number) => String(value).padStart(2, '0');

/** A datetime-local value `days` from now (browser and runner share the machine's time zone). */
export function localDateTimeInDays(days: number): string {
  const date = new Date(Date.now() + days * DAY_MS);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export async function userToken({ email, password }: Credentials): Promise<string> {
  const { token } = await api<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return token;
}

/** Books tickets through the API as the given user. */
export async function bookViaApi(eventId: string, tickets: number, token: string): Promise<void> {
  await api(`/api/events/${eventId}/book`, {
    method: 'POST',
    token,
    body: JSON.stringify({ tickets }),
  });
}
