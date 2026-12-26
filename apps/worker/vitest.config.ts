import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './apps/worker/wrangler.jsonc' },
    }),
  ],
  test: {
    setupFiles: ['./apps/worker/test/setup.ts'],
    include: ['apps/worker/test/**/*.test.ts'],
  },
});
