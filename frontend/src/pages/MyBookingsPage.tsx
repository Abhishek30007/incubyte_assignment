import { useState } from 'react';
import { Link } from 'react-router';
import { cancelBooking } from '../api/bookings';
import { useAuth } from '../auth/AuthContext';
import { BookingRow } from '../components/BookingRow';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { Toast } from '../components/Toast';
import { useMyBookings } from '../hooks/useMyBookings';
import { messageFor } from '../lib/errors';
import { ticketsLabel } from '../lib/labels';
import type { BookingDto } from '../types';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function MyBookingsPage() {
  useDocumentTitle('My bookings');
  const { api } = useAuth();
  const { loading, bookings, error, reload, replaceBooking } = useMyBookings();
  const [cancelling, setCancelling] = useState<BookingDto | null>(null);
  const [pending, setPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  function closeConfirm() {
    setCancelling(null);
    setCancelError(null);
  }

  async function confirmCancel(booking: BookingDto) {
    setPending(true);
    setCancelError(null);
    try {
      const result = await cancelBooking(api, booking.id);
      replaceBooking(result.booking);
      setFocusedId(booking.id);
      closeConfirm();
      setToast(`Booking for ${booking.event.name} cancelled.`);
    } catch (failure) {
      setCancelError(messageFor(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">My bookings</h1>
      {loading ? (
        <div role="status" aria-label="Loading bookings" className="space-y-4">
          {[0, 1, 2].map((placeholder) => (
            <div
              key={placeholder}
              aria-hidden="true"
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : error ? (
        <LoadError title="Couldn't load your bookings." message={error} onRetry={reload} />
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-slate-600">You haven't booked any events yet.</p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            Browse events
          </Link>
        </div>
      ) : (
        <ul aria-label="Bookings" className="space-y-4">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <BookingRow
                booking={booking}
                onCancel={() => setCancelling(booking)}
                focusHeading={booking.id === focusedId}
              />
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancel booking?"
          message={`Your ${ticketsLabel(cancelling.tickets)} for ${cancelling.event.name} will be released.`}
          confirmLabel="Cancel booking"
          pendingLabel="Cancelling…"
          cancelLabel="Keep booking"
          pending={pending}
          error={cancelError}
          onConfirm={() => void confirmCancel(cancelling)}
          onCancel={closeConfirm}
        />
      )}
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </section>
  );
}
