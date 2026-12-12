import type { Queryable } from '../db/queryable';

/** Each method runs on the repository's pool unless a transaction client is passed as `db`. */
export interface BookingRepository {
  hasConfirmedForEvent(eventId: string, db?: Queryable): Promise<boolean>;
}

export function createBookingRepository(pool: Queryable): BookingRepository {
  return {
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
