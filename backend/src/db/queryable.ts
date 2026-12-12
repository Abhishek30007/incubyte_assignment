import type { Pool, PoolClient } from 'pg';

/** A pool or a transaction client, so repositories can join a caller's transaction. */
export type Queryable = Pool | PoolClient;
