import * as THREE from 'three';
import { FOES, FOE_MEN, GUARD, GUARD_POSTS, PLIGHT, RAIDER, foeFrame } from '@dreadmates/shared';
import type { View } from './part.ts';
import { inWorld } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, at = new THREE.Vector3();

/** An enemy in the world: feet at `at`, so far round and so tall. False once there are no more of them. */
export interface Body { x: number; y: number; z: number; round: number; tall: number }
const body: Body = { x: 0, y: 0, z: 0, round: 0, tall: 0 };

/** Every enemy we can see on their feet, men and guardians, with what is laid on them and a number of their own. The same `Body` is used again for the next. */
export function bodies(v: View, fn: (b: Body, plight: number, id: number) => void): void {
  for (const f of v.fight.foes) {
    if (!f.seen) continue;
    const men = v.net.voyage.foes[f.id]?.fencers;
    if (men) for (let i = 0; i < f.crew.length; i++) {
      if (!(f.men.bits >> i & 1)) continue;
      f.crew[i].group.getWorldPosition(at);
      body.x = at.x; body.y = at.y; body.z = at.z; body.round = 0.38; body.tall = 1.7;
      fn(body, men[i]?.plight ?? 0, f.id * FOE_MEN + i);
    }
  }
  const g = v.guards, told = v.net.voyage.guards as ArrayLike<{ plight?: number }> | undefined;
  if (g && told) g.meshes.forEach((m, i) => {
    if (!m.group.visible || g.dead(i) || !told[i]) return;
    const o = m.group.position, great = GUARD_POSTS[i].kind === GUARD.BELLWARDEN;
    body.x = o.x; body.y = o.y; body.z = o.z; body.round = great ? 0.9 : 0.75; body.tall = great ? 3.7 : 1.9;
    fn(body, told[i].plight ?? 0, FOES * FOE_MEN + i);
  });
}

/** What the server has laid on our enemies, for all to see: fire on whoever burns, soot about the head of whoever is blind. */
export function woes(v: View): void {
  bodies(v, (b, plight) => {
    if (!plight) return;
    const far = Math.hypot(b.x - v.eye.x, b.z - v.eye.z);
    if (far > 130) return;
    if (plight & PLIGHT.BURNING) for (let n = Math.floor(v.dt * 26 * (0.6 + b.round) + r()); n > 0; n--) {
      // On the outside of them, and more of it on the side we see: in the middle of a body no flame shows.
      const to = Math.atan2(v.eye.x - b.x, v.eye.z - b.z) + off(4.4), k = b.round + 0.06, up = r();
      v.fight.fx.flameAt(b.x + Math.sin(to) * k, b.y + (0.25 + up * 0.7) * b.tall, b.z + Math.cos(to) * k, Math.sin(to) * 0.5 + off(0.5), 1.4 + r() * 1.1, Math.cos(to) * 0.5 + off(0.5), (0.1 + r() * 0.08) * (0.7 + b.round), 0.32 + r() * 0.16, 0.85);
    }
    // Stars about the head of whoever has been struck silly.
    if (plight & PLIGHT.DAZED && far < 60 && r() < v.dt * 26) { const a = v.clock * 5 + Math.floor(r() * 3) * 2.09; v.fight.fx.sparkAt(b.x + Math.cos(a) * 0.36, b.y + b.tall + 0.12, b.z + Math.sin(a) * 0.36, -Math.sin(a) * 1.6, 0.25, Math.cos(a) * 1.6, 0.05, 0.3); }
    if (plight & PLIGHT.BLIND && r() < v.dt * 11) { const a = r() * 6.283; v.fight.fx.puffAt(b.x + Math.sin(a) * b.round * 0.7, b.y + b.tall * 0.92, b.z + Math.cos(a) * b.round * 0.7, off(0.7), 0.3 + r() * 0.3, off(0.7), 0.11, 0.6 + r() * 0.3, -0.35, 0.5); }
  });
  for (const f of v.fight.foes) {
    if (!f.seen || !((v.net.voyage.foes[f.id]?.ship as { plight?: number } | undefined)?.plight! & PLIGHT.BURNING)) continue;
    // A ship burns along the rail on the side towards us.
    for (let n = Math.floor(v.dt * 34 + r()); n > 0; n--) {
      const side = (v.eye.x - f.pose.x) * Math.cos(f.pose.heading) - (v.eye.z - f.pose.z) * Math.sin(f.pose.heading) < 0 ? -1 : 1;
      inWorld(v, foeFrame(f.id), side * (RAIDER.beam + 0.12), 0.5 + r() * 2, (r() - 0.5) * 9, at);
      v.fight.fx.flameAt(at.x, at.y, at.z, off(0.8), 1.6 + r() * 1.2, off(0.8), 0.2 + r() * 0.16, 0.45 + r() * 0.2, 0.85);
    }
  }
}
