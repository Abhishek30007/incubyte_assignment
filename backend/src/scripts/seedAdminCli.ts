import { existsSync } from 'node:fs';
import { Pool } from 'pg';
import { loadConfig } from '../config/env';
import { createUserRepository } from '../repositories/userRepository';
import { createBcryptPasswordHasher } from '../security/passwordHasher';
import { seedAdmin } from './seedAdmin';

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const config = loadConfig(process.env);
  const pool = new Pool({ connectionString: config.databaseUrl });
  try {
    const { user, created } = await seedAdmin(
      { users: createUserRepository(pool), hasher: createBcryptPasswordHasher(config.bcryptCost) },
      process.env,
    );
    console.log(`${created ? 'Created' : 'Updated'} admin ${user.email}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
