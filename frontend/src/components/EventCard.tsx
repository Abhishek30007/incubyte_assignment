import { useId } from 'react';
import { Link } from 'react-router';
import { categoryLabel } from '../lib/labels';
import { formatPrice } from '../lib/money';
import { formatEventDate, isStarted } from '../lib/time';
import type { EventDto } from '../types';
import { Badge } from './Badge';

const FEW_SEATS = 10;

const seatsLabel = (seats: number) => `${seats} ${seats === 1 ? 'seat' : 'seats'} left`;

interface EventCardProps {
  event: EventDto;
  /** Current time in ms, used to close booking once the event has started. */
  now: number;
  onBook(): void;
  /** Admins get a link to the edit page. */
  canEdit?: boolean;
}

export function EventCard({ event, now, onBook, canEdit = false }: EventCardProps) {
  const headingId = useId();
  const soldOut = event.seatsAvailable === 0;
  const fewLeft = !soldOut && event.seatsAvailable <= FEW_SEATS;
  const started = isStarted(event.startsAt, now);
  const bookLabel = started ? 'Booking closed' : soldOut ? 'No seats left' : 'Book';

  return (
    <article
      aria-labelledby={headingId}
      className="flex w-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand">{categoryLabel(event.category)}</Badge>
        {soldOut && <Badge tone="danger">Sold out</Badge>}
        {fewLeft && <Badge tone="warning">Few left</Badge>}
        <span className="ml-auto font-mono text-xs text-slate-500">{event.code}</span>
      </div>
      <h2 id={headingId} className="mt-3 text-lg font-semibold text-slate-900">
        {event.name}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{event.venue}</p>
      <p className="mt-1 text-sm text-slate-600">
        <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
      </p>
      <div className="mt-auto flex items-end justify-between pt-4">
        <span className="text-xl font-semibold text-slate-900">
          {formatPrice(event.pricePaise)}
        </span>
        <span className={`text-sm ${soldOut ? 'text-red-700' : 'text-slate-600'}`}>
          {seatsLabel(event.seatsAvailable)}
        </span>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onBook}
          disabled={soldOut || started}
          className="flex-1 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600"
        >
          {bookLabel}
        </button>
        {canEdit && (
          <Link
            to={`/admin/events/${event.id}/edit`}
            aria-label={`Edit ${event.name}`}
            className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Edit
          </Link>
        )}
      </div>
    </article>
  );
}
