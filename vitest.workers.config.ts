import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: 'tests/runtime/wrangler.jsonc' },
    }),
  ],
  test: { include: ['workers/**/test/*.test.ts'], testTimeout: 30000 },
});
