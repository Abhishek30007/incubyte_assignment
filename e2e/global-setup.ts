import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { backendEnv, DATABASE_URL } from './env';

const backendDir = fileURLToPath(new URL('../backend', import.meta.url));

/** Migrates and empties the e2e database, then seeds the admin account. */
export default async function globalSetup(): Promise<void> {
  const env = { ...process.env, ...backendEnv };
  execSync('npm run migrate -- up', { cwd: backendDir, env, stdio: 'inherit' });

  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    await client.query('TRUNCATE bookings, events, users RESTART IDENTITY CASCADE');
  } finally {
    await client.end();
  }

  execSync('npx tsx src/scripts/seedAdminCli.ts', { cwd: backendDir, env, stdio: 'inherit' });
}
