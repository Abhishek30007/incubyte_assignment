import { Link } from 'react-router';
import { BookingRow } from '../components/BookingRow';
import { LoadError } from '../components/LoadError';
import { useMyBookings } from '../hooks/useMyBookings';

export function MyBookingsPage() {
  const { loading, bookings, error, reload } = useMyBookings();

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
              <BookingRow booking={booking} onCancel={() => {}} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
