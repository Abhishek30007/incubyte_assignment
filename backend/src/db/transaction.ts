import type { Pool } from 'pg';
import type { Queryable } from './queryable';

export type TransactionRunner = <T>(work: (client: Queryable) => Promise<T>) => Promise<T>;

/** Runs work in BEGIN/COMMIT on one pooled client, rolling back if it throws. */
export function createTransactionRunner(pool: Pool): TransactionRunner {
  return async (work) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  };
}
