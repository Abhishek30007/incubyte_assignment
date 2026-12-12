import type { Request, Response } from 'express';
import type { BookingDetails } from '../domain/types';
import type { BookingResult, BookingService } from '../services/bookingService';
import type { BookTicketsInput } from '../validation/bookingSchemas';

const toBookingDto = (booking: BookingDetails) => ({
  id: booking.id,
  eventId: booking.eventId,
  tickets: booking.tickets,
  unitPricePaise: booking.unitPricePaise,
  totalPricePaise: booking.totalPricePaise,
  status: booking.status,
  bookedAt: booking.bookedAt.toISOString(),
  cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  event: { ...booking.event, startsAt: booking.event.startsAt.toISOString() },
  cancellable: booking.cancellable,
});

const toBookingResultDto = ({ booking, seatsAvailable }: BookingResult) => ({
  booking: toBookingDto(booking),
  seatsAvailable,
});

/** Only mounted behind authenticate, so req.user is always set. */
function currentUserId(req: Request): string {
  if (!req.user) throw new Error('bookingController used without authenticate');
  return req.user.id;
}

export function createBookingController(bookings: BookingService) {
  return {
    async book(
      req: Request<{ id: string }, unknown, BookTicketsInput>,
      res: Response,
    ): Promise<void> {
      const result = await bookings.book(currentUserId(req), req.params.id, req.body.tickets);
      res.status(201).json(toBookingResultDto(result));
    },

    async listMine(req: Request, res: Response): Promise<void> {
      const mine = await bookings.listMine(currentUserId(req));
      res.json({ bookings: mine.map(toBookingDto) });
    },

    async cancel(req: Request<{ id: string }>, res: Response): Promise<void> {
      const result = await bookings.cancel(currentUserId(req), req.params.id);
      res.json(toBookingResultDto(result));
    },
  };
}

export type BookingController = ReturnType<typeof createBookingController>;
