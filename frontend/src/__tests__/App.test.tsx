import { screen, within } from '@testing-library/react';
import App from '../App';
import { renderWithProviders, userSession } from '../test/render';

describe('App shell', () => {
  it('renders the brand and main navigation in a banner, and a main region', () => {
    renderWithProviders(<App />, { session: userSession, route: '/nowhere' });

    const banner = screen.getByRole('banner');
    expect(banner).toHaveTextContent('Event Ticket Booking');
    expect(within(banner).getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('shows a 404 page with a way back for unknown routes', () => {
    renderWithProviders(<App />, { route: '/does-not-exist' });

    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/');
  });

  it('sends a logged-out visitor from the dashboard to the login page', () => {
    renderWithProviders(<App />, { route: '/' });

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
