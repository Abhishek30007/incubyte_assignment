import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { TEST_DATABASE_URL } from './testEnv';

export default function globalSetup(): void {
  const backendRoot = path.resolve(__dirname, '..', '..');
  execFileSync(
    process.execPath,
    [
      path.join(backendRoot, 'node_modules', 'node-pg-migrate', 'bin', 'node-pg-migrate.js'),
      'up',
      '-m',
      'migrations',
      '-j',
      'sql',
      '-d',
      'DATABASE_URL_TEST',
    ],
    {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL_TEST: TEST_DATABASE_URL },
      stdio: 'inherit',
    },
  );
}
