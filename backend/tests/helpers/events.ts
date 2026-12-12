import type { Pool } from 'pg';

export interface EventSeed {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  pricePaise: number;
  seatsAvailable: number;
  createdAt: Date;
}

export const SEEDED_AT = new Date('2026-12-01T09:00:00.000Z');

/** Inserts an event straight into the DB, bypassing API rules (e.g. to create a started event). */
export async function insertEvent(pool: Pool, overrides: Partial<EventSeed> = {}): Promise<string> {
  const event: EventSeed = {
    code: 'ROCK-1',
    name: 'Rock Night',
    venue: 'NSCI Dome, Mumbai',
    category: 'concert',
    startsAt: new Date('2027-01-10T14:30:00.000Z'),
    pricePaise: 150000,
    seatsAvailable: 200,
    createdAt: SEEDED_AT,
    ...overrides,
  };
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO events
       (code, name, venue, category, starts_at, price_paise, seats_available, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
     RETURNING id`,
    [
      event.code,
      event.name,
      event.venue,
      event.category,
      event.startsAt,
      event.pricePaise,
      event.seatsAvailable,
      event.createdAt,
    ],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error('insertEvent returned no id');
  return id;
}

export async function findEventRow(pool: Pool, id: string) {
  const { rows } = await pool.query<{
    code: string;
    name: string;
    starts_at: Date;
    price_paise: number;
    seats_available: number;
  }>('SELECT code, name, starts_at, price_paise, seats_available FROM events WHERE id = $1', [id]);
  return rows[0];
}
