import { describe, expect, it } from 'vitest';
import { HP, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** Bo and somebody who only stands there. She has been near, is beaten, and lies 185 m off, drawing away. How near do we come in a minute? */
function off(seed: number, o: { flood?: number; told?: 'stop' | number; mark?: boolean; met?: boolean } = {}): { least: number; end: number; press: number; hunt: boolean } {
  const real = Math.random; Math.random = rng(seed);
  try {
    const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), f = room.battle.foes[0], met = o.met ?? true;
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, holdFire: true, storm: 0, foe: { far: met ? 70 : 185, bearing: 1, heading: seed } });
    room.battle.fire = () => false;
    r.run(2); if (o.told !== undefined) room.onMessageEvents.emit('order', { sessionId: 'a' }, o.told);
    if (o.mark) room.brains.mark(0);
    const s = room.sim, to = Math.atan2(f.x - s.x, f.z - s.z);
    // She is put where Test saw them: out of gun range, half full, and slow.
    Object.assign(f, { x: s.x + Math.sin(to) * 185, z: s.z + Math.cos(to) * 185 });
    let least = Infinity, press = 0, far = 0;
    for (let i = 0; i < 60 * 60; i++) {
      room.state.hp[a.slot] = HP.full; f.flood = o.flood ?? 0.6; f.heading = to; f.speed = Math.min(f.speed, 2.5);
      r.step(); far = Math.hypot(f.x - s.x, f.z - s.z); least = Math.min(least, far); if (room.bo.press) press++;
    }
    return { least, end: far, press: press / 60, hunt: room.bo.hunt };
  } finally { Math.random = real; }
}
const seeds = [1, 2, 3, 4];
describe('A beaten raider that draws off', () => {
  it('is followed to within gun range by Bo, unasked', () => { for (const s of seeds) expect(off(s).least).toBeLessThan(90); });
  it('is let go when the captain said stop, or set a course', () => {
    for (const s of seeds) { const o = off(s, { told: 'stop' }); expect(o.press).toBe(0); expect(o.least).toBeGreaterThan(150); expect(off(s, { told: Math.PI }).press).toBe(0); }
  });
  it('is hunted as T says when T marked her, though he was told to stop before', () => {
    for (const s of seeds) { const o = off(s, { told: 'stop', mark: true }); expect(o.hunt).toBe(true); expect(o.press).toBe(0); expect(o.least).toBeLessThan(90); }
  });
  it('is not one that never fought us, nor one that is still sound', () => {
    for (const s of seeds) { expect(off(s, { met: false }).press).toBe(0); expect(off(s, { flood: 0 }).press).toBe(0); }
  });
});
