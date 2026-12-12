import request from 'supertest';
import { adminToken, userToken } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

const MINUTE = 60 * 1000;

const validEvent = {
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: '2027-01-10T14:30:00.000Z',
  pricePaise: 150000,
  seatsAvailable: 200,
};

describe('POST /api/events', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let admin: string;

  beforeEach(async () => {
    await truncateAll(pool);
    admin = await adminToken(app, pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  const create = (body: object, token = admin) =>
    request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send(body);

  const eventCodesInDb = async (): Promise<string[]> => {
    const { rows } = await pool.query<{ code: string }>('SELECT code FROM events ORDER BY code');
    return rows.map((row) => row.code);
  };

  describe('success', () => {
    it('responds 201 with the event resource', async () => {
      const response = await create(validEvent);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        ...validEvent,
        createdAt: TEST_NOW.toISOString(),
        updatedAt: TEST_NOW.toISOString(),
      });
      expect(await eventCodesInDb()).toEqual(['ROCK-2027']);
    });

    it('trims and uppercases the code and trims name and venue', async () => {
      const response = await create({
        ...validEvent,
        code: '  rock-2027 ',
        name: '  Rock Night ',
        venue: ' NSCI Dome, Mumbai  ',
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        code: 'ROCK-2027',
        name: 'Rock Night',
        venue: 'NSCI Dome, Mumbai',
      });
    });

    it('accepts startsAt with a non-UTC offset and returns it in UTC', async () => {
      const response = await create({ ...validEvent, startsAt: '2027-01-10T20:00:00+05:30' });

      expect(response.status).toBe(201);
      expect(response.body.startsAt).toBe('2027-01-10T14:30:00.000Z');
    });

    it('accepts boundary values: price 0 and 10,000,000, seats 0 and 100,000', async () => {
      const free = await create({
        ...validEvent,
        code: 'FREE-1',
        pricePaise: 0,
        seatsAvailable: 0,
      });
      const max = await create({
        ...validEvent,
        code: 'MAX-1',
        pricePaise: 10_000_000,
        seatsAvailable: 100_000,
      });

      expect([free.status, max.status]).toEqual([201, 201]);
    });
  });

  describe('authorisation (BR-6)', () => {
    it('responds 401 UNAUTHENTICATED without a token and creates nothing', async () => {
      const response = await request(app).post('/api/events').send(validEvent);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
      expect(await eventCodesInDb()).toEqual([]);
    });

    it('responds 403 FORBIDDEN for a user token and creates nothing (BR-6.1)', async () => {
      const response = await create(validEvent, await userToken(app));

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(await eventCodesInDb()).toEqual([]);
    });

    it('checks authentication before validation (no token + invalid body -> 401)', async () => {
      const response = await request(app).post('/api/events').send({});

      expect(response.status).toBe(401);
    });
  });

  describe('unique event code (BR-1)', () => {
    it('responds 409 DUPLICATE_EVENT_CODE naming the code and creates nothing (BR-1.1)', async () => {
      await create({ ...validEvent, code: 'ROCK-1' });

      const response = await create({ ...validEvent, code: 'ROCK-1', name: 'Another' });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'DUPLICATE_EVENT_CODE', message: expect.stringContaining('ROCK-1') },
      });
      expect(await eventCodesInDb()).toEqual(['ROCK-1']);
    });

    it.each(['rock-1', ' rock-1 ', 'Rock-1'])(
      'treats %p as a duplicate of ROCK-1 (BR-1.2)',
      async (code) => {
        await create({ ...validEvent, code: 'ROCK-1' });

        const response = await create({ ...validEvent, code });

        expect(response.status).toBe(409);
        expect(response.body.error.code).toBe('DUPLICATE_EVENT_CODE');
      },
    );
  });

  describe('no past events (BR-3.4)', () => {
    it.each([
      ['exactly now', new Date(TEST_NOW.getTime())],
      ['one minute ago', new Date(TEST_NOW.getTime() - MINUTE)],
    ])('responds 422 EVENT_IN_PAST for startsAt %s', async (_case, startsAt) => {
      const response = await create({ ...validEvent, startsAt: startsAt.toISOString() });

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('EVENT_IN_PAST');
      expect(await eventCodesInDb()).toEqual([]);
    });

    it('accepts startsAt 1 ms after now', async () => {
      const startsAt = new Date(TEST_NOW.getTime() + 1).toISOString();

      const response = await create({ ...validEvent, startsAt });

      expect(response.status).toBe(201);
    });
  });

  describe('validation', () => {
    it.each([
      ['code too short (BR-1.6)', { code: 'ab' }],
      ['code with a space (BR-1.6)', { code: 'AB CD' }],
      ['code longer than 20 chars', { code: 'A'.repeat(21) }],
      ['code with invalid characters', { code: 'ROCK_2027' }],
      ['blank name', { name: '   ' }],
      ['name longer than 150 chars', { name: 'a'.repeat(151) }],
      ['blank venue', { venue: '' }],
      ['venue longer than 150 chars', { venue: 'a'.repeat(151) }],
      ['unknown category', { category: 'opera' }],
      ['startsAt that is not a datetime', { startsAt: 'next friday' }],
      ['startsAt without an offset', { startsAt: '2027-01-10T14:30:00' }],
      ['negative price', { pricePaise: -1 }],
      ['price above 10,000,000', { pricePaise: 10_000_001 }],
      ['fractional price', { pricePaise: 1.5 }],
      ['price as a string', { pricePaise: '150000' }],
      ['negative seats', { seatsAvailable: -1 }],
      ['seats above 100,000', { seatsAvailable: 100_001 }],
      ['fractional seats', { seatsAvailable: 2.5 }],
      ['unknown field', { organiser: 'Arjun' }],
    ])('responds 422 VALIDATION_ERROR for %s and creates nothing', async (_case, override) => {
      const response = await create({ ...validEvent, ...override });

      expect(response.status).toBe(422);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: expect.any(String),
        details: expect.any(Array),
      });
      expect(await eventCodesInDb()).toEqual([]);
    });

    it.each(['code', 'name', 'venue', 'category', 'startsAt', 'pricePaise', 'seatsAvailable'])(
      'responds 422 VALIDATION_ERROR when %s is missing',
      async (field) => {
        const body = Object.fromEntries(
          Object.entries(validEvent).filter(([key]) => key !== field),
        );

        const response = await create(body);

        expect(response.status).toBe(422);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      },
    );
  });
});
