import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import type { AuthResponse } from '../types';
import { API } from './server';

export const userSession: AuthResponse = {
  token: 'user-jwt',
  user: { id: 'u-1', name: 'Priya Sharma', email: 'priya@example.com', role: 'user' },
};

export const adminSession: AuthResponse = {
  token: 'admin-jwt',
  user: { id: 'a-1', name: 'Admin', email: 'admin@example.com', role: 'admin' },
};

interface RenderOptions {
  route?: string;
  session?: AuthResponse;
}

/** Renders inside a MemoryRouter and AuthProvider, optionally already logged in. */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', session }: RenderOptions = {},
) {
  if (session) localStorage.setItem('tickets.auth', JSON.stringify(session));
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider baseUrl={API}>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}
