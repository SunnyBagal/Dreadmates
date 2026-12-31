import { describe, expect, it } from 'vitest';
import { HELM, HP, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const seeded = (seed: number, work: () => void): void => { const real = Math.random; Math.random = rng(seed); try { work(); } finally { Math.random = real; } };
const foe = (seed: number) => ({ far: 140, bearing: (seed % 5 - 2) * 0.6, heading: seed });
/** Bo, and somebody who only stands there. */
function sea(seed: number) {
  const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 });
  r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 0, speed: 0, holdFire: true, storm: 0 });
  room.battle.fire = () => false;
  /** The share of these seconds he spends waiting, and the fastest she goes. */
  const watch = (seconds: number) => {
    let idle = 0, fast = 0;
    for (let i = 0; i < seconds * 60; i++) { room.state.hp[a.slot] = HP.full; r.step(); if (room.state.mate === HELM.WAITING) idle++; fast = Math.max(fast, room.sim.speed); }
    return { idle: idle / seconds / 60, fast };
  };
  return { r, room, a, watch };
}
describe('Bo, lying still, when a raider comes', () => {
  it('fights her where the chart brought him, without being told', () => {
    for (let seed = 1; seed <= 4; seed++) seeded(seed, () => {
      const v = sea(seed); v.room.plot('a', { x: -60, z: 90 });
      for (let i = 0; i < 90 * 60 && !(v.room.bo.told === 'stop' && v.room.sim.speed < 0.3); i++) v.r.step();
      expect(v.room.bo.told).toBe('stop'); expect(v.watch(3).idle).toBeGreaterThan(0.5);
      v.r.cheat('a', { foe: foe(seed) }); v.watch(2);
      const o = v.watch(20); expect(o.idle).toBeLessThan(0.05); expect(o.fast).toBeGreaterThan(2);
    });
  });
  it('fights one that turns up after he was told to stop, and lies still again when she is gone', () => seeded(2, () => {
    const v = sea(2); v.room.bo.stop(); v.r.run(3);
    v.r.cheat('a', { foe: foe(2) }); v.watch(2); expect(v.watch(20).idle).toBeLessThan(0.05);
    v.room.battle.gone(v.room.battle.foes[0], 999); v.watch(25); const o = v.watch(5); expect(o.idle).toBeGreaterThan(0.9); expect(o.fast).toBeLessThan(0.5);
  }));
  it('does lie still when he is told to with her there', () => seeded(3, () => {
    const v = sea(3); v.r.cheat('a', { foe: foe(3) }); v.watch(6);
    v.room.onMessageEvents.emit('order', { sessionId: 'a' }, 'stop'); v.watch(20); expect(v.watch(5).fast).toBeLessThan(0.5);
  }));
});
