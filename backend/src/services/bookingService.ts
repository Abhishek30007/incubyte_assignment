import type { TransactionRunner } from '../db/transaction';
import type { Clock } from '../domain/clock';
import { errors } from '../domain/errors';
import type { Booking, BookingDetails, Event, EventSummary } from '../domain/types';
import type { BookingRepository } from '../repositories/bookingRepository';
import type { EventRepository } from '../repositories/eventRepository';

export interface BookingResult {
  booking: BookingDetails;
  seatsAvailable: number;
}

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingResult>;
  listMine(userId: string): Promise<BookingDetails[]>;
  cancel(userId: string, bookingId: string): Promise<BookingResult>;
}

interface BookingServiceDependencies {
  events: Pick<EventRepository, 'reserveSeats' | 'findById' | 'returnSeats'>;
  bookings: Pick<
    BookingRepository,
    'create' | 'listForUser' | 'findByIdForUpdate' | 'markCancelled'
  >;
  transaction: TransactionRunner;
  clock: Clock;
}

const summarise = ({ id, code, name, venue, startsAt }: Event): EventSummary => ({
  id,
  code,
  name,
  venue,
  startsAt,
});

const withDetails = (booking: Booking, event: EventSummary, now: Date): BookingDetails => ({
  ...booking,
  event,
  cancellable: booking.status === 'confirmed' && event.startsAt > now,
});

export function createBookingService({
  events,
  bookings,
  transaction,
  clock,
}: BookingServiceDependencies): BookingService {
  return {
    book(userId, eventId, tickets) {
      return transaction(async (db) => {
        const now = clock.now();
        // Check and decrement in one statement so concurrent bookings can never oversell (HLD §4.1).
        const event = await events.reserveSeats(eventId, tickets, now, db);
        if (!event) {
          const current = await events.findById(eventId, db);
          if (!current) throw errors.eventNotFound();
          if (current.startsAt <= now) throw errors.eventStarted();
          throw errors.insufficientSeats(current.seatsAvailable);
        }
        const booking = await bookings.create(
          { userId, eventId, tickets, unitPricePaise: event.pricePaise, bookedAt: now },
          db,
        );
        return {
          booking: withDetails(booking, summarise(event), now),
          seatsAvailable: event.seatsAvailable,
        };
      });
    },

    async listMine(userId) {
      const now = clock.now();
      const rows = await bookings.listForUser(userId);
      return rows.map(({ booking, event }) => withDetails(booking, event, now));
    },

    cancel(userId, bookingId) {
      return transaction(async (db) => {
        // The booking row lock makes a concurrent second cancel wait, then see 'cancelled' (HLD §4.2).
        const found = await bookings.findByIdForUpdate(bookingId, db);
        // Someone else's booking is reported as missing so its existence isn't disclosed.
        if (!found || found.booking.userId !== userId) throw errors.bookingNotFound();
        const { booking, event } = found;
        if (booking.status === 'cancelled') throw errors.bookingAlreadyCancelled();
        const now = clock.now();
        if (event.startsAt <= now) throw errors.eventStarted();
        const cancelled = await bookings.markCancelled(booking.id, now, db);
        const seatsAvailable = await events.returnSeats(event.id, booking.tickets, now, db);
        return { booking: withDetails(cancelled, event, now), seatsAvailable };
      });
    },
  };
}
