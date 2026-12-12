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
}

interface BookingServiceDependencies {
  events: Pick<EventRepository, 'reserveSeats' | 'findById'>;
  bookings: Pick<BookingRepository, 'create' | 'listForUser'>;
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
  };
}
