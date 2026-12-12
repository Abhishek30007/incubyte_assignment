import type { Queryable } from '../db/queryable';
import { isUuid } from '../domain/ids';
import type { Category, Event } from '../domain/types';
import type {
  CreateEventInput,
  SearchEventsInput,
  UpdateEventInput,
} from '../validation/eventSchemas';

/** Each method runs on the repository's pool unless a transaction client is passed as `db`. */
export interface EventRepository {
  create(event: CreateEventInput, now: Date, db?: Queryable): Promise<Event>;
  /** Events with starts_at > now matching every given filter, soonest first (ties by code). */
  search(filters: SearchEventsInput, now: Date): Promise<Event[]>;
  findById(id: string, db?: Queryable): Promise<Event | null>;
  /**
   * Atomically takes `tickets` seats from an upcoming event with enough seats left and returns
   * the updated event, or null when it is missing, started or short of seats.
   */
  reserveSeats(id: string, tickets: number, now: Date, db?: Queryable): Promise<Event | null>;
  /**
   * Atomically adds seats to an upcoming event while the total stays within `maxSeats`, returning
   * the updated event, or null when it is missing, started or would exceed the limit.
   */
  addSeats(id: string, seats: number, maxSeats: number, now: Date): Promise<Event | null>;
  /** Gives cancelled tickets back to the event and returns its new seat count. */
  returnSeats(id: string, seats: number, now: Date, db: Queryable): Promise<number>;
  /** Locks the row until the surrounding transaction ends. */
  findByIdForUpdate(id: string, db: Queryable): Promise<Event | null>;
  update(id: string, event: UpdateEventInput, now: Date, db?: Queryable): Promise<Event>;
  delete(id: string, db?: Queryable): Promise<void>;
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

const singleEvent = (rows: EventRow[], operation: string): Event => {
  const [row] = rows;
  if (!row) throw new Error(`${operation} returned no row`);
  return toEvent(row);
};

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

export function createEventRepository(pool: Queryable): EventRepository {
  return {
    async create(event, now, db = pool) {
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
      return singleEvent(rows, 'INSERT INTO events');
    },

    async search(filters, now) {
      const params: unknown[] = [now];
      const conditions = ['starts_at > $1'];
      const where = (condition: (param: string) => string, value: unknown) => {
        params.push(value);
        conditions.push(condition(`$${params.length}`));
      };
      // strpos rather than LIKE so % and _ in user input are matched literally.
      if (filters.name !== undefined)
        where((p) => `strpos(lower(name), lower(${p})) > 0`, filters.name);
      if (filters.venue !== undefined)
        where((p) => `strpos(lower(venue), lower(${p})) > 0`, filters.venue);
      if (filters.category !== undefined) where((p) => `category = ${p}`, filters.category);
      if (filters.from !== undefined) where((p) => `starts_at >= ${p}`, filters.from);
      if (filters.to !== undefined) where((p) => `starts_at <= ${p}`, filters.to);
      if (filters.minPricePaise !== undefined)
        where((p) => `price_paise >= ${p}`, filters.minPricePaise);
      if (filters.maxPricePaise !== undefined)
        where((p) => `price_paise <= ${p}`, filters.maxPricePaise);

      const { rows } = await pool.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events
          WHERE ${conditions.join(' AND ')}
          ORDER BY starts_at ASC, code ASC`,
        params,
      );
      return rows.map(toEvent);
    },

    async findById(id, db = pool) {
      if (!isUuid(id)) return null;
      const { rows } = await db.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`,
        [id],
      );
      const [row] = rows;
      return row ? toEvent(row) : null;
    },

    async reserveSeats(id, tickets, now, db = pool) {
      if (!isUuid(id)) return null;
      // bigint casts keep absurd ticket counts a clean "not enough seats" instead of an overflow.
      const { rows } = await db.query<EventRow>(
        `UPDATE events
            SET seats_available = seats_available - $2::bigint, updated_at = $3
          WHERE id = $1 AND seats_available >= $2::bigint AND starts_at > $3
          RETURNING ${EVENT_COLUMNS}`,
        [id, tickets, now],
      );
      const [row] = rows;
      return row ? toEvent(row) : null;
    },

    async addSeats(id, seats, maxSeats, now) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query<EventRow>(
        `UPDATE events
            SET seats_available = seats_available + $2, updated_at = $4
          WHERE id = $1 AND starts_at > $4 AND seats_available + $2 <= $3
          RETURNING ${EVENT_COLUMNS}`,
        [id, seats, maxSeats, now],
      );
      const [row] = rows;
      return row ? toEvent(row) : null;
    },

    async returnSeats(id, seats, now, db) {
      const { rows } = await db.query<{ seats_available: number }>(
        `UPDATE events SET seats_available = seats_available + $2, updated_at = $3
          WHERE id = $1
          RETURNING seats_available`,
        [id, seats, now],
      );
      const seatsAvailable = rows[0]?.seats_available;
      if (seatsAvailable === undefined) throw new Error('UPDATE events returned no row');
      return seatsAvailable;
    },

    async findByIdForUpdate(id, db) {
      if (!isUuid(id)) return null;
      const { rows } = await db.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const [row] = rows;
      return row ? toEvent(row) : null;
    },

    async update(id, event, now, db = pool) {
      const { rows } = await db.query<EventRow>(
        `UPDATE events
            SET code = $2, name = $3, venue = $4, category = $5, starts_at = $6,
                price_paise = $7, updated_at = $8
          WHERE id = $1
          RETURNING ${EVENT_COLUMNS}`,
        [
          id,
          event.code,
          event.name,
          event.venue,
          event.category,
          event.startsAt,
          event.pricePaise,
          now,
        ],
      );
      return singleEvent(rows, 'UPDATE events');
    },

    async delete(id, db = pool) {
      await db.query('DELETE FROM events WHERE id = $1', [id]);
    },
  };
}
