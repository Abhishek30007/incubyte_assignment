import type { Queryable } from '../db/queryable';
import { isUuid } from '../domain/ids';
import type { Booking, BookingStatus, EventSummary } from '../domain/types';

export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  bookedAt: Date;
}

export interface BookingWithEvent {
  booking: Booking;
  event: EventSummary;
}

/** Each method runs on the repository's pool unless a transaction client is passed as `db`. */
export interface BookingRepository {
  create(booking: NewBooking, db?: Queryable): Promise<Booking>;
  hasConfirmedForEvent(eventId: string, db?: Queryable): Promise<boolean>;
  /** All of a user's bookings with their event, newest booked_at first. */
  listForUser(userId: string): Promise<BookingWithEvent[]>;
  /** Locks the booking row (not the event) until the surrounding transaction ends. */
  findByIdForUpdate(id: string, db: Queryable): Promise<BookingWithEvent | null>;
  markCancelled(id: string, now: Date, db: Queryable): Promise<Booking>;
}

interface BookingRow {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  unit_price_paise: number;
  total_price_paise: number;
  status: BookingStatus;
  booked_at: Date;
  cancelled_at: Date | null;
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  event_venue: string;
  event_starts_at: Date;
}

const BOOKING_COLUMNS =
  'id, user_id, event_id, tickets, unit_price_paise, total_price_paise, status, booked_at, cancelled_at';

const BOOKING_WITH_EVENT_COLUMNS = `b.id, b.user_id, b.event_id, b.tickets, b.unit_price_paise,
  b.total_price_paise, b.status, b.booked_at, b.cancelled_at,
  e.code AS event_code, e.name AS event_name, e.venue AS event_venue,
  e.starts_at AS event_starts_at`;

const toBooking = (row: BookingRow): Booking => ({
  id: row.id,
  userId: row.user_id,
  eventId: row.event_id,
  tickets: row.tickets,
  unitPricePaise: row.unit_price_paise,
  totalPricePaise: row.total_price_paise,
  status: row.status,
  bookedAt: row.booked_at,
  cancelledAt: row.cancelled_at,
});

const toBookingWithEvent = (row: BookingWithEventRow): BookingWithEvent => ({
  booking: toBooking(row),
  event: {
    id: row.event_id,
    code: row.event_code,
    name: row.event_name,
    venue: row.event_venue,
    startsAt: row.event_starts_at,
  },
});

export function createBookingRepository(pool: Queryable): BookingRepository {
  return {
    async create({ userId, eventId, tickets, unitPricePaise, bookedAt }, db = pool) {
      const { rows } = await db.query<BookingRow>(
        `INSERT INTO bookings
           (user_id, event_id, tickets, unit_price_paise, total_price_paise, status, booked_at)
         VALUES ($1, $2, $3::integer, $4::integer, $4::integer * $3::integer, 'confirmed', $5)
         RETURNING ${BOOKING_COLUMNS}`,
        [userId, eventId, tickets, unitPricePaise, bookedAt],
      );
      const [row] = rows;
      if (!row) throw new Error('INSERT INTO bookings returned no row');
      return toBooking(row);
    },

    async hasConfirmedForEvent(eventId, db = pool) {
      const { rows } = await db.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
         ) AS exists`,
        [eventId],
      );
      return rows[0]?.exists === true;
    },

    async listForUser(userId) {
      const { rows } = await pool.query<BookingWithEventRow>(
        `SELECT ${BOOKING_WITH_EVENT_COLUMNS}
           FROM bookings b
           JOIN events e ON e.id = b.event_id
          WHERE b.user_id = $1
          ORDER BY b.booked_at DESC, b.id DESC`,
        [userId],
      );
      return rows.map(toBookingWithEvent);
    },

    async findByIdForUpdate(id, db) {
      if (!isUuid(id)) return null;
      const { rows } = await db.query<BookingWithEventRow>(
        `SELECT ${BOOKING_WITH_EVENT_COLUMNS}
           FROM bookings b
           JOIN events e ON e.id = b.event_id
          WHERE b.id = $1
            FOR UPDATE OF b`,
        [id],
      );
      const [row] = rows;
      return row ? toBookingWithEvent(row) : null;
    },

    async markCancelled(id, now, db) {
      const { rows } = await db.query<BookingRow>(
        `UPDATE bookings SET status = 'cancelled', cancelled_at = $2
          WHERE id = $1
          RETURNING ${BOOKING_COLUMNS}`,
        [id, now],
      );
      const [row] = rows;
      if (!row) throw new Error('UPDATE bookings returned no row');
      return toBooking(row);
    },
  };
}
