import { existsSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig } from './config/env';

if (existsSync('.env')) process.loadEnvFile('.env');

const config = loadConfig(process.env);

buildApp().listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});
