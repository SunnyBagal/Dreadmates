import { expect, it } from 'vitest';
import { GUARD_POSTS, LAIR, groundHeight, hidden, rng, type Vec3 } from '@dreadmates/shared';
import { CLEAR, lookOn, outOf, type Hulk } from '../../client/src/fallen.ts';

const crab = (x: number, z: number): Hulk => ({ x, y: groundHeight(x, z), z, r: 1.5, tall: 1.9 }), great = (x: number, z: number): Hulk => ({ x, y: groundHeight(x, z), z, r: 1.2, tall: 3.7 });
const r = rng(4), about = (b: Vec3, far: number): [number, number] => { const a = r() * 6.283, d = far * Math.sqrt(r()); return [b.x + Math.sin(a) * d, b.z + Math.cos(a) * d]; };
const inside = (e: Vec3, h: Hulk): boolean => Math.hypot(e.x - h.x, e.z - h.z) < h.r + 0.5 && e.y < h.y + h.tall + 0.5;

it('looks at the fallen from outside of whatever stands on them, wherever on the island they lie', () => {
  let clear = 0, all = 0;
  for (let n = 0; n < 400; n++) {
    const [x, z] = about({ x: GUARD_POSTS[0].x, y: 0, z: GUARD_POSTS[0].z }, 24), body = { x, y: groundHeight(x, z), z }, eye = { x: 0, y: 0, z: 0 };
    if (body.y < 0.2 || LAIR.posts.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.3)) continue;
    // Both crabs right over them and their master not far off.
    const hulks = [crab(...about(body, 1.6)), crab(...about(body, 2.5)), great(...about(body, 4))];
    lookOn(body, hulks, r() * 6.283, eye); all++;
    for (const h of hulks) expect(inside(eye, h), `${n}`).toBe(false);
    expect(eye.y).toBeGreaterThan(groundHeight(eye.x, eye.z) + 0.3); expect(LAIR.posts.some((o) => Math.hypot(o.x - eye.x, o.z - eye.z) < o.r + 0.2)).toBe(false);
    if (!hidden(eye.x, eye.z, x, z)) clear++;
  }
  expect(all).toBeGreaterThan(200); expect(clear / all).toBeGreaterThan(0.95);
});
it('keeps to the side it is on while they shuffle about', () => {
  const g = GUARD_POSTS[0], body = { x: g.x, y: groundHeight(g.x, g.z), z: g.z }, eye = { x: 0, y: 0, z: 0 }; let way = lookOn(body, [crab(g.x + 1, g.z)], 1, eye), hops = 0;
  for (let n = 0; n < 240; n++) { const next = lookOn(body, [crab(g.x + 1 + Math.sin(n / 20) * 0.4, g.z + Math.cos(n / 27) * 0.4)], way, eye); if (Math.abs(next - way) > 0.1) hops++; way = next; }
  expect(hops).toBeLessThan(3);
});
it('puts an eye that something has walked into back outside it', () => {
  const h = crab(0, 0), e = { x: 0.3, y: h.y + 1, z: 0.2 }; outOf(e, [h]); expect(Math.hypot(e.x, e.z)).toBeCloseTo(2.05, 5); expect(CLEAR).toBeGreaterThan(0.5);
});
it('looks from the open side when one of them stands half over the fallen', () => {
  const g = GUARD_POSTS[0], body = { x: g.x, y: groundHeight(g.x, g.z), z: g.z }, eye = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, sin = Math.sin(a), cos = Math.cos(a); lookOn(body, [crab(g.x + sin * 1.3, g.z + cos * 1.3)], a, eye, true); expect((eye.x - g.x) * sin + (eye.z - g.z) * cos, `${k}`).toBeLessThan(1); }
});
