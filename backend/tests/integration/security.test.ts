import request from 'supertest';
import { buildTestApp, TEST_CORS_ORIGIN } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

describe('HTTP hardening (PRD §9)', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  describe('security headers (helmet)', () => {
    it('sets nosniff and frame protection headers and hides X-Powered-By', async () => {
      const response = await request(app).get('/api/health');

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('CORS', () => {
    it('allows the configured origin', async () => {
      const response = await request(app).get('/api/health').set('Origin', TEST_CORS_ORIGIN);

      expect(response.headers['access-control-allow-origin']).toBe(TEST_CORS_ORIGIN);
    });

    it('answers a preflight from the configured origin, allowing Authorization', async () => {
      const response = await request(app)
        .options('/api/events')
        .set('Origin', TEST_CORS_ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type');

      expect(response.status).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBe(TEST_CORS_ORIGIN);
      expect(response.headers['access-control-allow-headers']?.toLowerCase()).toContain(
        'authorization',
      );
    });

    it('does not grant any other origin', async () => {
      const response = await request(app).get('/api/health').set('Origin', 'https://evil.example');

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('request body size limit (10 kb)', () => {
    const bodyOfSize = (bytes: number) =>
      JSON.stringify({
        name: 'x'.repeat(bytes),
        email: 'big@example.com',
        password: 'secret-pass',
      });

    it('responds 413 PAYLOAD_TOO_LARGE for a body over 10 kb and creates nothing', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send(bodyOfSize(11 * 1024));

      expect(response.status).toBe(413);
      expect(response.body).toEqual({
        error: { code: 'PAYLOAD_TOO_LARGE', message: expect.any(String) },
      });
      const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM users');
      expect(Number(rows[0]?.count)).toBe(0);
    });

    it('still parses a body just under 10 kb (here rejected by validation, not by size)', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send(bodyOfSize(9 * 1024));

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
