import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from '../AuthContext';
import { API, server } from '../../test/server';

const STORAGE_KEY = 'tickets.auth';
const priya = { id: 'u-1', name: 'Priya Sharma', email: 'priya@example.com', role: 'user' };

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider baseUrl={API}>{children}</AuthProvider>
);

const renderAuth = () => renderHook(() => useAuth(), { wrapper });

function mockAuthEndpoint(path: 'login' | 'register') {
  const received: unknown[] = [];
  server.use(
    http.post(`${API}/api/auth/${path}`, async ({ request }) => {
      received.push(await request.json());
      return HttpResponse.json(
        { token: 'jwt-abc', user: priya },
        { status: path === 'register' ? 201 : 200 },
      );
    }),
  );
  return received;
}

describe('AuthContext', () => {
  it('starts logged out', () => {
    const { result } = renderAuth();

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
  });

  it('logs in through the API, exposing and persisting the session', async () => {
    const received = mockAuthEndpoint('login');
    const { result } = renderAuth();

    await act(() => result.current.login('priya@example.com', 'secret-pass'));

    expect(received).toEqual([{ email: 'priya@example.com', password: 'secret-pass' }]);
    expect(result.current.user).toEqual(priya);
    expect(result.current.token).toBe('jwt-abc');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')).toEqual({
      token: 'jwt-abc',
      user: priya,
    });
  });

  it('registers through the API and logs the new user in', async () => {
    const received = mockAuthEndpoint('register');
    const { result } = renderAuth();

    await act(() => result.current.register('Priya Sharma', 'priya@example.com', 'secret-pass'));

    expect(received).toEqual([
      { name: 'Priya Sharma', email: 'priya@example.com', password: 'secret-pass' },
    ]);
    expect(result.current.user).toEqual(priya);
  });

  it('stays logged out and rejects when login fails', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(
          { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
          { status: 401 },
        ),
      ),
    );
    const { result } = renderAuth();

    await expect(
      act(() => result.current.login('priya@example.com', 'wrong-pass')),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('restores a saved session on start', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'saved-jwt', user: priya }));

    const { result } = renderAuth();

    expect(result.current.user).toEqual(priya);
    expect(result.current.token).toBe('saved-jwt');
  });

  it.each([
    ['invalid JSON', '{not json'],
    ['the wrong shape', JSON.stringify({ token: 42 })],
  ])('ignores a saved session with %s', (_case, saved) => {
    localStorage.setItem(STORAGE_KEY, saved);

    const { result } = renderAuth();

    expect(result.current.user).toBeNull();
  });

  it('logs out, clearing the session and storage', async () => {
    mockAuthEndpoint('login');
    const { result } = renderAuth();
    await act(() => result.current.login('priya@example.com', 'secret-pass'));

    act(() => result.current.logout());

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('gives an api client that sends the current token', async () => {
    mockAuthEndpoint('login');
    let authorization: string | null = null;
    server.use(
      http.get(`${API}/api/bookings/me`, ({ request }) => {
        authorization = request.headers.get('Authorization');
        return HttpResponse.json({ bookings: [] });
      }),
    );
    const { result } = renderAuth();
    await act(() => result.current.login('priya@example.com', 'secret-pass'));

    await result.current.api.get('/api/bookings/me');

    expect(authorization).toBe('Bearer jwt-abc');
  });

  it('logs out automatically when an authenticated request gets 401 (FE-2)', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'expired-jwt', user: priya }));
    server.use(
      http.get(`${API}/api/bookings/me`, () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } },
          { status: 401 },
        ),
      ),
    );
    const { result } = renderAuth();

    await act(() => result.current.api.get('/api/bookings/me').catch(() => undefined));

    await waitFor(() => expect(result.current.user).toBeNull());
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('throws a clear error when used outside AuthProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
  });
});
