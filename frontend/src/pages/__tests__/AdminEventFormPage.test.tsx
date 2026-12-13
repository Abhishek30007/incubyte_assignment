import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { AdminEventFormPage } from '../AdminEventFormPage';
import { adminSession, renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import type { EventDto } from '../../types';

// Tests run in Asia/Kolkata (UTC+05:30); the form rejects starts that aren't after "now".
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T09:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());

const rockNight: EventDto = {
  id: 'e-1',
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: '2027-01-10T14:30:00.000Z',
  pricePaise: 150000,
  seatsAvailable: 200,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};

function DashboardProbe() {
  const state = useLocation().state as { toast?: string } | null;
  return <p>Dashboard toast: {state?.toast}</p>;
}

const routes = (
  <Routes>
    <Route path="/" element={<DashboardProbe />} />
    <Route path="/admin/events/new" element={<AdminEventFormPage />} />
    <Route path="/admin/events/:id/edit" element={<AdminEventFormPage />} />
  </Routes>
);

const renderAt = (route: string) => renderWithProviders(routes, { route, session: adminSession });

const field = (label: string) => screen.getByLabelText(label);

async function fillValidForm() {
  await userEvent.type(field('Code'), 'rock-2027');
  await userEvent.type(field('Name'), 'Rock Night');
  await userEvent.type(field('Venue'), 'NSCI Dome, Mumbai');
  await userEvent.selectOptions(field('Category'), 'concert');
  fireEvent.change(field('Starts at'), { target: { value: '2027-01-10T20:00' } });
  await userEvent.type(field('Price (₹)'), '1500');
  await userEvent.type(field('Seats'), '200');
}

const errorResponse = (status: number, code: string, message: string) =>
  HttpResponse.json({ error: { code, message } }, { status });

describe('AdminEventFormPage — create (FE-7)', () => {
  it('shows an empty form with every event field', () => {
    renderAt('/admin/events/new');

    expect(screen.getByRole('heading', { name: 'New event' })).toBeInTheDocument();
    for (const label of ['Code', 'Name', 'Venue', 'Price (₹)', 'Seats']) {
      expect(field(label)).toHaveValue('');
    }
    expect(field('Starts at')).toHaveAttribute('type', 'datetime-local');
    expect(
      within(field('Category'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Choose a category',
      'Concert',
      'Conference',
      'Sports',
      'Theatre',
      'Comedy',
      'Festival',
      'Other',
    ]);
    expect(screen.getByRole('button', { name: 'Create event' })).toBeEnabled();
  });

  it('shows validation errors on the fields and sends nothing', async () => {
    const requests = vi.fn();
    server.use(http.post(`${API}/api/events`, requests));
    renderAt('/admin/events/new');

    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(field('Code')).toHaveAccessibleDescription('Code is required');
    expect(field('Category')).toHaveAccessibleDescription('Choose a category');
    expect(field('Starts at')).toHaveAccessibleDescription('Start date and time is required');
    expect(field('Seats')).toHaveAccessibleDescription('Seats are required');
    expect(requests).not.toHaveBeenCalled();
  });

  it('creates the event, then returns to the dashboard with a toast', async () => {
    let sent: { auth: string | null; body: unknown } | undefined;
    server.use(
      http.post(`${API}/api/events`, async ({ request }) => {
        sent = { auth: request.headers.get('Authorization'), body: await request.json() };
        await delay(50);
        return HttpResponse.json(rockNight, { status: 201 });
      }),
    );
    renderAt('/admin/events/new');

    await fillValidForm();
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(
      await screen.findByText('Dashboard toast: Event Rock Night created.'),
    ).toBeInTheDocument();
    expect(sent).toEqual({
      auth: 'Bearer admin-jwt',
      body: {
        code: 'ROCK-2027',
        name: 'Rock Night',
        venue: 'NSCI Dome, Mumbai',
        category: 'concert',
        startsAt: '2027-01-10T14:30:00.000Z',
        pricePaise: 150000,
        seatsAvailable: 200,
      },
    });
  });

  it.each([
    ['Code', 409, 'DUPLICATE_EVENT_CODE', 'Event code ROCK-2027 is already in use'],
    ['Starts at', 422, 'EVENT_IN_PAST', 'Event must start in the future'],
  ])('shows a %s conflict from the API on that field', async (label, status, code, message) => {
    server.use(http.post(`${API}/api/events`, () => errorResponse(status, code, message)));
    renderAt('/admin/events/new');

    await fillValidForm();
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    await vi.waitFor(() => expect(field(label)).toHaveAccessibleDescription(message));
    expect(screen.getByRole('button', { name: 'Create event' })).toBeEnabled();
  });

  it('shows any other API error in an alert', async () => {
    server.use(
      http.post(`${API}/api/events`, () =>
        errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong'),
      ),
    );
    renderAt('/admin/events/new');

    await fillValidForm();
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });
});

function mockEventList(respond: () => EventDto[] | Response = () => [rockNight]) {
  server.use(
    http.get(`${API}/api/events`, () => {
      const result = respond();
      return result instanceof Response ? result : HttpResponse.json({ events: result });
    }),
  );
}

describe('AdminEventFormPage — edit (FE-7)', () => {
  it('loads the event and fills the form without a seats field', async () => {
    mockEventList();
    renderAt('/admin/events/e-1/edit');

    expect(screen.getByRole('status', { name: 'Loading event' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
    expect(field('Code')).toHaveValue('ROCK-2027');
    expect(field('Name')).toHaveValue('Rock Night');
    expect(field('Venue')).toHaveValue('NSCI Dome, Mumbai');
    expect(field('Category')).toHaveValue('concert');
    expect(field('Starts at')).toHaveValue('2027-01-10T20:00');
    expect(field('Price (₹)')).toHaveValue('1500');
    expect(screen.queryByRole('textbox', { name: 'Seats' })).not.toBeInTheDocument();
  });

  it('shows Event not found for an id that is not an upcoming event', async () => {
    mockEventList();
    renderAt('/admin/events/missing/edit');

    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/');
  });

  it('shows a load error with a retry', async () => {
    let attempts = 0;
    mockEventList(() => {
      attempts += 1;
      return attempts === 1
        ? errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong')
        : [rockNight];
    });
    renderAt('/admin/events/e-1/edit');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load the event.");
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
  });

  it('saves the changes, then returns to the dashboard with a toast', async () => {
    mockEventList();
    let sent: unknown;
    server.use(
      http.put(`${API}/api/events/e-1`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...rockNight, name: 'Rock Night Live' });
      }),
    );
    renderAt('/admin/events/e-1/edit');

    await screen.findByRole('heading', { name: 'Edit event' });
    await userEvent.clear(field('Name'));
    await userEvent.type(field('Name'), 'Rock Night Live');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Dashboard toast: Event Rock Night Live updated.'),
    ).toBeInTheDocument();
    expect(sent).toEqual({
      code: 'ROCK-2027',
      name: 'Rock Night Live',
      venue: 'NSCI Dome, Mumbai',
      category: 'concert',
      startsAt: '2027-01-10T14:30:00.000Z',
      pricePaise: 150000,
    });
  });

  it('shows an API error such as EVENT_STARTED in an alert', async () => {
    mockEventList();
    server.use(
      http.put(`${API}/api/events/e-1`, () =>
        errorResponse(409, 'EVENT_STARTED', 'This event has already started'),
      ),
    );
    renderAt('/admin/events/e-1/edit');

    await screen.findByRole('heading', { name: 'Edit event' });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This event has already started');
  });
});

describe('AdminEventFormPage — add seats (FE-7)', () => {
  const seatsSection = () => screen.getByRole('region', { name: 'Seats' });

  async function renderEdit() {
    mockEventList();
    renderAt('/admin/events/e-1/edit');
    await screen.findByRole('heading', { name: 'Edit event' });
    return seatsSection();
  }

  it('shows the seats available and adds seats', async () => {
    let sent: { auth: string | null; body: unknown } | undefined;
    server.use(
      http.post(`${API}/api/events/e-1/add-seats`, async ({ request }) => {
        sent = { auth: request.headers.get('Authorization'), body: await request.json() };
        return HttpResponse.json({ ...rockNight, seatsAvailable: 250 });
      }),
    );
    const section = await renderEdit();

    expect(section).toHaveTextContent('200 seats available');
    await userEvent.type(within(section).getByLabelText('Seats to add'), '50');
    await userEvent.click(within(section).getByRole('button', { name: 'Add seats' }));

    const notifications = screen.getByRole('status', { name: 'Notifications' });
    expect(await within(notifications).findByText('Added 50 seats.')).toBeVisible();
    expect(section).toHaveTextContent('250 seats available');
    expect(within(section).getByLabelText('Seats to add')).toHaveValue('');
    expect(sent).toEqual({ auth: 'Bearer admin-jwt', body: { seats: 50 } });
  });

  it.each(['', '0', '2.5', '100001'])(
    'rejects "%s" seats on the field without calling the API',
    async (typed) => {
      const requests = vi.fn();
      server.use(http.post(`${API}/api/events/e-1/add-seats`, requests));
      const section = await renderEdit();

      if (typed) await userEvent.type(within(section).getByLabelText('Seats to add'), typed);
      await userEvent.click(within(section).getByRole('button', { name: 'Add seats' }));

      expect(within(section).getByLabelText('Seats to add')).toHaveAccessibleDescription(
        'Enter a whole number from 1 to 100,000',
      );
      expect(requests).not.toHaveBeenCalled();
    },
  );

  it('shows an API error such as SEAT_LIMIT_EXCEEDED on the field', async () => {
    server.use(
      http.post(`${API}/api/events/e-1/add-seats`, () =>
        errorResponse(422, 'SEAT_LIMIT_EXCEEDED', 'An event cannot have more than 1,000,000 seats'),
      ),
    );
    const section = await renderEdit();

    await userEvent.type(within(section).getByLabelText('Seats to add'), '100000');
    await userEvent.click(within(section).getByRole('button', { name: 'Add seats' }));

    await vi.waitFor(() =>
      expect(within(section).getByLabelText('Seats to add')).toHaveAccessibleDescription(
        'An event cannot have more than 1,000,000 seats',
      ),
    );
    expect(section).toHaveTextContent('200 seats available');
  });
});

describe('AdminEventFormPage — delete (FE-7)', () => {
  const confirmDialog = () => screen.getByRole('alertdialog', { name: 'Delete event?' });

  async function openDelete() {
    mockEventList();
    renderAt('/admin/events/e-1/edit');
    await screen.findByRole('heading', { name: 'Edit event' });
    const section = screen.getByRole('region', { name: 'Delete event' });
    await userEvent.click(within(section).getByRole('button', { name: 'Delete event' }));
  }

  it('asks for confirmation, deletes, then returns to the dashboard with a toast', async () => {
    let sentAuth: string | null = null;
    server.use(
      http.delete(`${API}/api/events/e-1`, ({ request }) => {
        sentAuth = request.headers.get('Authorization');
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await openDelete();

    expect(confirmDialog()).toHaveAccessibleDescription(
      "Rock Night will be removed permanently. This can't be undone.",
    );
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Delete event' }));

    expect(
      await screen.findByText('Dashboard toast: Event Rock Night deleted.'),
    ).toBeInTheDocument();
    expect(sentAuth).toBe('Bearer admin-jwt');
  });

  it('keeps the event when the admin changes their mind', async () => {
    const requests = vi.fn();
    server.use(http.delete(`${API}/api/events/e-1`, requests));
    await openDelete();

    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Keep event' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
    expect(requests).not.toHaveBeenCalled();
  });

  it('shows the 409 message in the dialog when the event has bookings', async () => {
    server.use(
      http.delete(`${API}/api/events/e-1`, () =>
        errorResponse(
          409,
          'EVENT_HAS_BOOKINGS',
          'Event has confirmed bookings and cannot be deleted',
        ),
      ),
    );
    await openDelete();

    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Delete event' }));

    expect(await within(confirmDialog()).findByRole('alert')).toHaveTextContent(
      'Event has confirmed bookings and cannot be deleted',
    );
  });
});
