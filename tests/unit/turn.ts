import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

/** How many unit test runs the Mac does at once, over every worktree. With three workers each, that leaves cores for browsers and people. */
const RUNS = 2, LOCKF = '/usr/bin/lockf';

/** Holds a place until `free` is called. The kernel drops it if this process dies, so a killed run never blocks the rest. */
const take = (place: number): Promise<(() => void) | undefined> => new Promise((done) => {
  const held = spawn(LOCKF, ['-k', '-s', '-t', '0', `/tmp/dreadmates-unit-${place}.lock`, 'sh', '-c', 'echo held; exec cat >/dev/null'], { stdio: ['pipe', 'pipe', 'ignore'] });
  held.stdout.once('data', () => done(() => { held.stdin.end(); }));
  held.once('exit', () => done(undefined));
});

/** Every `vitest run` waits here first, however it was started. */
export default async function turn(): Promise<(() => void) | void> {
  if (process.env.CI || !existsSync(LOCKF)) return;
  for (let tries = 0; ; tries++) {
    for (let place = 0; place < RUNS; place++) { const free = await take(place); if (free) return free; }
    if (tries % 20 === 0) console.log(`Waiting: ${RUNS} other unit test runs are going.`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}
