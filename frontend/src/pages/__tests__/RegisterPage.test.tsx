import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { RegisterPage } from '../RegisterPage';
import { renderWithProviders, userSession } from '../../test/render';
import { API, server } from '../../test/server';

const routes = (
  <Routes>
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/" element={<h1>Dashboard</h1>} />
    <Route path="/login" element={<h1>Login page</h1>} />
  </Routes>
);

const renderRegister = () => renderWithProviders(routes, { route: '/register' });

function mockRegister(respond: () => Response | Promise<Response>) {
  const requests: unknown[] = [];
  server.use(
    http.post(`${API}/api/auth/register`, async ({ request }) => {
      requests.push(await request.json());
      return respond();
    }),
  );
  return requests;
}

interface Form {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

const valid: Required<Form> = {
  name: 'Priya Sharma',
  email: 'priya@example.com',
  password: 'secret-pass',
  confirm: 'secret-pass',
};

async function fillAndSubmit(form: Form) {
  const fields: [string, string | undefined][] = [
    ['Name', form.name],
    ['Email', form.email],
    ['Password', form.password],
    ['Confirm password', form.confirm],
  ];
  for (const [label, value] of fields) {
    if (value) await userEvent.type(screen.getByLabelText(label), value);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

const created = () => HttpResponse.json(userSession, { status: 201 });

describe('RegisterPage (FE-1)', () => {
  it('renders labelled name, email, password and confirm fields with a link to log in', () => {
    renderRegister();

    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
    for (const label of ['Name', 'Email', 'Password', 'Confirm password']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login');
  });

  it.each([
    ['a missing name', { ...valid, name: '' }, 'Name', 'Name is required'],
    ['a blank name', { ...valid, name: '   ' }, 'Name', 'Name is required'],
    [
      'a name over 100 characters',
      { ...valid, name: 'a'.repeat(101) },
      'Name',
      'Name must be at most 100 characters',
    ],
    ['an invalid email', { ...valid, email: 'nope' }, 'Email', 'Enter a valid email address'],
    [
      'a short password',
      { ...valid, password: 'short', confirm: 'short' },
      'Password',
      'Password must be at least 8 characters',
    ],
    [
      'a password over 72 characters',
      { ...valid, password: 'a'.repeat(73), confirm: 'a'.repeat(73) },
      'Password',
      'Password must be at most 72 characters',
    ],
    [
      'a mismatched confirmation',
      { ...valid, confirm: 'different-pass' },
      'Confirm password',
      'Passwords do not match',
    ],
  ])('flags %s on the client without calling the API', async (_case, form, label, message) => {
    const requests = mockRegister(created);
    renderRegister();

    await fillAndSubmit(form);

    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    expect(requests).toEqual([]);
  });

  it('registers with a trimmed name, logs in and goes to the dashboard', async () => {
    const requests = mockRegister(created);
    renderRegister();

    await fillAndSubmit({ ...valid, name: '  Priya Sharma ' });

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(requests).toEqual([
      { name: 'Priya Sharma', email: 'priya@example.com', password: 'secret-pass' },
    ]);
    expect(localStorage.getItem('tickets.auth')).not.toBeNull();
  });

  it('shows a server error such as EMAIL_TAKEN inline', async () => {
    mockRegister(() =>
      HttpResponse.json(
        { error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' } },
        { status: 409 },
      ),
    );
    renderRegister();

    await fillAndSubmit(valid);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists',
    );
    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
  });

  it('disables the submit button while the request is pending', async () => {
    mockRegister(async () => {
      await delay(100);
      return created();
    });
    renderRegister();

    await fillAndSubmit(valid);

    expect(screen.getByRole('button', { name: 'Creating account…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});
