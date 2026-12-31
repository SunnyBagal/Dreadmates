import { describe, expect, test } from 'vitest';
import { BTN, EYE, HERO, WORK, flareAt, flareAway, lob, lobbed, type Vec3 } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const V = (): Vec3 => ({ x: 0, y: 0, z: 0 });
type Away = (dir: Vec3, out: Vec3) => Vec3; type At = (from: Vec3, v: Vec3, age: number, out: Vec3) => Vec3;

/** Somebody throws at the gunner amidships of a raider going by at eight metres a second. They see her as she lay `late` steps ago, lead her as they should, and say that they saw her `says` steps ago. Gives the room when it has landed. */
function thrown(hero: number, away: Away, at: At, late: number, says: number, wait: number) {
  const r = new TestRoom(), p = r.join('a', { hero }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far: 20, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 8, sail: 1 });
  r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.2);
  const m = V(); foe.crew.stands(1, m); m.y += 1.1; const speed = foe.speed;
  r.run(late / 60);
  // The throw that passes nearest to where he will seem to be.
  const eye = r.room.ables.kit.where(p, V()), from = V(), v = V(), o = V(); eye.y += EYE; Object.assign(from, eye);
  let best = 1e9, aimYaw = 0, aimPitch = 0;
  for (let yaw = -0.6; yaw <= 0.6; yaw += 0.01) for (let up = -0.3; up <= 0.5; up += 0.01) {
    const y = Math.PI / 2 * Math.sign(m.x) + yaw; away({ x: Math.sin(y) * Math.cos(up), y: Math.sin(up), z: Math.cos(y) * Math.cos(up) }, v);
    for (let t = 0.3; t < 1.4; t += 0.02) { at(from, v, t, o); const gap = Math.hypot(o.x - m.x, o.y - m.y, o.z - m.z - speed * t); if (gap < best) { best = gap; aimYaw = y; aimPitch = up; } }
  }
  expect(best).toBeLessThan(0.3);
  r.step({ a: idle({ buttons: BTN.ABILITY, yaw: aimYaw, aimYaw, aimPitch, seen: (Math.round(st.t * 60) - says) & 0xffff }) });
  r.run(wait);
  return { r, st, foe };
}

describe('a throw on a slow line', () => {
  test('Ember\'s keg sticks to the man she saw', () => {
    const on = (late: number, says: number) => { const { r } = thrown(HERO.EMBER, lob, lobbed, late, says, 1.3), k = r.room.ables.parts[HERO.EMBER].kegs[0]; return k?.on?.id; };
    expect(on(0, 0)).toBe(1); expect(on(18, 18)).toBe(1);
    // Thrown the same way at where she was, by somebody whose line is quick, it goes by him.
    expect(on(18, 0)).not.toBe(1);
  });
  test('Smoke\'s flare goes off by the man he saw', () => {
    const by = (late: number, says: number) => {
      const { r, st } = thrown(HERO.SMOKE, flareAway, flareAt, late, says, 1.3), w = st.works.find((o: any) => o.kind === WORK.FLARE) as any;
      return { frame: w?.frame, z: w?.z, k: r.sent.filter((m) => m.type === 'able' && m.m.k === 'burst').length };
    };
    const quick = by(0, 0), slow = by(18, 18);
    expect(quick.k).toBe(1); expect(slow.frame).toBe(quick.frame); expect(Math.abs(slow.z - quick.z)).toBeLessThan(0.6);
  });
});
