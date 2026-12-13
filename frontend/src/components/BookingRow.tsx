import { useEffect, useId, useRef } from 'react';
import { ticketsLabel } from '../lib/labels';
import { formatPrice } from '../lib/money';
import { formatEventDate } from '../lib/time';
import type { BookingDto } from '../types';
import { Badge } from './Badge';

interface BookingRowProps {
  booking: BookingDto;
  onCancel(): void;
  /** Move focus to this booking (e.g. after its Cancel button disappears). */
  focusHeading?: boolean;
}

export function BookingRow({ booking, onCancel, focusHeading = false }: BookingRowProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);

  const { event } = booking;
  const confirmed = booking.status === 'confirmed';

  return (
    <article
      aria-labelledby={headingId}
      className={`flex flex-col gap-4 rounded-xl border border-slate-200 p-5 sm:flex-row sm:items-center ${
        confirmed ? 'bg-white shadow-sm' : 'bg-slate-50'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={confirmed ? 'success' : 'neutral'}>
            {confirmed ? 'Confirmed' : 'Cancelled'}
          </Badge>
          <span className="font-mono text-xs text-slate-500">{event.code}</span>
        </div>
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 text-lg font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {event.name}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {event.venue} · <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Booked <time dateTime={booking.bookedAt}>{formatEventDate(booking.bookedAt)}</time>
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
        <p className="text-right">
          <span
            className={`block text-lg font-semibold ${
              confirmed ? 'text-slate-900' : 'text-slate-600 line-through'
            }`}
          >
            {formatPrice(booking.totalPricePaise)}
          </span>
          <span className="text-sm text-slate-600">{ticketsLabel(booking.tickets)}</span>
        </p>
        {booking.cancellable && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            Cancel booking
          </button>
        )}
      </div>
    </article>
  );
}
