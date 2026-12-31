import { describe, expect, it } from 'vitest';
import { BO, HP, ORDER, STATION, rng } from '@dreadmates/shared';
import { gapOf } from './alongside.ts';
import { TestRoom } from './room.ts';

/** A raid with Bo at the wheel, and presses of T with something else told between or after them. */
function chase(seed: number, tell: (brains: any, a: any, b: any, r: TestRoom) => void) {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), b = r.join('b', { hero: 1 }), bo = r.player('bo'), f = room.battle.foes[0], g = { gap: 99, x: 0, z: 0 };
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: 90, bearing: (seed % 5 - 2) * 0.6, heading: seed } });
    room.battle.fire = () => false;
    r.run(1); tell(room.brains, a, b, r);
    let near = 0, wheel = 0;
    // Ten seconds of it are what is asked for.
    for (let i = 0; i < 90 * 60 && f.sailing && near < 600; i++) { room.state.hp[a.slot] = room.state.hp[b.slot] = HP.full; r.step(); gapOf(room.ship, room.pose, f.pose, g); if (g.gap < 2.5) near++; if (bo.station === STATION.HELM) wheel++; }
    return { near: near / 60, wheel: wheel / 60, close: room.bo.close };
  } finally { Math.random = real; }
}
const seeds = [1, 2, 3, 4];
describe('T three times', () => {
  it('has Bo close with her also when he was told to man the guns between the two', () => {
    const all = seeds.map((s) => chase(s, (q, a, _b, r) => { q.mark(0); r.run(1); q.order(a, ORDER.GUNS, -1); r.run(3); q.mark(0); q.mark(0); }));
    expect(all.filter((o) => o.near >= 10).length, JSON.stringify(all)).toBeGreaterThanOrEqual(3);
  });
  it('has Bo close with her also when he was told to stay where he was', () => {
    const all = seeds.map((s) => chase(s, (q, a, _b, r) => { q.mark(0); r.run(1); q.order(a, ORDER.HOLD, BO); r.run(3); q.mark(0); q.mark(0); }));
    expect(all.filter((o) => o.near >= 10).length, JSON.stringify(all)).toBeGreaterThanOrEqual(3);
  });
});
