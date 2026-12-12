import { Pool } from 'pg';
import { TEST_DATABASE_URL } from '../setup/testEnv';

export function createTestPool(): Pool {
  return new Pool({ connectionString: TEST_DATABASE_URL, max: 20 });
}

export async function truncateAll(pool: Pool): Promise<void> {
  const { rows } = await pool.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'pgmigrations'`,
  );
  if (rows.length === 0) return;
  const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
  await pool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}
