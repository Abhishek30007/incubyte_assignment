import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildTestApp, TEST_JWT_SECRET, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

const account = { name: 'Priya Sharma', email: 'priya@example.com', password: 'secret-pass' };

describe('POST /api/auth/login', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  let userId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    const registered = await request(app).post('/api/auth/register').send(account);
    userId = registered.body.user.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  const login = (body: object) => request(app).post('/api/auth/login').send(body);

  describe('success', () => {
    it('responds 200 with a token and the public user', async () => {
      const response = await login({ email: account.email, password: account.password });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        token: expect.any(String),
        user: { id: userId, name: account.name, email: account.email, role: 'user' },
      });
      expect(JSON.stringify(response.body)).not.toMatch(/password/i);
    });

    it('matches the email case-insensitively and ignores surrounding spaces', async () => {
      const response = await login({ email: '  PRIYA@Example.com ', password: account.password });

      expect(response.status).toBe(200);
      expect(response.body.user.id).toBe(userId);
    });

    it('issues a JWT whose payload carries the user id as sub and the role', async () => {
      const response = await login({ email: account.email, password: account.password });

      const payload = jwt.verify(response.body.token, TEST_JWT_SECRET, {
        clockTimestamp: Math.floor(TEST_NOW.getTime() / 1000),
      });
      expect(payload).toMatchObject({ sub: userId, role: 'user' });
    });
  });

  describe('invalid credentials', () => {
    it('responds 401 INVALID_CREDENTIALS for a wrong password', async () => {
      const response = await login({ email: account.email, password: 'wrong-password' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: expect.any(String) },
      });
    });

    it('responds 401 INVALID_CREDENTIALS for an unknown email', async () => {
      const response = await login({ email: 'nobody@example.com', password: account.password });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('gives the identical response body for unknown email and wrong password', async () => {
      const wrongPassword = await login({ email: account.email, password: 'wrong-password' });
      const unknownEmail = await login({ email: 'nobody@example.com', password: 'wrong-password' });

      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });
  });

  describe('validation', () => {
    it.each([
      ['missing email', { password: account.password }],
      ['invalid email', { email: 'not-an-email', password: account.password }],
      ['missing password', { email: account.email }],
      ['empty password', { email: account.email, password: '' }],
      ['non-string password', { email: account.email, password: 12345678 }],
      ['unknown field', { email: account.email, password: account.password, remember: true }],
    ])('responds 422 VALIDATION_ERROR for %s', async (_case, body) => {
      const response = await login(body);

      expect(response.status).toBe(422);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: expect.any(String),
        details: expect.any(Array),
      });
    });
  });
});
