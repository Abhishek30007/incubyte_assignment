import type { Express } from 'express';
import type { Pool } from 'pg';
import request from 'supertest';
import { createUserRepository } from '../../src/repositories/userRepository';
import { seedAdmin } from '../../src/scripts/seedAdmin';
import { createBcryptPasswordHasher } from '../../src/security/passwordHasher';

let userCounter = 0;

export interface RegisteredUser {
  token: string;
  userId: string;
}

/** Registers a fresh user through the API and returns their bearer token and id. */
export async function registerUser(app: Express): Promise<RegisteredUser> {
  userCounter += 1;
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email: `user${userCounter}@example.com`, password: 'user-pass-1' });
  return { token: response.body.token, userId: response.body.user.id };
}

/** Registers a fresh user through the API and returns their bearer token. */
export async function userToken(app: Express): Promise<string> {
  return (await registerUser(app)).token;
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
