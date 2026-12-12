import { existsSync } from 'node:fs';
import { Pool } from 'pg';
import { buildApp } from './app';
import { loadConfig } from './config/env';
import { systemClock } from './domain/clock';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig(process.env);
const pool = new Pool({ connectionString: config.databaseUrl });

buildApp({ pool, clock: systemClock, config }).listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});
