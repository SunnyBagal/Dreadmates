import { expect, it } from 'vitest';
import type * as THREE from 'three';
import { ACT, BLOWS, GUARD, GUARD_POSTS, SWEEP, blowOf, groundHeight, ringAt } from '@dreadmates/shared';
import { Havoc } from '../../client/src/scene/havoc.ts';
import { felledBy } from '../../client/src/master.ts';
import type { Env } from '../../client/src/scene/env.ts';

const env = { u: { uTime: { value: 0 } } } as unknown as Env, g = GUARD_POSTS[0], view = { act: 0, age: 0, speed: 0, hp: 1, time: 1, part: 2, hold: 0.1, out: 9 };
const shown = (h: Havoc): THREE.Mesh[] => h.group.children.filter((o) => o.visible) as THREE.Mesh[];
/** The corners of the middle row, from a point. */
const rim = (m: THREE.Mesh, x: number, z: number): number[] => { const p = m.geometry.getAttribute('position'); return Array.from({ length: p.count / 3 }, (_, i) => Math.hypot(p.getX(i * 3 + 1) - x, p.getZ(i * 3 + 1) - z)); };

it('draws the ring of fire just where it burns, over whatever ground there is', () => {
  const h = new Havoc(env), b = blowOf(ACT.RING, 2)!;
  for (const t of [0.1, 0.6, 1.2]) {
    h.draw({ ...view, act: ACT.RING, age: b.wind + 0.1 + t }, g.x, g.z, g.yaw, 1 / 60);
    const [m] = shown(h); expect(shown(h)).toHaveLength(1);
    for (const r of rim(m, g.x, g.z)) expect(r).toBeCloseTo(ringAt(t), 3);
    const p = m.geometry.getAttribute('position'); for (let i = 1; i < p.count; i += 3) expect(p.getY(i)).toBeGreaterThan(groundHeight(p.getX(i), p.getZ(i)));
  }
});
it('marks the whole of the place a leap will strike, all the time he is in the air', () => {
  const h = new Havoc(env), b = blowOf(ACT.LEAP, 2)!, x = g.x + Math.sin(g.yaw) * 9, z = g.z + Math.cos(g.yaw) * 9;
  h.draw({ ...view, act: ACT.LEAP, age: b.wind + 0.1 }, g.x, g.z, g.yaw, 1 / 60);
  for (const r of rim(shown(h)[0], x, z)) expect(Math.abs(r - SWEEP.land)).toBeLessThan(0.15);
});
it('is out of sight, and costs nothing, the rest of the time', () => {
  const h = new Havoc(env); h.draw({ ...view, act: ACT.HUNTING, age: 1 }, g.x, g.z, g.yaw, 1 / 60); expect(shown(h)).toHaveLength(0);
});
it('has a name and a way out to tell for every blow that can fell you', () => {
  for (const act in BLOWS) if (BLOWS[act].hurt) expect(felledBy(+act, GUARD.BELLWARDEN).split('\n'), act).toHaveLength(2);
});
