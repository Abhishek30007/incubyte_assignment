import request from 'supertest';
import { buildTestApp } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

describe('error responses (FR-SYS-1)', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('unknown route', () => {
    it.each([
      ['get', '/api/does-not-exist'],
      ['post', '/api/does-not-exist'],
      ['delete', '/api/auth'],
      ['get', '/'],
    ] as const)(
      '%s %s responds 404 NOT_FOUND in the uniform error format',
      async (method, path) => {
        const response = await request(app)[method](path);

        expect(response.status).toBe(404);
        expect(response.headers['content-type']).toMatch(/application\/json/);
        expect(response.body).toEqual({
          error: { code: 'NOT_FOUND', message: expect.any(String) },
        });
      },
    );
  });

  describe('malformed JSON body', () => {
    const sendRaw = (path: string, raw: string) =>
      request(app).post(path).set('Content-Type', 'application/json').send(raw);

    it('responds 400 MALFORMED_JSON in the uniform error format', async () => {
      const response = await sendRaw('/api/auth/login', '{"email": "priya@example.com",');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'MALFORMED_JSON', message: expect.any(String) },
      });
    });

    it('does not leak parser internals or a stack trace in the message', async () => {
      const response = await sendRaw('/api/auth/login', '{bad json');

      expect(JSON.stringify(response.body)).not.toMatch(/SyntaxError|at JSON\.parse|position/i);
    });

    it('creates nothing when register receives malformed JSON', async () => {
      const response = await sendRaw('/api/auth/register', '{"name": "Priya", ');

      expect(response.status).toBe(400);
      const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM users');
      expect(Number(rows[0]?.count)).toBe(0);
    });
  });
});
