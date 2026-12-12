import request from 'supertest';
import { adminToken, registerUser, type RegisteredUser } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent } from '../helpers/events';

const MINUTE = 60 * 1000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);
const UPCOMING = at(7 * 24 * 60 * MINUTE);

describe('POST /api/events/:id/book', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let priya: RegisteredUser;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    priya = await registerUser(app);
    eventId = await insertEvent(pool, {
      code: 'ROCK-1',
      startsAt: UPCOMING,
      pricePaise: 150000,
      seatsAvailable: 5,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  const book = (id: string, body: unknown, token = priya.token) =>
    request(app)
      .post(`/api/events/${id}/book`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(body));

  const seatsOf = async (id: string) => (await findEventRow(pool, id))?.seats_available;

  const bookingRows = async () => {
    const { rows } = await pool.query(
      `SELECT user_id, event_id, tickets, unit_price_paise, total_price_paise, status, booked_at,
              cancelled_at
         FROM bookings ORDER BY booked_at, tickets`,
    );
    return rows;
  };

  describe('booking record (BR-4)', () => {
    it('responds 201 with the booking and the remaining seats (BR-4.1)', async () => {
      const response = await book(eventId, { tickets: 3 });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        booking: {
          id: expect.stringMatching(/^[0-9a-f-]{36}$/),
          eventId,
          tickets: 3,
          unitPricePaise: 150000,
          totalPricePaise: 450000,
          status: 'confirmed',
          bookedAt: TEST_NOW.toISOString(),
          cancelledAt: null,
          event: {
            id: eventId,
            code: 'ROCK-1',
            name: 'Rock Night',
            venue: 'NSCI Dome, Mumbai',
            startsAt: UPCOMING.toISOString(),
          },
          cancellable: true,
        },
        seatsAvailable: 2,
      });
    });

    it('stores user, event, tickets, price snapshot, total, status and booked_at (BR-4.1)', async () => {
      await book(eventId, { tickets: 3 });

      expect(await bookingRows()).toEqual([
        {
          user_id: priya.userId,
          event_id: eventId,
          tickets: 3,
          unit_price_paise: 150000,
          total_price_paise: 450000,
          status: 'confirmed',
          booked_at: TEST_NOW,
          cancelled_at: null,
        },
      ]);
    });

    it('keeps the price snapshot when the admin later changes the price (BR-4.2)', async () => {
      await book(eventId, { tickets: 3 });
      const admin = await adminToken(app, pool);
      const repriced = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin}`)
        .send({
          code: 'ROCK-1',
          name: 'Rock Night',
          venue: 'NSCI Dome, Mumbai',
          category: 'concert',
          startsAt: UPCOMING.toISOString(),
          pricePaise: 200000,
        });
      expect(repriced.status).toBe(200);

      const second = await book(eventId, { tickets: 1 });

      expect(second.body.booking).toMatchObject({
        unitPricePaise: 200000,
        totalPricePaise: 200000,
      });
      expect(await bookingRows()).toEqual([
        expect.objectContaining({ tickets: 1, unit_price_paise: 200000 }),
        expect.objectContaining({
          tickets: 3,
          unit_price_paise: 150000,
          total_price_paise: 450000,
        }),
      ]);
    });

    it('records a total of 0 for a free event (BR-4.3)', async () => {
      const freeId = await insertEvent(pool, { code: 'FREE-1', startsAt: UPCOMING, pricePaise: 0 });

      const response = await book(freeId, { tickets: 2 });

      expect(response.status).toBe(201);
      expect(response.body.booking).toMatchObject({ unitPricePaise: 0, totalPricePaise: 0 });
    });

    it('lets an admin book like any user', async () => {
      const response = await book(eventId, { tickets: 1 }, await adminToken(app, pool));

      expect(response.status).toBe(201);
    });
  });

  describe('ticket count (BR-2)', () => {
    it.each([
      ['0 tickets (BR-2.1)', { tickets: 0 }],
      ['negative tickets (BR-2.2)', { tickets: -1 }],
      ['fractional tickets (BR-2.3)', { tickets: 1.5 }],
      ['tickets as a string (BR-2.4)', { tickets: '2' }],
      ['null tickets (BR-2.5)', { tickets: null }],
      ['missing tickets (BR-2.6)', {}],
      ['an unknown field (BR-2.7)', { tickets: 2, foo: 1 }],
      ['a non-object body', [2]],
    ])(
      'responds 422 VALIDATION_ERROR for %s, leaving seats and bookings unchanged',
      async (_case, body) => {
        const response = await book(eventId, body);

        expect(response.status).toBe(422);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(await seatsOf(eventId)).toBe(5);
        expect(await bookingRows()).toEqual([]);
      },
    );

    it('books 1 ticket and leaves 4 seats (BR-2.8)', async () => {
      const response = await book(eventId, { tickets: 1 });

      expect(response.status).toBe(201);
      expect(response.body.seatsAvailable).toBe(4);
      expect(await seatsOf(eventId)).toBe(4);
    });

    it('books every remaining seat and leaves 0 (BR-2.9)', async () => {
      const response = await book(eventId, { tickets: 5 });

      expect(response.status).toBe(201);
      expect(await seatsOf(eventId)).toBe(0);
    });

    it('responds 409 INSUFFICIENT_SEATS for one more than available (BR-2.10, BR-4.4)', async () => {
      const response = await book(eventId, { tickets: 6 });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'INSUFFICIENT_SEATS',
        message: expect.any(String),
        details: { seatsAvailable: 5 },
      });
      expect(await seatsOf(eventId)).toBe(5);
      expect(await bookingRows()).toEqual([]);
    });

    it('responds 409 INSUFFICIENT_SEATS for a sold-out event (BR-2.11)', async () => {
      const soldOutId = await insertEvent(pool, {
        code: 'SOLD-1',
        startsAt: UPCOMING,
        seatsAvailable: 0,
      });

      const response = await book(soldOutId, { tickets: 1 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
    });

    it.each([
      ['an unknown event id (BR-2.12)', UNKNOWN_ID],
      ['a malformed event id', 'not-a-uuid'],
    ])('responds 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
      const response = await book(id, { tickets: 1 });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
      expect(await bookingRows()).toEqual([]);
    });
  });

  describe('no past events (BR-3)', () => {
    it.each([
      ['started a minute ago (BR-3.1)', at(-MINUTE)],
      ['starting exactly now (BR-3.2)', at(0)],
    ])('responds 409 EVENT_STARTED for an event %s', async (_case, startsAt) => {
      const startedId = await insertEvent(pool, { code: 'LIVE-1', startsAt, seatsAvailable: 5 });

      const response = await book(startedId, { tickets: 1 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_STARTED');
      expect(await seatsOf(startedId)).toBe(5);
      expect(await bookingRows()).toEqual([]);
    });

    it('books an event starting 1 ms from now (BR-3.3)', async () => {
      const soonId = await insertEvent(pool, { code: 'SOON-1', startsAt: at(1) });

      const response = await book(soonId, { tickets: 1 });

      expect(response.status).toBe(201);
    });

    it('reports EVENT_STARTED rather than INSUFFICIENT_SEATS for a started, sold-out event', async () => {
      const startedId = await insertEvent(pool, {
        code: 'LIVE-2',
        startsAt: at(-MINUTE),
        seatsAvailable: 0,
      });

      const response = await book(startedId, { tickets: 1 });

      expect(response.body.error.code).toBe('EVENT_STARTED');
    });
  });

  describe('authentication', () => {
    it('responds 401 without a token and books nothing (BR-6.2)', async () => {
      const response = await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 });

      expect(response.status).toBe(401);
      expect(await seatsOf(eventId)).toBe(5);
    });

    it('rejects a forged token', async () => {
      const response = await book(eventId, { tickets: 1 }, 'forged.token.value');

      expect(response.status).toBe(401);
    });
  });
});
