import { defineConfig } from 'vitest/config';
// Many worktrees share one Mac. Without a limit each run takes every core, and tests everywhere start timing out.
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'], /* A stuck test, not a slow Mac: whole fights take 3 seconds of work, and over 60 by the clock when others are busy. */ testTimeout: 180_000, globalSetup: './tests/unit/turn.ts', maxWorkers: process.env.CI ? undefined : 3 } });
