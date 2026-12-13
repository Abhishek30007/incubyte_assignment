import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { BookingDialog } from '../components/BookingDialog';
import { LoadError } from '../components/LoadError';
import { EventCard } from '../components/EventCard';
import { EventGridSkeleton } from '../components/EventGridSkeleton';
import { SearchFilters } from '../components/SearchFilters';
import { Toast } from '../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { useEvents } from '../hooks/useEvents';
import { ticketsLabel } from '../lib/labels';
import {
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  toApiQuery,
} from '../lib/searchFilters';
import type { BookingResult, EventDto } from '../types';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

/** Other pages pass a success message as navigation state: { toast }. */
function toastFrom(state: unknown): string | null {
  return typeof state === 'object' &&
    state !== null &&
    'toast' in state &&
    typeof state.toast === 'string'
    ? state.toast
    : null;
}

const bookedMessage = ({ booking }: BookingResult) =>
  `Booked ${ticketsLabel(booking.tickets)} for ${booking.event.name}.`;

export function DashboardPage() {
  useDocumentTitle('Upcoming events');
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = filtersFromParams(searchParams);
  const filtering = hasActiveFilters(filters);
  const { loading, events, error, reload, updateSeats } = useEvents(toApiQuery(filters));
  // Captured once per visit; the server still rejects bookings for events that start meanwhile.
  const [now] = useState(Date.now);
  const [bookingEvent, setBookingEvent] = useState<EventDto | null>(null);
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(() => toastFrom(location.state));

  // Drop the message from history so a refresh or Back doesn't show it again.
  useEffect(() => {
    if (toastFrom(location.state)) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location, navigate]);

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
        <LoadError title="Couldn't load events." message={error} onRetry={reload} />
      ) : events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
          {filtering ? 'No events match your filters.' : 'No upcoming events right now.'}
        </p>
      ) : (
        <ul aria-label="Events" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <li key={event.id} className="flex">
              <EventCard
                event={event}
                now={now}
                onBook={() => setBookingEvent(event)}
                canEdit={user?.role === 'admin'}
              />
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
