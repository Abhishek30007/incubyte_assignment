import bcrypt from 'bcrypt';
import request from 'supertest';
import { createUserRepository } from '../../src/repositories/userRepository';
import { seedAdmin } from '../../src/scripts/seedAdmin';
import { createBcryptPasswordHasher } from '../../src/security/passwordHasher';
import { buildTestApp } from '../helpers/app';
import { createTestPool, truncateAll } from '../helpers/db';

const adminEnv = { ADMIN_EMAIL: '  Arjun@Example.com ', ADMIN_PASSWORD: 'admin-pass-1' };

describe('seedAdmin', () => {
  const pool = createTestPool();
  const app = buildTestApp(pool);
  const deps = { users: createUserRepository(pool), hasher: createBcryptPasswordHasher(4) };

  beforeEach(async () => {
    await truncateAll(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  const usersInDb = async () => {
    const { rows } = await pool.query<{
      name: string;
      email: string;
      role: string;
      password_hash: string;
    }>('SELECT name, email, role, password_hash FROM users');
    return rows;
  };

  const login = (email: string, password: string) =>
    request(app).post('/api/auth/login').send({ email, password });

  it('creates an admin with a lowercased email and a bcrypt-hashed password', async () => {
    const result = await seedAdmin(deps, adminEnv);

    expect(result).toMatchObject({
      created: true,
      user: { email: 'arjun@example.com', role: 'admin' },
    });
    const [row] = await usersInDb();
    expect(row).toMatchObject({ name: 'Admin', email: 'arjun@example.com', role: 'admin' });
    await expect(bcrypt.compare(adminEnv.ADMIN_PASSWORD, row?.password_hash ?? '')).resolves.toBe(
      true,
    );
  });

  it('produces an admin who can log in through the API', async () => {
    await seedAdmin(deps, adminEnv);

    const response = await login('arjun@example.com', adminEnv.ADMIN_PASSWORD);

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe('admin');
  });

  it('is idempotent and resets the password when run again', async () => {
    await seedAdmin(deps, adminEnv);

    const result = await seedAdmin(deps, { ...adminEnv, ADMIN_PASSWORD: 'new-admin-pass' });

    expect(result.created).toBe(false);
    expect(await usersInDb()).toHaveLength(1);
    expect((await login('arjun@example.com', 'new-admin-pass')).status).toBe(200);
    expect((await login('arjun@example.com', adminEnv.ADMIN_PASSWORD)).status).toBe(401);
  });

  it('promotes an existing user with that email to admin, keeping their name', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Arjun Mehta', email: 'arjun@example.com', password: 'user-pass-1' });

    const result = await seedAdmin(deps, adminEnv);

    expect(result).toMatchObject({ created: false, user: { role: 'admin' } });
    expect(await usersInDb()).toEqual([
      expect.objectContaining({ name: 'Arjun Mehta', email: 'arjun@example.com', role: 'admin' }),
    ]);
  });

  it.each([
    ['ADMIN_EMAIL', { ADMIN_PASSWORD: adminEnv.ADMIN_PASSWORD }],
    ['ADMIN_EMAIL', { ...adminEnv, ADMIN_EMAIL: 'not-an-email' }],
    ['ADMIN_PASSWORD', { ADMIN_EMAIL: adminEnv.ADMIN_EMAIL }],
    ['ADMIN_PASSWORD', { ...adminEnv, ADMIN_PASSWORD: 'short' }],
  ])('rejects an invalid %s and creates no user', async (variable, env) => {
    await expect(seedAdmin(deps, env)).rejects.toThrow(variable);
    expect(await usersInDb()).toHaveLength(0);
  });
});
