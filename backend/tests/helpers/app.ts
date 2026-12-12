import type { Express } from 'express';
import type { Pool } from 'pg';
import { buildApp } from '../../src/app';
import { fixedClock, type Clock } from '../../src/domain/clock';

export const TEST_NOW = new Date('2027-01-01T12:00:00.000Z');
export const TEST_CORS_ORIGIN = 'http://localhost:5173';
export const TEST_JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';

export function buildTestApp(pool: Pool, clock: Clock = fixedClock(TEST_NOW)): Express {
  return buildApp({
    pool,
    clock,
    config: {
      jwtSecret: TEST_JWT_SECRET,
      jwtExpiresIn: '24h',
      bcryptCost: 4,
      corsOrigin: TEST_CORS_ORIGIN,
    },
  });
}
