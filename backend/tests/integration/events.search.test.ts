import request from 'supertest';
import { userToken } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';
import { insertEvent } from '../helpers/events';

const HOUR = 60 * 60 * 1000;
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);

describe('GET /api/events/search', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let token: string;

  beforeEach(async () => {
    await truncateAll(pool);
    token = await userToken(app);
    await insertEvent(pool, {
      code: 'ROCK-1',
      name: 'Rock Night',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: at(1 * HOUR),
      pricePaise: 150000,
    });
    await insertEvent(pool, {
      code: 'JAZZ-1',
      name: 'Jazz by the Bay',
      venue: 'Blue Frog, Mumbai',
      category: 'concert',
      startsAt: at(2 * HOUR),
      pricePaise: 80000,
    });
    await insertEvent(pool, {
      code: 'TECH-1',
      name: 'React Conf 100% Live',
      venue: 'Bangalore International Centre',
      category: 'conference',
      startsAt: at(3 * HOUR),
      pricePaise: 0,
    });
    await insertEvent(pool, {
      code: 'PAST-1',
      name: 'Rock Classics (past)',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: at(-1 * HOUR),
      pricePaise: 150000,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  const search = (query: Record<string, string>) =>
    request(app).get('/api/events/search').query(query).set('Authorization', `Bearer ${token}`);

  const codes = async (query: Record<string, string>) => {
    const response = await search(query);
    expect(response.status).toBe(200);
    return (response.body.events as { code: string }[]).map((event) => event.code);
  };

  it('returns the same upcoming events as the list when no filters are given', async () => {
    const searched = await search({});
    const listed = await request(app).get('/api/events').set('Authorization', `Bearer ${token}`);

    expect(searched.status).toBe(200);
    expect(searched.body).toEqual(listed.body);
    expect(await codes({})).toEqual(['ROCK-1', 'JAZZ-1', 'TECH-1']);
  });

  it('filters by a case-insensitive substring of the name', async () => {
    expect(await codes({ name: 'rOcK' })).toEqual(['ROCK-1']);
  });

  it('filters by a case-insensitive substring of the venue', async () => {
    expect(await codes({ venue: 'mumbai' })).toEqual(['ROCK-1', 'JAZZ-1']);
  });

  it('treats % in a text filter literally, not as a wildcard', async () => {
    expect(await codes({ name: '%' })).toEqual(['TECH-1']);
  });

  it('filters by exact category', async () => {
    expect(await codes({ category: 'conference' })).toEqual(['TECH-1']);
  });

  it('treats from and to as inclusive bounds on startsAt', async () => {
    const query = { from: at(2 * HOUR).toISOString(), to: at(3 * HOUR).toISOString() };

    expect(await codes(query)).toEqual(['JAZZ-1', 'TECH-1']);
  });

  it('treats minPricePaise and maxPricePaise as inclusive bounds', async () => {
    expect(await codes({ minPricePaise: '80000', maxPricePaise: '150000' })).toEqual([
      'ROCK-1',
      'JAZZ-1',
    ]);
    expect(await codes({ maxPricePaise: '0' })).toEqual(['TECH-1']);
  });

  it('combines filters with AND', async () => {
    expect(await codes({ venue: 'mumbai', maxPricePaise: '100000' })).toEqual(['JAZZ-1']);
    expect(await codes({ category: 'conference', venue: 'mumbai' })).toEqual([]);
  });

  it('never returns events that have started, even with from in the past (BR-3.7)', async () => {
    const query = { name: 'rock', from: at(-24 * HOUR).toISOString() };

    expect(await codes(query)).toEqual(['ROCK-1']);
  });

  it.each([
    ['from after to', { from: at(3 * HOUR).toISOString(), to: at(1 * HOUR).toISOString() }],
    ['minPricePaise above maxPricePaise', { minPricePaise: '5', maxPricePaise: '1' }],
    ['a non-integer price', { minPricePaise: 'abc' }],
    ['an unknown category', { category: 'opera' }],
    ['an unknown parameter', { city: 'Mumbai' }],
  ])('responds 422 VALIDATION_ERROR for %s', async (_case, query) => {
    const response = await search(query);

    expect(response.status).toBe(422);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
      details: expect.any(Array),
    });
  });

  it('responds 401 UNAUTHENTICATED without a token', async () => {
    const response = await request(app).get('/api/events/search');

    expect(response.status).toBe(401);
  });
});
