import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { MyBookingsPage } from '../MyBookingsPage';
import { renderWithProviders, userSession } from '../../test/render';
import { API, server } from '../../test/server';
import type { BookingDto } from '../../types';

const booking = (
  id: string,
  eventName: string,
  overrides: Partial<BookingDto> = {},
): BookingDto => ({
  id,
  eventId: `event-${id}`,
  tickets: 2,
  unitPricePaise: 150000,
  totalPricePaise: 300000,
  status: 'confirmed',
  bookedAt: '2026-12-13T09:00:00.000Z',
  cancelledAt: null,
  event: {
    id: `event-${id}`,
    code: `CODE-${id}`,
    name: eventName,
    venue: 'NSCI Dome, Mumbai',
    startsAt: '2027-01-10T14:30:00.000Z',
  },
  cancellable: true,
  ...overrides,
});

const rock = booking('b-1', 'Rock Night');
const jazz = booking('b-2', 'Jazz by the Bay', {
  tickets: 1,
  totalPricePaise: 80000,
  unitPricePaise: 80000,
  status: 'cancelled',
  cancelledAt: '2026-12-12T10:00:00.000Z',
  cancellable: false,
  bookedAt: '2026-12-11T09:00:00.000Z',
});

function mockMyBookings(respond: () => BookingDto[] | Response) {
  const requests: (string | null)[] = [];
  server.use(
    http.get(`${API}/api/bookings/me`, ({ request }) => {
      requests.push(request.headers.get('Authorization'));
      const result = respond();
      return result instanceof Response ? result : HttpResponse.json({ bookings: result });
    }),
  );
  return requests;
}

const renderPage = () =>
  renderWithProviders(<MyBookingsPage />, { route: '/bookings', session: userSession });

const bookingCard = (name: string) => screen.findByRole('article', { name });

describe('MyBookingsPage (FE-6)', () => {
  it('shows a loading state, then the bookings in API (newest first) order', async () => {
    server.use(
      http.get(`${API}/api/bookings/me`, async () => {
        await delay(50);
        return HttpResponse.json({ bookings: [rock, jazz] });
      }),
    );
    renderPage();

    expect(screen.getByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading bookings' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Bookings' });
    expect(
      within(list)
        .getAllByRole('article')
        .map((card) => within(card).getByRole('heading').textContent),
    ).toEqual(['Rock Night', 'Jazz by the Bay']);
  });

  it('requests the bookings with the token', async () => {
    const requests = mockMyBookings(() => [rock]);
    renderPage();

    await bookingCard('Rock Night');
    expect(requests).toEqual(['Bearer user-jwt']);
  });

  it('shows event, tickets, total, booked date and status for each booking', async () => {
    mockMyBookings(() => [rock, jazz]);
    renderPage();

    const card = await bookingCard('Rock Night');
    expect(card).toHaveTextContent('CODE-b-1');
    expect(card).toHaveTextContent('NSCI Dome, Mumbai');
    const eventTime = within(card).getByText('Sun, 10 Jan, 2027, 8:00 pm');
    expect(eventTime).toHaveAttribute('datetime', '2027-01-10T14:30:00.000Z');
    expect(card).toHaveTextContent('2 tickets');
    expect(card).toHaveTextContent('₹3,000.00');
    expect(card).toHaveTextContent('Booked Sun, 13 Dec, 2026, 2:30 pm');
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();

    const cancelled = await bookingCard('Jazz by the Bay');
    expect(cancelled).toHaveTextContent('1 ticket');
    expect(cancelled).toHaveTextContent('₹800.00');
    expect(within(cancelled).getByText('Cancelled')).toBeInTheDocument();
  });

  it('offers Cancel only on cancellable bookings', async () => {
    const started = booking('b-3', 'Started Show', { cancellable: false });
    mockMyBookings(() => [rock, jazz, started]);
    renderPage();

    expect(
      within(await bookingCard('Rock Night')).getByRole('button', { name: 'Cancel booking' }),
    ).toBeEnabled();
    expect(
      within(await bookingCard('Jazz by the Bay')).queryByRole('button'),
    ).not.toBeInTheDocument();
    expect(within(await bookingCard('Started Show')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a friendly empty state linking to the events', async () => {
    mockMyBookings(() => []);
    renderPage();

    expect(await screen.findByText("You haven't booked any events yet.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });

  it('shows an error with a retry that reloads the bookings', async () => {
    let attempts = 0;
    mockMyBookings(() => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json(
            { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
            { status: 500 },
          )
        : [rock];
    });
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load your bookings");
    expect(alert).toHaveTextContent('Something went wrong');

    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await bookingCard('Rock Night')).toBeInTheDocument();
  });
});

describe('MyBookingsPage cancellation (FE-6)', () => {
  const confirmDialog = () => screen.getByRole('alertdialog', { name: 'Cancel booking?' });

  async function openCancel() {
    const card = await bookingCard('Rock Night');
    await userEvent.click(within(card).getByRole('button', { name: 'Cancel booking' }));
    return card;
  }

  it('asks for confirmation, cancels, marks the booking cancelled and shows a toast', async () => {
    mockMyBookings(() => [rock, jazz]);
    let sentAuth: string | null = null;
    server.use(
      http.post(`${API}/api/bookings/b-1/cancel`, ({ request }) => {
        sentAuth = request.headers.get('Authorization');
        return HttpResponse.json({
          booking: {
            ...rock,
            status: 'cancelled',
            cancelledAt: '2026-12-13T10:00:00.000Z',
            cancellable: false,
          },
          seatsAvailable: 100,
        });
      }),
    );
    renderPage();

    const card = await openCancel();
    expect(confirmDialog()).toHaveAccessibleDescription(
      'Your 2 tickets for Rock Night will be released.',
    );
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel booking' }));

    const notifications = screen.getByRole('status', { name: 'Notifications' });
    expect(
      await within(notifications).findByText('Booking for Rock Night cancelled.'),
    ).toBeVisible();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(card).getByText('Cancelled')).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(sentAuth).toBe('Bearer user-jwt');
    // The Cancel button is gone, so focus lands on the booking instead of the page top.
    expect(within(card).getByRole('heading', { name: 'Rock Night' })).toHaveFocus();
  });

  it('keeps the booking when the user changes their mind', async () => {
    mockMyBookings(() => [rock]);
    const cancelRequests = vi.fn();
    server.use(http.post(`${API}/api/bookings/b-1/cancel`, cancelRequests));
    renderPage();

    const card = await openCancel();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Keep booking' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    expect(cancelRequests).not.toHaveBeenCalled();
  });

  it('shows an API error in the confirmation and leaves the booking unchanged', async () => {
    mockMyBookings(() => [rock]);
    server.use(
      http.post(`${API}/api/bookings/b-1/cancel`, () =>
        HttpResponse.json(
          { error: { code: 'EVENT_STARTED', message: 'This event has already started' } },
          { status: 409 },
        ),
      ),
    );
    renderPage();

    const card = await openCancel();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel booking' }));

    expect(await within(confirmDialog()).findByRole('alert')).toHaveTextContent(
      'This event has already started',
    );
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
  });
});
