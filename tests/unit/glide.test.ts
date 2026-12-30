import { expect, test } from 'vitest';
import { CLIMB_GLIDE, close } from '../../client/src/glide.ts';

const DT = 1 / 60;
/** The gap left when the server's word comes back, for a ping in seconds: by then we have climbed on, at 4.8 m/s, from where we were drawn swimming. */
const gapAt = (ping: number) => ({ x: 0.6, y: -4.8 * ping, z: 0.4 });
const size = (v: { x: number; y: number; z: number }): number => Math.hypot(v.x, v.y, v.z);

test.each([0.15, 0.3, 0.67])('climbing aboard never lurches, at a ping of %d s', (ping) => {
  const gap = gapAt(ping);
  let fastest = 0, took = 0;
  while (size(gap) > 0.05) { const was = size(gap); close(gap, DT, CLIMB_GLIDE.ease, CLIMB_GLIDE.most); fastest = Math.max(fastest, (was - size(gap)) / DT); took += DT; }
  // With the climb's own 4.8 m/s this stays below the 11 m/s that crew.spec.ts calls a snap.
  expect(fastest + 4.8).toBeLessThan(11);
  expect(took).toBeLessThan(1.8);
});
