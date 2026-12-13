import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { http, HttpResponse } from 'msw';
import { adminSession, renderWithProviders, userSession } from '../test/render';
import { API, server } from '../test/server';

describe('App shell', () => {
  it('renders the brand and main navigation in a banner, and a main region', () => {
    renderWithProviders(<App />, { session: userSession, route: '/nowhere' });

    const banner = screen.getByRole('banner');
    expect(banner).toHaveTextContent('Event Ticket Booking');
    expect(within(banner).getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('offers a skip link as the first stop that moves focus to the main region', async () => {
    renderWithProviders(<App />, { session: userSession, route: '/nowhere' });

    await userEvent.tab();
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveFocus();
    expect(skipLink).toHaveAttribute('href', '#main');

    await userEvent.click(skipLink);
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('shows a 404 page with a way back for unknown routes', () => {
    renderWithProviders(<App />, { route: '/does-not-exist' });

    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/');
  });

  it('serves My bookings at /bookings for a logged-in user', () => {
    server.use(http.get(`${API}/api/bookings/me`, () => HttpResponse.json({ bookings: [] })));
    renderWithProviders(<App />, { session: userSession, route: '/bookings' });

    expect(screen.getByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('sends a logged-out visitor from My bookings to the login page', () => {
    renderWithProviders(<App />, { route: '/bookings' });

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('serves the new event form to admins only', () => {
    renderWithProviders(<App />, { session: adminSession, route: '/admin/events/new' });
    expect(screen.getByRole('heading', { name: 'New event' })).toBeInTheDocument();
  });

  it('shows Not authorised to a user on the new event form', () => {
    renderWithProviders(<App />, { session: userSession, route: '/admin/events/new' });
    expect(screen.getByRole('heading', { name: 'Not authorised' })).toBeInTheDocument();
  });

  it('shows Not authorised to a user on the edit event page', () => {
    renderWithProviders(<App />, { session: userSession, route: '/admin/events/e-1/edit' });
    expect(screen.getByRole('heading', { name: 'Not authorised' })).toBeInTheDocument();
  });

  it('sends a logged-out visitor from the dashboard to the login page', () => {
    renderWithProviders(<App />, { route: '/' });

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('Page titles (FE-9)', () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/api/events`, () => HttpResponse.json({ events: [] })),
      http.get(`${API}/api/bookings/me`, () => HttpResponse.json({ bookings: [] })),
    );
  });

  it.each([
    { route: '/login', session: undefined, page: 'Log in' },
    { route: '/register', session: undefined, page: 'Create an account' },
    { route: '/', session: userSession, page: 'Upcoming events' },
    { route: '/bookings', session: userSession, page: 'My bookings' },
    { route: '/admin/events/new', session: adminSession, page: 'New event' },
    { route: '/admin/events/e-1/edit', session: adminSession, page: 'Edit event' },
    { route: '/nowhere', session: undefined, page: 'Page not found' },
  ])('titles $route as "$page"', async ({ route, session, page }) => {
    renderWithProviders(<App />, { route, session });

    await vi.waitFor(() => expect(document.title).toBe(`${page} · Event Ticket Booking`));
  });
});
