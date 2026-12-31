import { describe, expect, it } from 'vitest';
import { HP, NIGH, rng } from '@dreadmates/shared';
import { gapOf } from './alongside.ts';
import { TestRoom } from './room.ts';

/** A raid with Bo at the wheel and somebody who only presses T: for how long we can leap across, in all and in the last half minute. Once it has been `enough` seconds, nobody watches any further. */
function chase(seed: number, presses: number, slow = false, seconds = 90, enough = Infinity) {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), f = room.battle.foes[0], g = { gap: 99, x: 0, z: 0 };
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: 90, bearing: (seed % 5 - 2) * 0.6, heading: seed } });
    // What is tried is how he steers: she is not to be sunk meanwhile.
    room.battle.fire = () => false;
    r.run(1); for (let i = 0; i < presses; i++) { room.brains.mark(0); r.run(0.6); }
    let near = 0, last = 0;
    for (let i = 0; i < seconds * 60 && f.sailing && near < enough * 60; i++) {
      room.state.hp[a.slot] = HP.full; if (slow) f.speed = 0;
      r.step(); gapOf(room.ship, room.pose, f.pose, g);
      if (g.gap < 2.5) { near++; if (i > (seconds - 30) * 60) last++; }
    }
    return { near: near / 60, last: last / 60, room, said: r.sent.some((s) => s.type === 'say' && /Closing with her|Rail to rail/.test(s.m.text)) };
  } finally { Math.random = real; }
}
const seeds = [1, 2, 3, 4, 5, 6];
describe('T three times on a raider', () => {
  it('has Bo close with her until you can leap across; once keeps the range the guns like', () => {
    const thrice = seeds.map((s) => chase(s, 3, false, 90, 10)), once = seeds.map((s) => chase(s, 1, false, 90, 10));
    expect(thrice.filter((o) => o.near >= 10).length, thrice.map((o) => o.near.toFixed(0)).join()).toBeGreaterThanOrEqual(5);
    expect(once.filter((o) => o.near >= 10).length, once.map((o) => o.near.toFixed(0)).join()).toBeLessThanOrEqual(1);
    expect(thrice.every((o) => o.said)).toBe(true); expect(once.some((o) => o.said)).toBe(false);
  });
  it('lies beside her and stays there when she is stopped', () => {
    const all = seeds.map((s) => chase(s, 3, true));
    expect(all.filter((o) => o.last > 24).length, all.map((o) => o.last.toFixed(0)).join()).toBeGreaterThanOrEqual(5);
  });
  it('is called off by a newer order', () => {
    const { room } = chase(2, 3, false, 5);
    expect(room.bo.close).toBe(true); room.brains.sailed('sail'); expect(room.bo.close).toBe(false);
  });
  it('takes the same hand: two friends who mark her once each only mark her', () => {
    const r = new TestRoom({ seed: 1, mates: 1 }), { brains, bo } = r.room, a = r.join('a', { hero: 3 }), b = r.join('b', { hero: 1 });
    r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: 90, bearing: 1, heading: 0 } }); r.run(1);
    brains.mark(0, a.slot); brains.mark(0, b.slot); expect(bo.hunt).toBe(true); expect(bo.close).toBe(false);
    brains.mark(0, b.slot); expect(bo.nigh).toBe(NIGH.BESIDE); expect(bo.close).toBe(false);
    brains.mark(0, a.slot); expect(bo.close).toBe(true); r.step(); expect(r.room.state.nigh).toBe(NIGH.RAIL);
    // And the fourth is the first again.
    brains.mark(0, b.slot); expect(bo.nigh).toBe(NIGH.GUNS); expect(bo.hunt).toBe(true);
  });
});
