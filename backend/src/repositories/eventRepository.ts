import type { Queryable } from '../db/queryable';
import type { Category, Event } from '../domain/types';
import type { CreateEventInput } from '../validation/eventSchemas';

export interface EventRepository {
  create(event: CreateEventInput, now: Date): Promise<Event>;
}

interface EventRow {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  starts_at: Date;
  price_paise: number;
  seats_available: number;
  created_at: Date;
  updated_at: Date;
}

const EVENT_COLUMNS =
  'id, code, name, venue, category, starts_at, price_paise, seats_available, created_at, updated_at';

const toEvent = (row: EventRow): Event => ({
  id: row.id,
  code: row.code,
  name: row.name,
  venue: row.venue,
  category: row.category,
  startsAt: row.starts_at,
  pricePaise: row.price_paise,
  seatsAvailable: row.seats_available,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export function createEventRepository(db: Queryable): EventRepository {
  return {
    async create(event, now) {
      const { rows } = await db.query<EventRow>(
        `INSERT INTO events
           (code, name, venue, category, starts_at, price_paise, seats_available, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
         RETURNING ${EVENT_COLUMNS}`,
        [
          event.code,
          event.name,
          event.venue,
          event.category,
          event.startsAt,
          event.pricePaise,
          event.seatsAvailable,
          now,
        ],
      );
      const [row] = rows;
      if (!row) throw new Error('INSERT INTO events returned no row');
      return toEvent(row);
    },
  };
}
