import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'https://localhost:8787',
    ignoreHTTPSErrors: true,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    // The local Worker uses a disposable self-signed certificate, never a public target.
    launchOptions: { args: ['--ignore-certificate-errors'] },
  },
  webServer: {
    command:
      'npm run build:web && wrangler dev --config apps/worker/wrangler.jsonc --persist-to .wrangler/e2e --log-level error --var PLAYER_CAP:90 --var ROOM_CREATION_LIMIT:1000 --var SOURCE_ATTEMPT_LIMIT:1000',
    url: 'https://localhost:8787',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    env: {
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_LOG_PATH: '.wrangler/logs',
      WRANGLER_HIDE_BANNER: 'true',
    },
  },
});
