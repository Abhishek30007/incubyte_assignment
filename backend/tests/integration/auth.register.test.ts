import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildTestApp, TEST_JWT_SECRET, TEST_NOW } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

const validBody = { name: 'Priya Sharma', email: 'priya@example.com', password: 'secret-pass' };

describe('POST /api/auth/register', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  const register = (body: object) => request(app).post('/api/auth/register').send(body);

  const countUsers = async (): Promise<number> => {
    const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM users');
    return Number(rows[0]?.count);
  };

  describe('success', () => {
    it('responds 201 with a token and the public user, role user', async () => {
      const response = await register(validBody);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        token: expect.any(String),
        user: {
          id: expect.stringMatching(/^[0-9a-f-]{36}$/),
          name: 'Priya Sharma',
          email: 'priya@example.com',
          role: 'user',
        },
      });
    });

    it('trims the name and stores the email trimmed and lowercased', async () => {
      const response = await register({
        ...validBody,
        name: '  Priya Sharma  ',
        email: '  Priya@Example.COM ',
      });

      expect(response.status).toBe(201);
      expect(response.body.user).toMatchObject({
        name: 'Priya Sharma',
        email: 'priya@example.com',
      });
      const { rows } = await pool.query('SELECT name, email FROM users');
      expect(rows).toEqual([{ name: 'Priya Sharma', email: 'priya@example.com' }]);
    });

    it('stores a bcrypt hash of the password, never the plain text', async () => {
      await register(validBody);

      const { rows } = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM users',
      );
      const hash = rows[0]?.password_hash ?? '';
      expect(hash).not.toBe(validBody.password);
      await expect(bcrypt.compare(validBody.password, hash)).resolves.toBe(true);
    });

    it('never returns the password or its hash', async () => {
      const response = await register(validBody);

      expect(JSON.stringify(response.body)).not.toMatch(/password/i);
    });

    it('issues a JWT whose payload carries the user id as sub and the role', async () => {
      const response = await register(validBody);

      const payload = jwt.verify(response.body.token, TEST_JWT_SECRET, {
        clockTimestamp: Math.floor(TEST_NOW.getTime() / 1000),
      });
      expect(payload).toMatchObject({ sub: response.body.user.id, role: 'user' });
    });
  });

  describe('duplicate email', () => {
    it('responds 409 EMAIL_TAKEN for an existing email regardless of case', async () => {
      await register(validBody);

      const response = await register({ ...validBody, email: 'PRIYA@example.com' });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'EMAIL_TAKEN', message: expect.any(String) },
      });
      expect(await countUsers()).toBe(1);
    });
  });

  describe('validation', () => {
    it.each([
      ['missing name', { email: validBody.email, password: validBody.password }],
      ['blank name', { ...validBody, name: '   ' }],
      ['name longer than 100 chars', { ...validBody, name: 'a'.repeat(101) }],
      ['invalid email', { ...validBody, email: 'not-an-email' }],
      ['missing email', { name: validBody.name, password: validBody.password }],
      ['password shorter than 8 chars', { ...validBody, password: 'a'.repeat(7) }],
      ['password longer than 72 chars', { ...validBody, password: 'a'.repeat(73) }],
      ['non-string password', { ...validBody, password: 12345678 }],
      ['role field (BR-6.3)', { ...validBody, role: 'admin' }],
      ['unknown field', { ...validBody, nickname: 'pri' }],
    ])('responds 422 VALIDATION_ERROR for %s and creates no user', async (_case, body) => {
      const response = await register(body);

      expect(response.status).toBe(422);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: expect.any(String),
          details: expect.any(Array),
        },
      });
      expect(await countUsers()).toBe(0);
    });

    it('accepts a name of exactly 100 chars and passwords of exactly 8 and 72 chars', async () => {
      const longName = await register({ ...validBody, name: 'a'.repeat(100) });
      const shortPassword = await register({
        ...validBody,
        email: 'a@example.com',
        password: 'a'.repeat(8),
      });
      const longPassword = await register({
        ...validBody,
        email: 'b@example.com',
        password: 'a'.repeat(72),
      });

      expect([longName.status, shortPassword.status, longPassword.status]).toEqual([201, 201, 201]);
    });
  });
});
