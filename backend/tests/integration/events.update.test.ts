import request from 'supertest';
import { adminToken, userToken } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent, SEEDED_AT } from '../helpers/events';

const MINUTE = 60 * 1000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const replacement = {
  code: 'ROCK-1',
  name: 'Rock Night (Extended)',
  venue: 'Jio World Garden, Mumbai',
  category: 'festival',
  startsAt: '2027-02-01T18:00:00.000Z',
  pricePaise: 200000,
};

describe('PUT /api/events/:id', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let admin: string;
  let rockId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    admin = await adminToken(app, pool);
    rockId = await insertEvent(pool, { code: 'ROCK-1', seatsAvailable: 42 });
  });

  afterAll(async () => {
    await pool.end();
  });

  const update = (id: string, body: object, token = admin) =>
    request(app).put(`/api/events/${id}`).set('Authorization', `Bearer ${token}`).send(body);

  describe('success', () => {
    it('responds 200 with the replaced event, refreshing updatedAt only', async () => {
      const response = await update(rockId, replacement);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: rockId,
        ...replacement,
        seatsAvailable: 42,
        createdAt: SEEDED_AT.toISOString(),
        updatedAt: TEST_NOW.toISOString(),
      });
      expect(await findEventRow(pool, rockId)).toMatchObject({
        name: replacement.name,
        price_paise: 200000,
        seats_available: 42,
      });
    });

    it('allows keeping its own code while changing the name (BR-1.4)', async () => {
      const response = await update(rockId, { ...replacement, code: 'rock-1', name: 'Renamed' });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ code: 'ROCK-1', name: 'Renamed' });
    });

    it('allows changing to an unused code (BR-1.5)', async () => {
      const response = await update(rockId, { ...replacement, code: 'ROCK-2' });

      expect(response.status).toBe(200);
      expect(response.body.code).toBe('ROCK-2');
    });
  });

  describe('unique event code (BR-1.3)', () => {
    it.each(['ROCK-1', 'rock-1'])(
      'responds 409 DUPLICATE_EVENT_CODE when taking another event code %p, leaving it unchanged',
      async (code) => {
        const jazzId = await insertEvent(pool, { code: 'JAZZ-1', name: 'Jazz Evening' });

        const response = await update(jazzId, { ...replacement, code });

        expect(response.status).toBe(409);
        expect(response.body.error).toEqual({
          code: 'DUPLICATE_EVENT_CODE',
          message: expect.stringContaining('ROCK-1'),
        });
        expect(await findEventRow(pool, jazzId)).toMatchObject({
          code: 'JAZZ-1',
          name: 'Jazz Evening',
        });
      },
    );
  });

  describe('time rules (BR-3.5, BR-3.6)', () => {
    it.each([
      ['exactly now', new Date(TEST_NOW.getTime())],
      ['one minute ago', new Date(TEST_NOW.getTime() - MINUTE)],
    ])('responds 422 EVENT_IN_PAST when moving startsAt to %s', async (_case, startsAt) => {
      const response = await update(rockId, { ...replacement, startsAt: startsAt.toISOString() });

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('EVENT_IN_PAST');
      expect(await findEventRow(pool, rockId)).toMatchObject({ name: 'Rock Night' });
    });

    it.each([
      ['started exactly now', new Date(TEST_NOW.getTime())],
      ['started a minute ago', new Date(TEST_NOW.getTime() - MINUTE)],
    ])('responds 409 EVENT_STARTED for an event that %s', async (_case, startsAt) => {
      const startedId = await insertEvent(pool, { code: 'LIVE-1', startsAt });

      const response = await update(startedId, { ...replacement, code: 'LIVE-1' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_STARTED');
      expect(await findEventRow(pool, startedId)).toMatchObject({ name: 'Rock Night' });
    });
  });

  describe('not found', () => {
    it.each([
      ['an unknown id', UNKNOWN_ID],
      ['a malformed id', 'not-a-uuid'],
    ])('responds 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
      const response = await update(id, replacement);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    });
  });

  describe('validation', () => {
    it('rejects seatsAvailable, which is not editable here, with 422', async () => {
      const response = await update(rockId, { ...replacement, seatsAvailable: 500 });

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await findEventRow(pool, rockId)).toMatchObject({ seats_available: 42 });
    });

    it.each(['code', 'name', 'venue', 'category', 'startsAt', 'pricePaise'])(
      'responds 422 when %s is missing (full replacement)',
      async (field) => {
        const body = Object.fromEntries(
          Object.entries(replacement).filter(([key]) => key !== field),
        );

        const response = await update(rockId, body);

        expect(response.status).toBe(422);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      },
    );

    it.each([
      ['invalid code', { code: 'AB CD' }],
      ['unknown category', { category: 'opera' }],
      ['negative price', { pricePaise: -1 }],
    ])('responds 422 for %s', async (_case, override) => {
      const response = await update(rockId, { ...replacement, ...override });

      expect(response.status).toBe(422);
    });
  });

  describe('authorisation (BR-6)', () => {
    it('responds 401 without a token', async () => {
      const response = await request(app).put(`/api/events/${rockId}`).send(replacement);

      expect(response.status).toBe(401);
    });

    it('responds 403 for a user token and changes nothing (BR-6.1)', async () => {
      const response = await update(rockId, replacement, await userToken(app));

      expect(response.status).toBe(403);
      expect(await findEventRow(pool, rockId)).toMatchObject({ name: 'Rock Night' });
    });
  });
});
