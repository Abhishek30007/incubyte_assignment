import request from 'supertest';
import { buildTestApp } from '../helpers/app';
import { createTestPool } from '../helpers/db';

describe('GET /api/health', () => {
  const pool = createTestPool();

  afterAll(async () => {
    await pool.end();
  });

  it('responds 200 with status ok', async () => {
    const response = await request(buildTestApp(pool)).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
