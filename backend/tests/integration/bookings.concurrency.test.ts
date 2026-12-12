import request from 'supertest';
import { registerUser, userToken } from '../helpers/auth';
import { buildTestApp } from '../helpers/app';
import { insertBooking } from '../helpers/bookings';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent } from '../helpers/events';

describe('concurrent bookings', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  const book = (eventId: string, token: string) =>
    request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 1 });

  const confirmedTickets = async (eventId: string) => {
    const { rows } = await pool.query<{ bookings: string; tickets: string | null }>(
      `SELECT count(*) AS bookings, sum(tickets) AS tickets
         FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    return { bookings: Number(rows[0]?.bookings), tickets: Number(rows[0]?.tickets ?? 0) };
  };

  it('lets exactly one of two users take the last seat (BR-2.13)', async () => {
    const eventId = await insertEvent(pool, { seatsAvailable: 1 });
    const [first, second] = await Promise.all([userToken(app), userToken(app)]);

    const responses = await Promise.all([book(eventId, first ?? ''), book(eventId, second ?? '')]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const rejected = responses.find((response) => response.status === 409);
    expect(rejected?.body.error.code).toBe('INSUFFICIENT_SEATS');
    expect((await findEventRow(pool, eventId))?.seats_available).toBe(0);
    expect(await confirmedTickets(eventId)).toEqual({ bookings: 1, tickets: 1 });
  });

  it('never oversells when 20 requests race for 10 seats (BR-2.14)', async () => {
    const eventId = await insertEvent(pool, { seatsAvailable: 10 });
    const tokens = await Promise.all(Array.from({ length: 4 }, () => userToken(app)));

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) => book(eventId, tokens[index % tokens.length] ?? '')),
    );

    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(10);
    expect(statuses.filter((status) => status === 409)).toHaveLength(10);
    expect((await findEventRow(pool, eventId))?.seats_available).toBe(0);
    expect(await confirmedTickets(eventId)).toEqual({ bookings: 10, tickets: 10 });
  });

  it('returns the seats exactly once when the owner cancels twice at the same time (BR-5.7)', async () => {
    const eventId = await insertEvent(pool, { seatsAvailable: 3 });
    const owner = await registerUser(app);
    const bookingId = await insertBooking(pool, { eventId, userId: owner.userId, tickets: 2 });
    const cancel = () =>
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);

    const responses = await Promise.all([cancel(), cancel()]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const rejected = responses.find((response) => response.status === 409);
    expect(rejected?.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect((await findEventRow(pool, eventId))?.seats_available).toBe(5);
  });
});
