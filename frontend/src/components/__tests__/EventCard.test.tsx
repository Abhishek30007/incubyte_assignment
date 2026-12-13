import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { EventCard } from '../EventCard';
import type { EventDto } from '../../types';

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

const BEFORE_START = Date.parse('2027-01-10T14:29:59.999Z');

interface CardOptions {
  now?: number;
  onBook?: () => void;
  canEdit?: boolean;
}

const renderCard = (
  overrides: Partial<EventDto> = {},
  { now = BEFORE_START, onBook = vi.fn(), canEdit = false }: CardOptions = {},
) =>
  render(
    <MemoryRouter>
      <EventCard
        event={{ ...rockNight, ...overrides }}
        now={now}
        onBook={onBook}
        canEdit={canEdit}
      />
    </MemoryRouter>,
  );

const card = () => screen.getByRole('article', { name: 'Rock Night' });

describe('EventCard (FE-3)', () => {
  it('shows name, code, category, venue, local date/time, price and seats left', () => {
    renderCard();

    expect(within(card()).getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(card()).toHaveTextContent('ROCK-2027');
    expect(card()).toHaveTextContent('Concert');
    expect(card()).toHaveTextContent('NSCI Dome, Mumbai');
    expect(card()).toHaveTextContent('₹1,500.00');
    expect(card()).toHaveTextContent('200 seats left');
    const time = within(card()).getByText('Sun, 10 Jan, 2027, 8:00 pm');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2027-01-10T14:30:00.000Z');
  });

  it('shows Free for a free event', () => {
    renderCard({ pricePaise: 0 });

    expect(card()).toHaveTextContent('Free');
  });

  it('shows a Sold out badge instead of a seat count when no seats are left', () => {
    renderCard({ seatsAvailable: 0 });

    expect(within(card()).getByText('Sold out')).toBeInTheDocument();
    expect(within(card()).queryByText('Few left')).not.toBeInTheDocument();
    expect(card()).not.toHaveTextContent('0 seats left');
  });

  it.each([
    [10, '10 seats left'],
    [1, '1 seat left'],
  ])('shows a Few left badge with %i seats', (seats, label) => {
    renderCard({ seatsAvailable: seats });

    expect(within(card()).getByText('Few left')).toBeInTheDocument();
    expect(card()).toHaveTextContent(label);
  });

  it('shows no availability badge with plenty of seats', () => {
    renderCard({ seatsAvailable: 11 });

    expect(within(card()).queryByText('Few left')).not.toBeInTheDocument();
    expect(within(card()).queryByText('Sold out')).not.toBeInTheDocument();
  });
});

describe('EventCard Book button (FE-5)', () => {
  it('offers an enabled Book button that reports the click', async () => {
    const onBook = vi.fn();
    renderCard({}, { onBook });

    await userEvent.click(within(card()).getByRole('button', { name: 'Book' }));

    expect(onBook).toHaveBeenCalledOnce();
  });

  it('disables booking with an explanation when sold out', () => {
    renderCard({ seatsAvailable: 0 });

    expect(within(card()).getByRole('button', { name: 'No seats left' })).toBeDisabled();
    expect(within(card()).queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
  });

  it.each([
    ['exactly at the start time', Date.parse('2027-01-10T14:30:00.000Z')],
    ['after the start time', Date.parse('2027-01-10T15:00:00.000Z')],
  ])('disables booking with an explanation %s', (_, now) => {
    renderCard({}, { now });

    expect(within(card()).getByRole('button', { name: 'Booking closed' })).toBeDisabled();
  });
});

describe('EventCard admin controls (FE-7)', () => {
  it('links admins to the edit page', () => {
    renderCard({}, { canEdit: true });

    expect(within(card()).getByRole('link', { name: 'Edit Rock Night' })).toHaveAttribute(
      'href',
      '/admin/events/e-1/edit',
    );
  });

  it('shows no edit link otherwise', () => {
    renderCard();

    expect(within(card()).queryByRole('link')).not.toBeInTheDocument();
  });
});
