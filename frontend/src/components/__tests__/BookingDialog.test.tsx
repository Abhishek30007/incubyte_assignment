import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { BookingDialog } from '../BookingDialog';
import { renderWithProviders, userSession } from '../../test/render';
import { API, server } from '../../test/server';
import type { BookingDto, EventDto } from '../../types';

const rockNight: EventDto = {
  id: 'e-1',
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'NSCI Dome, Mumbai',
  category: 'concert',
  startsAt: '2027-01-10T14:30:00.000Z',
  pricePaise: 150000,
  seatsAvailable: 5,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};

const booking = (tickets: number): BookingDto => ({
  id: 'b-1',
  eventId: 'e-1',
  tickets,
  unitPricePaise: 150000,
  totalPricePaise: 150000 * tickets,
  status: 'confirmed',
  bookedAt: '2026-12-13T09:00:00.000Z',
  cancelledAt: null,
  event: {
    id: 'e-1',
    code: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'NSCI Dome, Mumbai',
    startsAt: '2027-01-10T14:30:00.000Z',
  },
  cancellable: true,
});

function renderDialog(overrides: Partial<EventDto> = {}) {
  const onClose = vi.fn();
  const onBooked = vi.fn();
  renderWithProviders(
    <BookingDialog event={{ ...rockNight, ...overrides }} onClose={onClose} onBooked={onBooked} />,
    { session: userSession },
  );
  return { onClose, onBooked };
}

const dialog = () => screen.getByRole('dialog', { name: 'Book Rock Night' });
const ticketsInput = () => within(dialog()).getByRole('spinbutton', { name: 'Tickets' });
const total = () => within(dialog()).getByRole('status', { name: 'Total' });
const button = (name: string) => within(dialog()).getByRole('button', { name });

describe('BookingDialog (FE-5)', () => {
  it('opens as a modal dialog for the event with 1 ticket selected and focused', () => {
    renderDialog();

    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(dialog()).toHaveTextContent('NSCI Dome, Mumbai');
    expect(dialog()).toHaveTextContent('₹1,500.00 per ticket');
    expect(ticketsInput()).toHaveValue(1);
    expect(ticketsInput()).toHaveFocus();
    expect(total()).toHaveTextContent('₹1,500.00');
  });

  it('steps the quantity between 1 and the seats available and updates the total live', async () => {
    renderDialog({ seatsAvailable: 2 });

    expect(button('Decrease tickets')).toBeDisabled();
    await userEvent.click(button('Increase tickets'));

    expect(ticketsInput()).toHaveValue(2);
    expect(total()).toHaveTextContent('₹3,000.00');
    expect(button('Increase tickets')).toBeDisabled();
    expect(button('Decrease tickets')).toBeEnabled();
  });

  it('updates the total when a quantity is typed', async () => {
    renderDialog();

    await userEvent.clear(ticketsInput());
    await userEvent.type(ticketsInput(), '4');

    expect(total()).toHaveTextContent('₹6,000.00');
  });

  it('shows Free as the total for a free event', () => {
    renderDialog({ pricePaise: 0 });

    expect(total()).toHaveTextContent('Free');
  });

  it.each(['6', '0', ''])(
    'rejects a typed quantity of "%s" without calling the API',
    async (typed) => {
      const requests = vi.fn();
      server.use(http.post(`${API}/api/events/e-1/book`, requests));
      renderDialog();

      await userEvent.clear(ticketsInput());
      if (typed) await userEvent.type(ticketsInput(), typed);
      await userEvent.click(button('Confirm booking'));

      expect(ticketsInput()).toHaveAccessibleDescription('Choose between 1 and 5 tickets.');
      expect(ticketsInput()).toHaveAttribute('aria-invalid', 'true');
      expect(requests).not.toHaveBeenCalled();
    },
  );

  it('books the chosen quantity with the token and reports the result', async () => {
    let sent: { auth: string | null; body: unknown } | undefined;
    server.use(
      http.post(`${API}/api/events/e-1/book`, async ({ request }) => {
        sent = { auth: request.headers.get('Authorization'), body: await request.json() };
        await delay(50);
        return HttpResponse.json({ booking: booking(2), seatsAvailable: 3 }, { status: 201 });
      }),
    );
    const { onBooked } = renderDialog();

    await userEvent.click(button('Increase tickets'));
    await userEvent.click(button('Confirm booking'));

    expect(await within(dialog()).findByRole('button', { name: 'Booking…' })).toBeDisabled();
    await vi.waitFor(() =>
      expect(onBooked).toHaveBeenCalledWith({ booking: booking(2), seatsAvailable: 3 }),
    );
    expect(sent).toEqual({ auth: 'Bearer user-jwt', body: { tickets: 2 } });
  });

  it('shows an API error inside the dialog and lets the user retry', async () => {
    server.use(
      http.post(`${API}/api/events/e-1/book`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'INSUFFICIENT_SEATS',
              message: 'Only 1 seat available',
              details: { seatsAvailable: 1 },
            },
          },
          { status: 409 },
        ),
      ),
    );
    const { onBooked } = renderDialog();

    await userEvent.click(button('Confirm booking'));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Only 1 seat available');
    expect(onBooked).not.toHaveBeenCalled();
    expect(button('Confirm booking')).toBeEnabled();
  });

  it('closes on Escape and on Cancel', async () => {
    const { onClose } = renderDialog();

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.click(button('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps keyboard focus inside the dialog', async () => {
    renderDialog();

    await userEvent.tab({ shift: true });
    expect(button('Confirm booking')).toHaveFocus();

    await userEvent.tab();
    expect(ticketsInput()).toHaveFocus();
  });
});
