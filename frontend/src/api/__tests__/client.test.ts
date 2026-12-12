import { http, HttpResponse } from 'msw';
import { ApiError, createApiClient } from '../client';
import { API, server } from '../../test/server';

function clientWith(token: string | null = 'token-123') {
  const onUnauthorized = vi.fn();
  const client = createApiClient({ baseUrl: API, getToken: () => token, onUnauthorized });
  return { client, onUnauthorized };
}

describe('api client', () => {
  it('sends the bearer token and returns the parsed JSON body', async () => {
    let authorization: string | null = null;
    server.use(
      http.get(`${API}/api/events`, ({ request }) => {
        authorization = request.headers.get('Authorization');
        return HttpResponse.json({ events: [] });
      }),
    );

    const body = await clientWith().client.get('/api/events');

    expect(body).toEqual({ events: [] });
    expect(authorization).toBe('Bearer token-123');
  });

  it('sends no Authorization header when there is no token', async () => {
    let hasAuthorization = true;
    server.use(
      http.get(`${API}/api/health`, ({ request }) => {
        hasAuthorization = request.headers.has('Authorization');
        return HttpResponse.json({ status: 'ok' });
      }),
    );

    await clientWith(null).client.get('/api/health');

    expect(hasAuthorization).toBe(false);
  });

  it('appends query parameters to GET requests', async () => {
    let search = '';
    server.use(
      http.get(`${API}/api/events/search`, ({ request }) => {
        search = new URL(request.url).search;
        return HttpResponse.json({ events: [] });
      }),
    );

    await clientWith().client.get('/api/events/search', {
      name: 'rock night',
      category: 'concert',
    });

    expect(search).toBe('?name=rock+night&category=concert');
  });

  it('sends JSON bodies with POST and PUT', async () => {
    const received: unknown[] = [];
    server.use(
      http.post(`${API}/api/events/abc/book`, async ({ request }) => {
        expect(request.headers.get('Content-Type')).toBe('application/json');
        received.push(await request.json());
        return HttpResponse.json({ ok: true }, { status: 201 });
      }),
      http.put(`${API}/api/events/abc`, async ({ request }) => {
        received.push(await request.json());
        return HttpResponse.json({ ok: true });
      }),
    );
    const { client } = clientWith();

    await client.post('/api/events/abc/book', { tickets: 2 });
    await client.put('/api/events/abc', { name: 'Rock' });

    expect(received).toEqual([{ tickets: 2 }, { name: 'Rock' }]);
  });

  it('resolves undefined for 204 No Content', async () => {
    server.use(http.delete(`${API}/api/events/abc`, () => new HttpResponse(null, { status: 204 })));

    await expect(clientWith().client.delete('/api/events/abc')).resolves.toBeUndefined();
  });

  it('rejects with an ApiError carrying the status, code, message and details', async () => {
    server.use(
      http.post(`${API}/api/events/abc/book`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'INSUFFICIENT_SEATS',
              message: 'Only 3 seats available',
              details: { seatsAvailable: 3 },
            },
          },
          { status: 409 },
        ),
      ),
    );

    const error = await clientWith()
      .client.post('/api/events/abc/book', { tickets: 5 })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seats available',
      details: { seatsAvailable: 3 },
    });
  });

  it('calls onUnauthorized when an authenticated request gets 401', async () => {
    server.use(
      http.get(`${API}/api/bookings/me`, () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } },
          { status: 401 },
        ),
      ),
    );
    const { client, onUnauthorized } = clientWith('expired-token');

    await expect(client.get('/api/bookings/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not call onUnauthorized for a 401 on a request sent without a token (e.g. login)', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(
          { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
          { status: 401 },
        ),
      ),
    );
    const { client, onUnauthorized } = clientWith(null);

    await expect(client.post('/api/auth/login', {})).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('turns a non-JSON error response into a generic ApiError', async () => {
    server.use(
      http.get(
        `${API}/api/events`,
        () => new HttpResponse('<h1>Bad gateway</h1>', { status: 502 }),
      ),
    );

    await expect(clientWith().client.get('/api/events')).rejects.toMatchObject({
      status: 502,
      code: 'UNEXPECTED_RESPONSE',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('turns a network failure into a NETWORK_ERROR ApiError', async () => {
    server.use(http.get(`${API}/api/events`, () => HttpResponse.error()));

    await expect(clientWith().client.get('/api/events')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the server. Check your connection and try again.',
    });
  });
});
