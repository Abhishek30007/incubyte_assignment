import request from 'supertest';
import { adminToken, registerUser, type RegisteredUser } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { insertBooking } from '../helpers/bookings';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent, SEEDED_AT } from '../helpers/events';

const MINUTE = 60 * 1000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);
const UPCOMING = at(24 * 60 * MINUTE);

describe('POST /api/bookings/:id/cancel', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let userA: RegisteredUser;
  let eventId: string;
  let bookingId: string;

  // Given user A booked 2 tickets for an upcoming event that now has 3 seats left.
  beforeEach(async () => {
    await truncateAll(pool);
    userA = await registerUser(app);
    eventId = await insertEvent(pool, { code: 'ROCK-1', startsAt: UPCOMING, seatsAvailable: 3 });
    bookingId = await insertBooking(pool, {
      eventId,
      userId: userA.userId,
      tickets: 2,
      unitPricePaise: 150000,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  const cancel = (id: string, token = userA.token) =>
    request(app).post(`/api/bookings/${id}/cancel`).set('Authorization', `Bearer ${token}`);

  const seatsOf = async (id: string) => (await findEventRow(pool, id))?.seats_available;

  const bookingRow = async (id: string) => {
    const { rows } = await pool.query<{ status: string; cancelled_at: Date | null }>(
      'SELECT status, cancelled_at FROM bookings WHERE id = $1',
      [id],
    );
    return rows[0];
  };

  describe('success (BR-5.1)', () => {
    it('responds 200 with the cancelled booking and the returned seats', async () => {
      const response = await cancel(bookingId);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        booking: {
          id: bookingId,
          eventId,
          tickets: 2,
          unitPricePaise: 150000,
          totalPricePaise: 300000,
          status: 'cancelled',
          bookedAt: SEEDED_AT.toISOString(),
          cancelledAt: TEST_NOW.toISOString(),
          event: {
            id: eventId,
            code: 'ROCK-1',
            name: 'Rock Night',
            venue: 'NSCI Dome, Mumbai',
            startsAt: UPCOMING.toISOString(),
          },
          cancellable: false,
        },
        seatsAvailable: 5,
      });
    });

    it('marks the stored booking cancelled at clock now and returns its tickets to the event', async () => {
      await cancel(bookingId);

      expect(await bookingRow(bookingId)).toEqual({ status: 'cancelled', cancelled_at: TEST_NOW });
      expect(await seatsOf(eventId)).toBe(5);
    });

    it('keeps the booking row instead of deleting it', async () => {
      await cancel(bookingId);

      const mine = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(mine.body.bookings).toEqual([
        expect.objectContaining({ id: bookingId, status: 'cancelled', cancellable: false }),
      ]);
    });
  });

  describe('ownership', () => {
    it("responds 404 BOOKING_NOT_FOUND when another user cancels A's booking (BR-5.2)", async () => {
      const userB = await registerUser(app);

      const response = await cancel(bookingId, userB.token);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'BOOKING_NOT_FOUND', message: expect.any(String) },
      });
      expect(await bookingRow(bookingId)).toMatchObject({ status: 'confirmed' });
      expect(await seatsOf(eventId)).toBe(3);
    });

    it("responds 404 BOOKING_NOT_FOUND when an admin cancels A's booking (BR-5.3)", async () => {
      const response = await cancel(bookingId, await adminToken(app, pool));

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
      expect(await bookingRow(bookingId)).toMatchObject({ status: 'confirmed' });
      expect(await seatsOf(eventId)).toBe(3);
    });

    it.each([
      ['an unknown booking id', UNKNOWN_ID],
      ['a malformed booking id', 'not-a-uuid'],
    ])('responds 404 BOOKING_NOT_FOUND for %s (BR-5.6)', async (_case, id) => {
      const response = await cancel(id);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
    });
  });

  describe('already cancelled (BR-5.4)', () => {
    it('responds 409 BOOKING_ALREADY_CANCELLED and does not return the seats twice', async () => {
      await cancel(bookingId);

      const second = await cancel(bookingId);

      expect(second.status).toBe(409);
      expect(second.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
      expect(await seatsOf(eventId)).toBe(5);
    });

    it('reports BOOKING_ALREADY_CANCELLED rather than EVENT_STARTED for a cancelled booking of a started event', async () => {
      const startedId = await insertEvent(pool, { code: 'LIVE-1', startsAt: at(-MINUTE) });
      const cancelledId = await insertBooking(pool, {
        eventId: startedId,
        userId: userA.userId,
        status: 'cancelled',
      });

      const response = await cancel(cancelledId);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    });
  });

  describe('event started (BR-5.5)', () => {
    it.each([
      ['started a minute ago', at(-MINUTE)],
      ['starting exactly now', at(0)],
    ])(
      'responds 409 EVENT_STARTED for an event %s, keeping the booking and seats',
      async (_case, startsAt) => {
        const startedId = await insertEvent(pool, { code: 'LIVE-1', startsAt, seatsAvailable: 7 });
        const startedBooking = await insertBooking(pool, {
          eventId: startedId,
          userId: userA.userId,
          tickets: 2,
        });

        const response = await cancel(startedBooking);

        expect(response.status).toBe(409);
        expect(response.body.error.code).toBe('EVENT_STARTED');
        expect(await bookingRow(startedBooking)).toMatchObject({
          status: 'confirmed',
          cancelled_at: null,
        });
        expect(await seatsOf(startedId)).toBe(7);
      },
    );
  });

  it('responds 401 without a token and changes nothing', async () => {
    const response = await request(app).post(`/api/bookings/${bookingId}/cancel`);

    expect(response.status).toBe(401);
    expect(await bookingRow(bookingId)).toMatchObject({ status: 'confirmed' });
  });
});
