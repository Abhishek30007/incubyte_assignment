import request from 'supertest';
import { adminToken, registerUser, type RegisteredUser } from '../helpers/auth';
import { buildTestApp, TEST_NOW } from '../helpers/app';
import { insertBooking } from '../helpers/bookings';
import { createTestPool, truncateAll } from '../helpers/db';
import { insertEvent } from '../helpers/events';

const HOUR = 60 * 60 * 1000;
const at = (offsetMs: number) => new Date(TEST_NOW.getTime() + offsetMs);

describe('GET /api/bookings/me', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let priya: RegisteredUser;
  let upcomingId: string;
  let startedId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    priya = await registerUser(app);
    upcomingId = await insertEvent(pool, {
      code: 'ROCK-1',
      name: 'Rock Night',
      startsAt: at(24 * HOUR),
      pricePaise: 150000,
    });
    startedId = await insertEvent(pool, {
      code: 'JAZZ-1',
      name: 'Jazz Evening',
      venue: 'Blue Frog, Mumbai',
      startsAt: at(-HOUR),
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  const myBookings = (token = priya.token) =>
    request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);

  it('responds 200 with an empty list when the user has no bookings', async () => {
    const response = await myBookings();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ bookings: [] });
  });

  it('returns each booking as a booking resource with its event summary', async () => {
    const bookedAt = at(-2 * HOUR);
    const id = await insertBooking(pool, {
      eventId: upcomingId,
      userId: priya.userId,
      tickets: 3,
      unitPricePaise: 150000,
      bookedAt,
    });

    const response = await myBookings();

    expect(response.body.bookings).toEqual([
      {
        id,
        eventId: upcomingId,
        tickets: 3,
        unitPricePaise: 150000,
        totalPricePaise: 450000,
        status: 'confirmed',
        bookedAt: bookedAt.toISOString(),
        cancelledAt: null,
        event: {
          id: upcomingId,
          code: 'ROCK-1',
          name: 'Rock Night',
          venue: 'NSCI Dome, Mumbai',
          startsAt: at(24 * HOUR).toISOString(),
        },
        cancellable: true,
      },
    ]);
  });

  it('includes confirmed and cancelled bookings, newest booking first', async () => {
    const oldest = await insertBooking(pool, {
      eventId: upcomingId,
      userId: priya.userId,
      bookedAt: at(-3 * HOUR),
    });
    const newest = await insertBooking(pool, {
      eventId: startedId,
      userId: priya.userId,
      bookedAt: at(-1 * HOUR),
    });
    const cancelled = await insertBooking(pool, {
      eventId: upcomingId,
      userId: priya.userId,
      status: 'cancelled',
      bookedAt: at(-2 * HOUR),
    });

    const response = await myBookings();

    expect(response.body.bookings.map((booking: { id: string }) => booking.id)).toEqual([
      newest,
      cancelled,
      oldest,
    ]);
    expect(response.body.bookings[1]).toMatchObject({
      status: 'cancelled',
      cancelledAt: at(-2 * HOUR).toISOString(),
    });
  });

  it('marks only confirmed bookings for upcoming events as cancellable', async () => {
    await insertBooking(pool, {
      eventId: upcomingId,
      userId: priya.userId,
      bookedAt: at(-1 * HOUR),
    });
    await insertBooking(pool, {
      eventId: upcomingId,
      userId: priya.userId,
      status: 'cancelled',
      bookedAt: at(-2 * HOUR),
    });
    await insertBooking(pool, {
      eventId: startedId,
      userId: priya.userId,
      bookedAt: at(-3 * HOUR),
    });

    const response = await myBookings();

    expect(
      response.body.bookings.map((booking: { status: string; cancellable: boolean }) => [
        booking.status,
        booking.cancellable,
      ]),
    ).toEqual([
      ['confirmed', true],
      ['cancelled', false],
      ['confirmed', false],
    ]);
  });

  it("never includes other users' bookings", async () => {
    const other = await registerUser(app);
    await insertBooking(pool, { eventId: upcomingId, userId: other.userId });
    const mine = await insertBooking(pool, { eventId: upcomingId, userId: priya.userId });

    const response = await myBookings();

    expect(response.body.bookings.map((booking: { id: string }) => booking.id)).toEqual([mine]);
  });

  it('shows an admin only their own bookings', async () => {
    await insertBooking(pool, { eventId: upcomingId, userId: priya.userId });

    const response = await myBookings(await adminToken(app, pool));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ bookings: [] });
  });

  it('responds 401 without a token', async () => {
    const response = await request(app).get('/api/bookings/me');

    expect(response.status).toBe(401);
  });
});
