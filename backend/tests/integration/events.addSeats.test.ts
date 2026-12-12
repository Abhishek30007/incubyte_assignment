import request from 'supertest';
import { adminToken, userToken } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent } from '../helpers/events';

const MINUTE = 60 * 1000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);

describe('POST /api/events/:id/add-seats', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let admin: string;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    admin = await adminToken(app, pool);
    eventId = await insertEvent(pool, {
      code: 'ROCK-1',
      startsAt: at(60 * MINUTE),
      seatsAvailable: 10,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  const addSeats = (id: string, body: unknown, token = admin) =>
    request(app)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(body));

  const seatsOf = async (id: string) => (await findEventRow(pool, id))?.seats_available;

  it('responds 200 with the updated event (BR-8.1)', async () => {
    const response = await addSeats(eventId, { seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: eventId,
      code: 'ROCK-1',
      seatsAvailable: 60,
      updatedAt: TEST_NOW.toISOString(),
    });
    expect(await seatsOf(eventId)).toBe(60);
  });

  it('accepts the maximum of 100,000 seats in one request', async () => {
    const response = await addSeats(eventId, { seats: 100_000 });

    expect(response.status).toBe(200);
    expect(response.body.seatsAvailable).toBe(100_010);
  });

  it.each([
    ['0 seats', { seats: 0 }],
    ['negative seats', { seats: -5 }],
    ['fractional seats', { seats: 2.5 }],
    ['seats as a string', { seats: '50' }],
    ['null seats', { seats: null }],
    ['missing seats', {}],
    ['more than 100,000 seats', { seats: 100_001 }],
    ['an unknown field', { seats: 5, reason: 'demand' }],
  ])(
    'responds 422 VALIDATION_ERROR for %s, leaving seats unchanged (BR-8.2)',
    async (_case, body) => {
      const response = await addSeats(eventId, body);

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await seatsOf(eventId)).toBe(10);
    },
  );

  it('responds 422 SEAT_LIMIT_EXCEEDED when the total would pass 1,000,000 (BR-8.3)', async () => {
    const bigId = await insertEvent(pool, {
      code: 'BIG-1',
      startsAt: at(60 * MINUTE),
      seatsAvailable: 999_990,
    });

    const response = await addSeats(bigId, { seats: 11 });

    expect(response.status).toBe(422);
    expect(response.body.error).toEqual({
      code: 'SEAT_LIMIT_EXCEEDED',
      message: expect.any(String),
    });
    expect(await seatsOf(bigId)).toBe(999_990);
  });

  it('allows reaching exactly 1,000,000 seats', async () => {
    const bigId = await insertEvent(pool, {
      code: 'BIG-1',
      startsAt: at(60 * MINUTE),
      seatsAvailable: 999_990,
    });

    const response = await addSeats(bigId, { seats: 10 });

    expect(response.status).toBe(200);
    expect(response.body.seatsAvailable).toBe(1_000_000);
  });

  it.each([
    ['started a minute ago', at(-MINUTE)],
    ['starting exactly now', at(0)],
  ])('responds 409 EVENT_STARTED for an event %s (BR-8.4)', async (_case, startsAt) => {
    const startedId = await insertEvent(pool, { code: 'LIVE-1', startsAt, seatsAvailable: 10 });

    const response = await addSeats(startedId, { seats: 5 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seatsOf(startedId)).toBe(10);
  });

  it.each([
    ['an unknown id', UNKNOWN_ID],
    ['a malformed id', 'not-a-uuid'],
  ])('responds 404 EVENT_NOT_FOUND for %s (BR-8.4)', async (_case, id) => {
    const response = await addSeats(id, { seats: 5 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('responds 401 without a token', async () => {
    const response = await request(app).post(`/api/events/${eventId}/add-seats`).send({ seats: 5 });

    expect(response.status).toBe(401);
  });

  it('responds 403 for a user token and leaves seats unchanged (BR-6.1)', async () => {
    const response = await addSeats(eventId, { seats: 5 }, await userToken(app));

    expect(response.status).toBe(403);
    expect(await seatsOf(eventId)).toBe(10);
  });
});
