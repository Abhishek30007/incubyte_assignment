import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Captures README screenshots into docs/screenshots/ (run: npm run screenshots). */
export default defineConfig({
  ...base,
  testDir: './screenshots',
  reporter: 'list',
  retries: 0,
  use: { ...base.use, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
});
