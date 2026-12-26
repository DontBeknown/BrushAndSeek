import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: '.',
  timeout: 0,
  workers: 1,
  // Playwright clears this dedicated directory before each run, including old seat holds.
  outputDir: '.wrangler/results',
  use: {
    viewport: null,
    ignoreHTTPSErrors: true,
    actionTimeout: 15000,
    launchOptions: { args: ['--ignore-certificate-errors'] },
  },
  webServer: {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    command:
      'npm run build:web && wrangler dev apps/worker/dev-tabs.ts --config apps/worker/wrangler.jsonc --ip 127.0.0.1 --port 8793 --local --persist-to tests/dev/.wrangler/results/rooms --log-level error --var UPLOADS_ENABLED:true --var ALLOWED_ORIGIN:https://localhost:8793',
    url: 'https://127.0.0.1:8793',
    ignoreHTTPSErrors: true,
  },
});
