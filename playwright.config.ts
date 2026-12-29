import { defineConfig } from '@playwright/test';
// Behaviour tests. Frame rate is measured separately by tools/measure.mjs in a visible window.
export default defineConfig({
  globalSetup: './tests/e2e/warm.ts',
  testDir: 'tests/e2e', timeout: 55_000, fullyParallel: true, workers: 3, reporter: 'list',
  use: { channel: 'chrome', viewport: { width: 960, height: 540 }, launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } },
  webServer: [
    { command: 'node server/src/main.ts', port: 2568, env: { PORT: '2568', DM_TEST: '1' }, reuseExistingServer: false },
    { command: 'node server/src/main.ts', port: 2569, env: { PORT: '2569', DM_TEST: '1', COLYSEUS_LATENCY: '150' }, reuseExistingServer: false },
    { command: 'pnpm --filter @dreadmates/client run build && pnpm --filter @dreadmates/client exec vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: false },
  ],
});
