import request from 'supertest';
import { buildApp } from '../../src/app';

describe('GET /api/health', () => {
  it('responds 200 with status ok', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
