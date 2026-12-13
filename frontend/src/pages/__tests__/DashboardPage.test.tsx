import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { DashboardPage } from '../DashboardPage';
import { adminSession, renderWithProviders, userSession } from '../../test/render';
import { API, server } from '../../test/server';
import type { EventDto } from '../../types';

const event = (code: string, name: string, overrides: Partial<EventDto> = {}): EventDto => ({
  id: `id-${code}`,
  code,
  name,
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: '2027-01-10T14:30:00.000Z',
  pricePaise: 150000,
  seatsAvailable: 100,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  ...overrides,
});

const rock = event('ROCK-1', 'Rock Night');
const jazz = event('JAZZ-1', 'Jazz by the Bay', { venue: 'Blue Frog, Mumbai' });

function LocationProbe() {
  return <output aria-label="Current URL search">{useLocation().search}</output>;
}

const routes = (
  <Routes>
    <Route
      path="/"
      element={
        <>
          <DashboardPage />
          <LocationProbe />
        </>
      }
    />
  </Routes>
);

const renderDashboard = (route = '/') =>
  renderWithProviders(routes, { route, session: userSession });

/** Records every list/search request's path + query string and answers with `events`. */
function mockEvents(respond: (url: URL) => EventDto[] | Response) {
  const requests: string[] = [];
  const handler = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    requests.push(`${url.pathname}${url.search}`);
    const result = respond(url);
    return result instanceof Response ? result : HttpResponse.json({ events: result });
  };
  server.use(http.get(`${API}/api/events`, handler), http.get(`${API}/api/events/search`, handler));
  return requests;
}

const eventList = () => screen.findByRole('list', { name: 'Events' });
const cardNames = async () =>
  within(await eventList())
    .getAllByRole('article')
    .map((card) => within(card).getByRole('heading').textContent);
const currentSearch = () => screen.getByLabelText('Current URL search').textContent;

describe('DashboardPage (FE-3, FE-4)', () => {
  it('shows a loading state, then the upcoming events as cards in API order', async () => {
    server.use(
      http.get(`${API}/api/events`, async () => {
        await delay(50);
        return HttpResponse.json({ events: [rock, jazz] });
      }),
    );
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading events' })).toBeInTheDocument();
    expect(await cardNames()).toEqual(['Rock Night', 'Jazz by the Bay']);
    expect(screen.queryByRole('status', { name: 'Loading events' })).not.toBeInTheDocument();
  });

  it('uses the plain list endpoint when no filters are set', async () => {
    const requests = mockEvents(() => [rock]);
    renderDashboard();

    await eventList();
    expect(requests).toEqual(['/api/events']);
  });

  it('searches with filters from the URL and pre-fills the panel', async () => {
    const requests = mockEvents(() => [rock]);
    renderDashboard('/?name=rock&maxPrice=2000');

    await eventList();
    expect(requests).toEqual(['/api/events/search?name=rock&maxPricePaise=200000']);
    expect(screen.getByLabelText('Name')).toHaveValue('rock');
    expect(screen.getByLabelText('Max price (₹)')).toHaveValue('2000');
  });

  it('applies filters: updates the URL and shows the matching events', async () => {
    const requests = mockEvents((url) => (url.searchParams.get('venue') ? [jazz] : [rock, jazz]));
    renderDashboard();
    await eventList();

    await userEvent.type(screen.getByLabelText('Venue'), 'blue frog');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('Jazz by the Bay')).toBeInTheDocument();
    expect(await cardNames()).toEqual(['Jazz by the Bay']);
    expect(currentSearch()).toBe('?venue=blue+frog');
    expect(requests.at(-1)).toBe('/api/events/search?venue=blue+frog');
  });

  it('clears filters: resets the URL and lists all events again', async () => {
    const requests = mockEvents((url) =>
      url.pathname.endsWith('/search') ? [jazz] : [rock, jazz],
    );
    renderDashboard('/?venue=blue');
    await eventList();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(currentSearch()).toBe('');
    expect(requests.at(-1)).toBe('/api/events');
    expect(screen.getByLabelText('Venue')).toHaveValue('');
  });

  it('shows a friendly empty state when there are no upcoming events', async () => {
    mockEvents(() => []);
    renderDashboard();

    expect(await screen.findByText('No upcoming events right now.')).toBeInTheDocument();
  });

  it('shows a different empty state when nothing matches the filters', async () => {
    mockEvents(() => []);
    renderDashboard('/?name=zzz');

    expect(await screen.findByText('No events match your filters.')).toBeInTheDocument();
  });

  it('offers to clear the filters from the no-matches state', async () => {
    mockEvents((url) => (url.searchParams.get('name') ? [] : [rock]));
    renderDashboard('/?name=zzz&category=concert');

    await screen.findByText('No events match your filters.');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(currentSearch()).toBe('');
    expect(await cardNames()).toEqual(['Rock Night']);
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('has no clear action when there are simply no upcoming events', async () => {
    mockEvents(() => []);
    renderDashboard();

    await screen.findByText('No upcoming events right now.');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows an error with a retry that reloads the events', async () => {
    let attempts = 0;
    mockEvents(() => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json(
            { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
            { status: 500 },
          )
        : [rock];
    });
    renderDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load events");
    expect(alert).toHaveTextContent('Something went wrong');

    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await cardNames()).toEqual(['Rock Night']);
  });
});

describe('DashboardPage booking (FE-5)', () => {
  // The cards' Book buttons depend on the clock: pin it before the fixtures' start times.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T09:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  const card = (name: string) => screen.findByRole('article', { name });

  function mockBooking() {
    server.use(
      http.post(`${API}/api/events/id-ROCK-1/book`, async ({ request }) => {
        const { tickets } = (await request.json()) as { tickets: number };
        return HttpResponse.json(
          {
            booking: {
              id: 'b-1',
              eventId: rock.id,
              tickets,
              unitPricePaise: rock.pricePaise,
              totalPricePaise: rock.pricePaise * tickets,
              status: 'confirmed',
              bookedAt: '2026-12-13T09:00:00.000Z',
              cancelledAt: null,
              event: {
                id: rock.id,
                code: rock.code,
                name: rock.name,
                venue: rock.venue,
                startsAt: rock.startsAt,
              },
              cancellable: true,
            },
            seatsAvailable: rock.seatsAvailable - tickets,
          },
          { status: 201 },
        );
      }),
    );
  }

  it('books from a card, then closes the dialog, updates the seats and shows a toast', async () => {
    mockEvents(() => [rock, jazz]);
    mockBooking();
    renderDashboard();

    const bookButton = within(await card('Rock Night')).getByRole('button', { name: 'Book' });
    await userEvent.click(bookButton);
    const dialog = screen.getByRole('dialog', { name: 'Book Rock Night' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Increase tickets' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    const notifications = screen.getByRole('status', { name: 'Notifications' });
    expect(
      await within(notifications).findByText('Booked 2 tickets for Rock Night.'),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await card('Rock Night')).toHaveTextContent('98 seats left');
    expect(await card('Jazz by the Bay')).toHaveTextContent('100 seats left');
    expect(bookButton).toHaveFocus();
  });

  it('closes the dialog without booking on Escape and returns focus to the Book button', async () => {
    mockEvents(() => [rock]);
    renderDashboard();

    const bookButton = within(await card('Rock Night')).getByRole('button', { name: 'Book' });
    await userEvent.click(bookButton);
    expect(screen.getByRole('dialog', { name: 'Book Rock Night' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bookButton).toHaveFocus();
    expect(await card('Rock Night')).toHaveTextContent('100 seats left');
  });
});

describe('DashboardPage messages from other pages', () => {
  it('shows a toast passed in the navigation state', async () => {
    mockEvents(() => [rock]);
    renderWithProviders(routes, {
      route: { pathname: '/', state: { toast: 'Event Rock Night created.' } },
      session: userSession,
    });

    const notifications = screen.getByRole('status', { name: 'Notifications' });
    expect(within(notifications).getByText('Event Rock Night created.')).toBeVisible();
    expect(await cardNames()).toEqual(['Rock Night']);
  });
});

describe('DashboardPage admin controls (FE-7)', () => {
  it('shows Edit links on the cards for admins', async () => {
    mockEvents(() => [rock]);
    renderWithProviders(routes, { route: '/', session: adminSession });

    const card = await screen.findByRole('article', { name: 'Rock Night' });
    expect(within(card).getByRole('link', { name: 'Edit Rock Night' })).toHaveAttribute(
      'href',
      '/admin/events/id-ROCK-1/edit',
    );
  });

  it('shows no Edit links to users', async () => {
    mockEvents(() => [rock]);
    renderDashboard();

    const card = await screen.findByRole('article', { name: 'Rock Night' });
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
  });
});
