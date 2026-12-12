import request from 'supertest';
import { adminToken, userToken } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';
import { insertEvent, SEEDED_AT } from '../helpers/events';

const MINUTE = 60 * 1000;
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);

describe('GET /api/events', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let token: string;

  beforeEach(async () => {
    await truncateAll(pool);
    token = await userToken(app);
  });

  afterAll(async () => {
    await pool.end();
  });

  const list = (bearer = token) =>
    request(app).get('/api/events').set('Authorization', `Bearer ${bearer}`);

  const codesOf = (body: { events: { code: string }[] }) => body.events.map((event) => event.code);

  it('responds 200 with an empty list when there are no events', async () => {
    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it('returns events as event resources', async () => {
    const id = await insertEvent(pool, { code: 'ROCK-1', startsAt: at(60 * MINUTE) });

    const response = await list();

    expect(response.body.events).toEqual([
      {
        id,
        code: 'ROCK-1',
        name: 'Rock Night',
        venue: 'NSCI Dome, Mumbai',
        category: 'concert',
        startsAt: at(60 * MINUTE).toISOString(),
        pricePaise: 150000,
        seatsAvailable: 200,
        createdAt: SEEDED_AT.toISOString(),
        updatedAt: SEEDED_AT.toISOString(),
      },
    ]);
  });

  it('returns only upcoming events, excluding ones that started (BR-3.7)', async () => {
    await insertEvent(pool, { code: 'PAST-1', startsAt: at(-MINUTE) });
    await insertEvent(pool, { code: 'NOW-1', startsAt: at(0) });
    await insertEvent(pool, { code: 'SOON-1', startsAt: at(1) });

    const response = await list();

    expect(codesOf(response.body)).toEqual(['SOON-1']);
  });

  it('orders by startsAt ascending, then code ascending', async () => {
    await insertEvent(pool, { code: 'LATE-1', startsAt: at(3 * MINUTE) });
    await insertEvent(pool, { code: 'TIE-B', startsAt: at(2 * MINUTE) });
    await insertEvent(pool, { code: 'EARLY-1', startsAt: at(MINUTE) });
    await insertEvent(pool, { code: 'TIE-A', startsAt: at(2 * MINUTE) });

    const response = await list();

    expect(codesOf(response.body)).toEqual(['EARLY-1', 'TIE-A', 'TIE-B', 'LATE-1']);
  });

  it('includes sold-out upcoming events', async () => {
    await insertEvent(pool, { code: 'SOLD-1', startsAt: at(MINUTE), seatsAvailable: 0 });

    const response = await list();

    expect(codesOf(response.body)).toEqual(['SOLD-1']);
  });

  it('is available to admins too', async () => {
    await insertEvent(pool, { code: 'ROCK-1', startsAt: at(MINUTE) });

    const response = await list(await adminToken(app, pool));

    expect(response.status).toBe(200);
    expect(codesOf(response.body)).toEqual(['ROCK-1']);
  });

  it('responds 401 UNAUTHENTICATED without a token (BR-6.2)', async () => {
    const response = await request(app).get('/api/events');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
