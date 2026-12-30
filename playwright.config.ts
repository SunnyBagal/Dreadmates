import { defineConfig } from '@playwright/test';
import { CLIENT, SERVER, SLOW_SERVER } from './tests/e2e/ports.ts';
// Behaviour tests. Frame rate is measured separately by tools/measure.mjs in a visible window.
export default defineConfig({
  globalSetup: './tests/e2e/warm.ts',
  testDir: 'tests/e2e', timeout: 55_000, fullyParallel: true,
  // One page after another. Three at once, beside other work on this Mac, starve the game server, and it falls behind the clock.
  workers: Number(process.env.DM_WORKERS ?? 1), reporter: 'list',
  use: { channel: 'chrome', viewport: { width: 960, height: 540 }, launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } },
  webServer: [
    { command: 'node server/src/main.ts', port: SERVER, env: { PORT: String(SERVER), DM_TEST: '1' }, reuseExistingServer: false },
    { command: 'node server/src/main.ts', port: SLOW_SERVER, env: { PORT: String(SLOW_SERVER), DM_TEST: '1', COLYSEUS_LATENCY: '150' }, reuseExistingServer: false },
    { command: `pnpm --filter @dreadmates/client run build && pnpm --filter @dreadmates/client exec vite preview --port ${CLIENT} --strictPort`, port: CLIENT, reuseExistingServer: false },
  ],
});
