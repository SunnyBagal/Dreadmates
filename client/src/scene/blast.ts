import { groundHeight, type Sea, type Vec3 } from '@dreadmates/shared';
import type { Audio } from '../audio.ts';
import type { BattleFx } from './battle.ts';
import type { Spray } from './spray.ts';
import type { Wake } from './wake.ts';

/** A powder keg goes up: a ball of fire, staves flying, smoke that hangs, and a column of water if it was afloat. */
export function explode(at: Vec3, fx: BattleFx, spray: Spray, wake: Wake, audio: Audio, sea: Sea, eye: Vec3): number {
  const r = Math.random, far = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), y = sea.height(at.x, at.z), wet = groundHeight(at.x, at.z) < -1.3 && at.y - y < 1;
  for (let i = 0; i < 16; i++) {
    const g = i * 2.4, up = r(), out = (1 - up * 0.6) * (5 + r() * 7);
    fx.puffAt(at.x, at.y + 0.2, at.z, Math.sin(g) * out, 2 + up * 9, Math.cos(g) * out, 0.9 + r() * 0.5, 0.28 + r() * 0.3, 1, 1);
  }
  // Black smoke rolls up after the flash.
  for (let i = 0; i < 18; i++) {
    const g = i * 2.4, out = 1 + r() * 4;
    fx.puffAt(at.x + Math.sin(g) * 0.6, at.y + r() * 1.2, at.z + Math.cos(g) * 0.6, Math.sin(g) * out, 2 + r() * 5, Math.cos(g) * out, 0.7 + r() * 0.6, 1.8 + r() * 1.4, i < 6 ? 0.7 : -0.6, 0.6);
  }
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fx.splinters(at, x, z, 8);
  if (wet) { spray.splash(at.x, y, at.z, 12, 130); wake.puck(at.x, at.z, 0, 0, 3.4, 1, 3.4); audio.splash(far * 0.6); }
  audio.boom(far * 0.5); audio.crash(far);
  return Math.max(0, Math.min(1.6, 2 - far / 16));
}
