import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { RequireAdmin } from '../RequireAdmin';
import { RequireAuth } from '../RequireAuth';
import { adminSession, renderWithProviders, userSession } from '../../test/render';

const testRoutes = (
  <Routes>
    <Route path="/login" element={<h1>Login page</h1>} />
    <Route element={<RequireAuth />}>
      <Route path="/bookings" element={<h1>My bookings page</h1>} />
    </Route>
    <Route element={<RequireAdmin />}>
      <Route path="/admin" element={<h1>Admin page</h1>} />
    </Route>
  </Routes>
);

describe('route guards (FE-2)', () => {
  describe('RequireAuth', () => {
    it('redirects a logged-out visitor to /login', () => {
      renderWithProviders(testRoutes, { route: '/bookings' });

      expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'My bookings page' })).not.toBeInTheDocument();
    });

    it('renders the page for a logged-in user', () => {
      renderWithProviders(testRoutes, { route: '/bookings', session: userSession });

      expect(screen.getByRole('heading', { name: 'My bookings page' })).toBeInTheDocument();
    });
  });

  describe('RequireAdmin', () => {
    it('redirects a logged-out visitor to /login', () => {
      renderWithProviders(testRoutes, { route: '/admin' });

      expect(screen.getByRole('heading', { name: 'Login page' })).toBeInTheDocument();
    });

    it('shows "Not authorised" to a non-admin user instead of the page', () => {
      renderWithProviders(testRoutes, { route: '/admin', session: userSession });

      expect(screen.getByRole('heading', { name: 'Not authorised' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Admin page' })).not.toBeInTheDocument();
    });

    it('renders the page for an admin', () => {
      renderWithProviders(testRoutes, { route: '/admin', session: adminSession });

      expect(screen.getByRole('heading', { name: 'Admin page' })).toBeInTheDocument();
    });
  });
});
