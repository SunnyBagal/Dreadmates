import { defineConfig } from 'vitest/config';
// Many worktrees share one Mac. Without a limit each run takes every core, and tests everywhere start timing out.
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000, globalSetup: './tests/unit/turn.ts', maxWorkers: process.env.CI ? undefined : 3 } });
