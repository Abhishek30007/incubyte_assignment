import { useId } from 'react';
import { categoryLabel } from '../lib/labels';
import { formatPrice } from '../lib/money';
import { formatEventDate } from '../lib/time';
import type { EventDto } from '../types';
import { Badge } from './Badge';

const FEW_SEATS = 10;

const seatsLabel = (seats: number) => `${seats} ${seats === 1 ? 'seat' : 'seats'} left`;

interface EventCardProps {
  event: EventDto;
}

export function EventCard({ event }: EventCardProps) {
  const headingId = useId();
  const soldOut = event.seatsAvailable === 0;
  const fewLeft = !soldOut && event.seatsAvailable <= FEW_SEATS;

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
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
      <div className="mt-4 flex items-end justify-between">
        <span className="text-xl font-semibold text-slate-900">
          {formatPrice(event.pricePaise)}
        </span>
        <span className={`text-sm ${soldOut ? 'text-red-700' : 'text-slate-600'}`}>
          {seatsLabel(event.seatsAvailable)}
        </span>
      </div>
    </article>
  );
}
