// Vercel entrypoint: Vercel runs this default-exported Express app as a Function (see ../vercel.json).
// Local dev still uses src/server.ts, which calls listen().
import { Pool } from 'pg';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config/env';
import { systemClock } from '../src/domain/clock';

const config = loadConfig(process.env);
const pool = new Pool({ connectionString: config.databaseUrl, max: 5 });

export default buildApp({ pool, clock: systemClock, config });
