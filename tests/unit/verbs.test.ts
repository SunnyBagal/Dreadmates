import { describe, expect, test } from 'vitest';
import { PLIGHT, VERB, shipToWorld } from '@dreadmates/shared';
import { KIND, type Targets } from '../../server/src/targets.ts';
import { TestRoom } from './room.ts';

/** Out at sea with a raider lying off our left side, holding her fire. */
function sea(far = 40) {
  const r = new TestRoom(), p = r.join('a', { hero: 1 });
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(r.room.battle.foes[0], { speed: 0, sail: 0 });
  r.step();
  return { r, p, st: r.room.state, list: (kind: number): Targets => r.room.targets.find((t: Targets) => (t.kind ?? 0) & kind) };
}

describe('what can be done to an enemy', () => {
  test('a man is held, dragged, thrown back and burnt', () => {
    const { r, list, st } = sea(), men = list(KIND.MEN), pose = r.room.battle.foes[0].pose, man = r.room.battle.foes[0].crew!.fencers.men[1].p;
    r.run(0.1);
    const from = shipToWorld(pose, man.x > 0 ? -2 : 2, man.y, man.z, { x: 0, y: 0, z: 0 }), was = man.x;
    expect(men.feel!(1, VERB.HOLD, 1, 2, 0, from)).toBe(1); r.step();
    expect([st.foes[0].fencers[1].plight, st.foes[0].fencers[1].loose]).toEqual([PLIGHT.HELD, true]);
    r.run(1); expect(Math.abs(man.x - was)).toBeLessThan(0.1);
    men.feel!(1, VERB.PULL, 7, 0.5, 0, from); r.run(0.6);
    expect(Math.abs(man.x - was)).toBeGreaterThan(1);
    const there = man.x;
    men.feel!(1, VERB.PUSH, 7, 0.3, 0, from); r.run(0.4);
    expect(Math.sign(man.x - there)).toBe(Math.sign(was));
    men.feel!(1, VERB.BURN, 60, 5, 0, from); r.run(4);
    expect(st.men & 2).toBe(0);
  });
  test('a whole ship is stopped, blinded and dragged', () => {
    const { r, list, st } = sea(60), ships = list(KIND.SHIPS), f = r.room.battle.foes[0];
    const gap = () => Math.hypot(f.x - r.room.sim.x, f.z - r.room.sim.z);
    Object.assign(f, { speed: 9, sail: 1 });
    ships.feel!(0, VERB.HOLD, 1, 6, 0, r.room.sim); r.run(3);
    expect(f.speed).toBeLessThan(0.3); expect(st.foes[0].ship.plight).toBe(PLIGHT.HELD);
    const was = gap(); ships.feel!(0, VERB.PULL, 6, 2, 0, r.room.sim); r.run(2);
    expect(was - gap()).toBeGreaterThan(9);
    r.run(4); expect(st.foes[0].ship.plight).toBe(0);
  });
  test('the great guardian feels a quarter of it, and a shark swims off', () => {
    const { r, p, list } = sea(), guards = list(KIND.GUARDS), at = { x: 0, y: 0, z: 0 }, felt: Record<number, number> = {};
    r.room.state.guards.forEach((g: any, i: number) => { felt[g.kind] = guards.feel!(i, VERB.HOLD, 1, 2, 0, at); });
    expect(felt[0]).toBeGreaterThan(felt[1]); expect(felt[1]).toBeLessThanOrEqual(0.25);
    r.room.sharks.come(p, 12);
    expect(list(KIND.SHARKS).feel!(0, VERB.PUSH, 5, 1, 0, at)).toBe(1);
  });
});
