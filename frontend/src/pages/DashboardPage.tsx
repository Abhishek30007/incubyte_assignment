import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookingDialog } from '../components/BookingDialog';
import { EventCard } from '../components/EventCard';
import { EventGridSkeleton } from '../components/EventGridSkeleton';
import { SearchFilters } from '../components/SearchFilters';
import { Toast } from '../components/Toast';
import { useEvents } from '../hooks/useEvents';
import {
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  toApiQuery,
} from '../lib/searchFilters';
import type { BookingResult, EventDto } from '../types';

const bookedMessage = ({ booking }: BookingResult) =>
  `Booked ${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'} for ${booking.event.name}.`;

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = filtersFromParams(searchParams);
  const filtering = hasActiveFilters(filters);
  const { loading, events, error, reload, updateSeats } = useEvents(toApiQuery(filters));
  // Captured once per visit; the server still rejects bookings for events that start meanwhile.
  const [now] = useState(Date.now);
  const [bookingEvent, setBookingEvent] = useState<EventDto | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function handleBooked(result: BookingResult) {
    updateSeats(result.booking.eventId, result.seatsAvailable);
    setBookingEvent(null);
    setToast(bookedMessage(result));
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Upcoming events</h1>
      <SearchFilters
        // Remount when the URL changes (e.g. back/forward) so the panel shows the URL's filters.
        key={searchParams.toString()}
        initialValues={filters}
        onApply={(values) => setSearchParams(filtersToParams(values))}
        onClear={() => setSearchParams(new URLSearchParams())}
      />
      {loading ? (
        <EventGridSkeleton />
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="font-medium text-red-800">Couldn't load events.</p>
          <p className="mt-1 text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-4 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
          >
            Try again
          </button>
        </div>
      ) : events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
          {filtering ? 'No events match your filters.' : 'No upcoming events right now.'}
        </p>
      ) : (
        <ul aria-label="Events" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <li key={event.id} className="flex">
              <EventCard event={event} now={now} onBook={() => setBookingEvent(event)} />
            </li>
          ))}
        </ul>
      )}
      {bookingEvent && (
        <BookingDialog
          event={bookingEvent}
          onClose={() => setBookingEvent(null)}
          onBooked={handleBooked}
        />
      )}
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </section>
  );
}
