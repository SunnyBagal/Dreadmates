import { expect, it } from 'vitest';
import { FOE_MEN, RAIDER, RAIDER_POSTS } from '@dreadmates/shared';
import { M } from '../../client/src/timeline.ts';
import { RaiderCrew } from '../../client/src/scene/raiders.ts';

it('a new crew stands at its posts at once, though one of the last crew was on our deck', () => {
  const men = new RaiderCrew(0), T = new Float64Array(M.at + FOE_MEN * M.size * 4), posts = RAIDER_POSTS(RAIDER);
  const crew = posts.map((p) => ({ group: { position: { ...p, set() {} }, rotation: { set() {} } }, animate() {}, recoil() {} })) as any[];
  const draw = () => men.update(crew, {} as any, 0, 0, 0, T, 1 / 60), m = M.at + 2 * M.size;
  Object.assign(T, { [m + M.loose]: 1, [m + M.over]: 1, [m + M.x]: -3, [m + M.y]: 1.2, [m + M.z]: -6 });
  draw(); expect(men.over[2]).toBe(true); expect(men.place(2)).toMatchObject({ x: -3, z: -6 });
  T.fill(0, m, m + M.size);
  draw(); expect(men.over[2]).toBe(false); expect(Math.abs(men.place(2).x)).toBeCloseTo(posts[2].x); expect(men.place(2).y).toBe(posts[2].y);
  // Gunners step about at their posts, so he may have begun one step already. Coming over from our deck would be metres.
  expect(Math.abs(men.place(2).z - posts[2].z)).toBeLessThan(0.05);
});
