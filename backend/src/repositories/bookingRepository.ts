import type { Queryable } from '../db/queryable';
import type { Booking, BookingStatus } from '../domain/types';

export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  bookedAt: Date;
}

/** Each method runs on the repository's pool unless a transaction client is passed as `db`. */
export interface BookingRepository {
  create(booking: NewBooking, db?: Queryable): Promise<Booking>;
  hasConfirmedForEvent(eventId: string, db?: Queryable): Promise<boolean>;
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

const BOOKING_COLUMNS =
  'id, user_id, event_id, tickets, unit_price_paise, total_price_paise, status, booked_at, cancelled_at';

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
  };
}
