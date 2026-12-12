import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { NavBar } from '../NavBar';
import { adminSession, renderWithProviders, userSession } from '../../test/render';

const withLoginRoute = (
  <Routes>
    <Route path="/" element={<NavBar />} />
    <Route path="/login" element={<h1>Login page</h1>} />
  </Routes>
);

const nav = () => screen.getByRole('navigation', { name: 'Main' });

describe('NavBar (FE-2)', () => {
  it('offers Log in and Register links when logged out', () => {
    renderWithProviders(withLoginRoute);

    expect(within(nav()).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(within(nav()).getByRole('link', { name: 'Register' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(nav()).queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it('shows the user their links and name, but no admin links', () => {
    renderWithProviders(withLoginRoute, { session: userSession });

    expect(within(nav()).getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/');
    expect(within(nav()).getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(nav()).toHaveTextContent('Priya Sharma');
    expect(within(nav()).queryByRole('link', { name: 'New event' })).not.toBeInTheDocument();
    expect(within(nav()).queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('shows admins a New event link', () => {
    renderWithProviders(withLoginRoute, { session: adminSession });

    expect(within(nav()).getByRole('link', { name: 'New event' })).toHaveAttribute(
      'href',
      '/admin/events/new',
    );
  });

  it('logs out and goes to the login page', async () => {
    renderWithProviders(withLoginRoute, { session: userSession });

    await userEvent.click(within(nav()).getByRole('button', { name: 'Log out' }));

    expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
    expect(localStorage.getItem('tickets.auth')).toBeNull();
  });
});
