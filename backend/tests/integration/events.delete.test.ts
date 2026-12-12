import request from 'supertest';
import { adminToken, userToken } from '../helpers/auth';
import { buildTestApp } from '../helpers/app';
import { countBookingsForEvent, insertBooking } from '../helpers/bookings';
import { createTestPool, truncateAll } from '../helpers/db';
import { findEventRow, insertEvent } from '../helpers/events';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describe('DELETE /api/events/:id', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let admin: string;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    admin = await adminToken(app, pool);
    eventId = await insertEvent(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  const remove = (id: string, token = admin) =>
    request(app).delete(`/api/events/${id}`).set('Authorization', `Bearer ${token}`);

  it('responds 204 with no body and deletes an event without bookings (BR-7.3)', async () => {
    const response = await remove(eventId);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await findEventRow(pool, eventId)).toBeUndefined();
  });

  it('responds 409 EVENT_HAS_BOOKINGS and keeps an event with a confirmed booking (BR-7.1)', async () => {
    await insertBooking(pool, { eventId, status: 'confirmed' });

    const response = await remove(eventId);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'EVENT_HAS_BOOKINGS', message: expect.any(String) },
    });
    expect(await findEventRow(pool, eventId)).toBeDefined();
  });

  it('refuses when confirmed and cancelled bookings are mixed', async () => {
    await insertBooking(pool, { eventId, status: 'cancelled' });
    await insertBooking(pool, { eventId, status: 'confirmed' });

    const response = await remove(eventId);

    expect(response.status).toBe(409);
    expect(await countBookingsForEvent(pool, eventId)).toBe(2);
  });

  it('deletes an event with only cancelled bookings, and those bookings with it (BR-7.2)', async () => {
    await insertBooking(pool, { eventId, status: 'cancelled' });
    await insertBooking(pool, { eventId, status: 'cancelled' });

    const response = await remove(eventId);

    expect(response.status).toBe(204);
    expect(await findEventRow(pool, eventId)).toBeUndefined();
    expect(await countBookingsForEvent(pool, eventId)).toBe(0);
  });

  it.each([
    ['an unknown id', UNKNOWN_ID],
    ['a malformed id', 'not-a-uuid'],
  ])('responds 404 EVENT_NOT_FOUND for %s', async (_case, id) => {
    const response = await remove(id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('responds 401 without a token and deletes nothing', async () => {
    const response = await request(app).delete(`/api/events/${eventId}`);

    expect(response.status).toBe(401);
    expect(await findEventRow(pool, eventId)).toBeDefined();
  });

  it('responds 403 for a user token and deletes nothing (BR-6.1)', async () => {
    const response = await remove(eventId, await userToken(app));

    expect(response.status).toBe(403);
    expect(await findEventRow(pool, eventId)).toBeDefined();
  });
});
