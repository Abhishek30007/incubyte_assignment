import type { Express } from 'express';
import type { Pool } from 'pg';
import request from 'supertest';
import { createUserRepository } from '../../src/repositories/userRepository';
import { seedAdmin } from '../../src/scripts/seedAdmin';
import { createBcryptPasswordHasher } from '../../src/security/passwordHasher';

let userCounter = 0;

/** Registers a fresh user through the API and returns their bearer token. */
export async function userToken(app: Express): Promise<string> {
  userCounter += 1;
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email: `user${userCounter}@example.com`, password: 'user-pass-1' });
  return response.body.token;
}

/** Seeds the admin and logs in through the API, returning the admin's bearer token. */
export async function adminToken(app: Express, pool: Pool): Promise<string> {
  const credentials = { ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'admin-pass-1' };
  await seedAdmin(
    { users: createUserRepository(pool), hasher: createBcryptPasswordHasher(4) },
    credentials,
  );
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: credentials.ADMIN_EMAIL, password: credentials.ADMIN_PASSWORD });
  return response.body.token;
}
