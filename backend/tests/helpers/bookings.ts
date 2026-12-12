import type { Pool } from 'pg';
import { SEEDED_AT } from './events';

let seededUsers = 0;

async function insertUser(pool: Pool): Promise<string> {
  seededUsers += 1;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash) VALUES ('Seeded User', $1, 'not-a-real-hash')
     RETURNING id`,
    [`seeded${seededUsers}@example.com`],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error('insertUser returned no id');
  return id;
}

interface BookingSeed {
  eventId: string;
  userId?: string;
  status?: 'confirmed' | 'cancelled';
  tickets?: number;
  unitPricePaise?: number;
  bookedAt?: Date;
}

/** Inserts a booking straight into the DB (creating a user if none is given). */
export async function insertBooking(pool: Pool, seed: BookingSeed): Promise<string> {
  const userId = seed.userId ?? (await insertUser(pool));
  const status = seed.status ?? 'confirmed';
  const tickets = seed.tickets ?? 2;
  const unitPricePaise = seed.unitPricePaise ?? 150000;
  const bookedAt = seed.bookedAt ?? SEEDED_AT;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO bookings
       (user_id, event_id, tickets, unit_price_paise, total_price_paise, status, booked_at, cancelled_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      userId,
      seed.eventId,
      tickets,
      unitPricePaise,
      unitPricePaise * tickets,
      status,
      bookedAt,
      status === 'cancelled' ? bookedAt : null,
    ],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error('insertBooking returned no id');
  return id;
}

export async function countBookingsForEvent(pool: Pool, eventId: string): Promise<number> {
  const { rows } = await pool.query<{ count: string }>(
    'SELECT count(*) FROM bookings WHERE event_id = $1',
    [eventId],
  );
  return Number(rows[0]?.count);
}
