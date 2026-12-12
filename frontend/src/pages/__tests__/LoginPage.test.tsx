import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { LoginPage } from '../LoginPage';
import { renderWithProviders, userSession } from '../../test/render';
import { API, server } from '../../test/server';

const routes = (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/" element={<h1>Dashboard</h1>} />
    <Route path="/register" element={<h1>Register page</h1>} />
  </Routes>
);

const renderLogin = () => renderWithProviders(routes, { route: '/login' });

function mockLogin(respond: () => Response | Promise<Response>) {
  const requests: unknown[] = [];
  server.use(
    http.post(`${API}/api/auth/login`, async ({ request }) => {
      requests.push(await request.json());
      return respond();
    }),
  );
  return requests;
}

const fill = async (email: string, password: string) => {
  if (email) await userEvent.type(screen.getByLabelText('Email'), email);
  if (password) await userEvent.type(screen.getByLabelText('Password'), password);
};

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Log in' }));

describe('LoginPage (FE-1)', () => {
  it('renders a labelled email and password form with a link to register', () => {
    renderLogin();

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('validates required fields on the client without calling the API', async () => {
    const requests = mockLogin(() => HttpResponse.json(userSession));
    renderLogin();

    await submit();

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email is required');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Password is required');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toEqual([]);
  });

  it('rejects an invalid email on the client', async () => {
    const requests = mockLogin(() => HttpResponse.json(userSession));
    renderLogin();

    await fill('not-an-email', 'secret-pass');
    await submit();

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address',
    );
    expect(requests).toEqual([]);
  });

  it('logs in, stores the session and goes to the dashboard', async () => {
    const requests = mockLogin(() => HttpResponse.json(userSession));
    renderLogin();

    await fill('priya@example.com', 'secret-pass');
    await submit();

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(requests).toEqual([{ email: 'priya@example.com', password: 'secret-pass' }]);
    expect(JSON.parse(localStorage.getItem('tickets.auth') ?? 'null')).toEqual(userSession);
  });

  it('shows the server error inline and stays on the page', async () => {
    mockLogin(() =>
      HttpResponse.json(
        { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
        { status: 401 },
      ),
    );
    renderLogin();

    await fill('priya@example.com', 'wrong-pass');
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('disables the submit button while the request is pending', async () => {
    mockLogin(async () => {
      await delay(100);
      return HttpResponse.json(userSession);
    });
    renderLogin();

    await fill('priya@example.com', 'secret-pass');
    await submit();

    expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('redirects an already logged-in user to the dashboard', () => {
    renderWithProviders(routes, { route: '/login', session: userSession });

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});
