import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 45000,
  use: { baseURL: 'http://localhost:5173', headless: true },
  webServer: [
    { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true },
    { command: 'pnpm dev:console', url: 'http://127.0.0.1:5174', reuseExistingServer: true },
    { command: 'pnpm dev:api', url: 'http://127.0.0.1:8787/health', reuseExistingServer: true },
  ],
  reporter: 'list',
});
