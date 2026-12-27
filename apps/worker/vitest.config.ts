import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: {
    FULL_WRITE_RUN: JSON.stringify(process.env.FULL_WRITE_RUN === '1'),
  },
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
