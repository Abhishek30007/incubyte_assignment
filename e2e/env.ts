import { randomBytes } from 'node:crypto';

/** Ports differ from the dev servers (4000/5173) so a running dev stack doesn't interfere. */
export const API_URL = 'http://localhost:4100';
export const WEB_URL = 'http://localhost:4173';

export const DATABASE_URL =
  process.env.DATABASE_URL_E2E ?? 'postgres://tickets:tickets@localhost:5432/tickets_e2e';

export const ADMIN = { email: 'e2e-admin@example.com', password: 'e2e-admin-password' };

// Generated per run (and shared with child processes through the environment); never committed.
process.env.E2E_JWT_SECRET ??= randomBytes(48).toString('hex');

/** Environment for the API server and the admin seed script. */
export const backendEnv = {
  PORT: '4100',
  DATABASE_URL,
  JWT_SECRET: process.env.E2E_JWT_SECRET,
  CORS_ORIGIN: WEB_URL,
  BCRYPT_COST: '4',
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
};
