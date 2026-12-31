import { describe, expect, it } from 'vitest';
import { FRAME, HP, MEN, RAIDER, rng } from '@dreadmates/shared';
import { FOE } from '../../server/src/foe.ts';
import { gapOf } from './alongside.ts';
import { TestRoom, idle } from './room.ts';

interface Trial { struck?: boolean; told?: 'stop' | number; swim?: boolean; level?: number; other?: boolean; team?: number[]; seconds?: number }
/** Bo at the wheel, and one of us just come over to a raider 22 m off. How far our ship gets from her, how long she can be leapt to, and what our guns do. */
function over(seed: number, o: Trial = {}) {
  const real = Math.random; Math.random = rng(seed * 7);
  try {
    const r = new TestRoom({ seed, mates: 1, level: o.level ?? 1 }), { room } = r, a = r.join('a', { hero: 3, team: o.team }), f = room.battle.foes[0], g = { gap: 99, x: 0, z: 0 };
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 7, storm: 0, foe: { far: 22, bearing: seed % 2 ? 1.5 : -1.5, heading: seed }, ...(o.other ? { foe2: { far: 70, bearing: seed % 2 ? -1.2 : 1.2, heading: seed } } : {}) }); r.run(1);
    Object.assign(a, { frame: f.frame, station: 0, x: 0, y: RAIDER.deck, z: 0 }); r.step();
    if (o.struck) { for (let i = 0; i < 4; i++) f.crew.strike(i, 999); r.step(); expect(f.men & MEN.all).toBe(0); r.run(0.5); expect(f.is).toBe(FOE.TAKEN); }
    if (o.told !== undefined) room.onMessageEvents.emit('order', { sessionId: 'a' }, o.told);
    const s = room.sim, limit = o.seconds ?? 50; let most = 0, near = 0, late = 0, after = 0, shots = 0; r.sent.length = 0;
    for (let i = 0; i < limit * 60 && (f.is === FOE.SAILING || f.is === FOE.TAKEN); i++) {
      room.state.hp[a.slot] = HP.full;
      if (o.swim && i === 30 * 60) Object.assign(a, { frame: FRAME.WATER, x: f.x + 9, y: -0.8, z: f.z + 9 });
      r.step({ a: idle() }); gapOf(room.ship, room.pose, f.pose, g);
      const far = Math.hypot(f.x - s.x, f.z - s.z); most = Math.max(most, far);
      if (i > limit * 30) { late++; if (g.gap < 2.5) near++; if (far > 45) after++; }
    }
    for (const m of r.sent) if (m.type === 'fire' && !m.m.ship) shots++;
    return { most, near: near / Math.max(1, late), away: after, shots, speed: s.speed, frame: a.frame, end: Math.hypot(f.x - s.x, f.z - s.z) };
  } finally { Math.random = real; }
}
// She has way on when one of us crosses, and comes round in up to some 47 m.
const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
describe('While one of us is aboard a raider, Bo', () => {
  it('lies alongside her when she has struck, and never sails off', () => {
    const all = seeds.map((s) => over(s, { struck: true }));
    for (const o of all) { expect(o.most).toBeLessThan(55); expect(o.near, all.map((x) => x.near.toFixed(2)).join()).toBeGreaterThan(0.8); }
  });
  it.each([['Brig', 2], ['Galleon', 3], ['Sloop', 4]])('does so with the %s too, slow to turn as she may be', (_, level) => {
    // The odd ones begin with her on the side he must come right about for.
    for (const s of [2, 5, 7, 13]) { const o = over(s, { struck: true, level }); expect(o.most).toBeLessThan(70); expect(o.near).toBeGreaterThan(0.8); }
  });
  it('comes alongside too while her men still fight', () => {
    const all = seeds.map((s) => over(s));
    for (const o of all) expect(o.most).toBeLessThan(60);
    expect(all.filter((o) => o.near > 0.6).length, all.map((x) => x.near.toFixed(2)).join()).toBeGreaterThanOrEqual(5);
  });
  it('is not drawn off by another raider close by', () => { for (const s of [1, 2, 3]) expect(over(s, { struck: true, other: true }).most).toBeLessThan(55); });
  it('has nobody fire on her', () => { for (const s of [1, 2, 3]) expect(over(s, { team: [1, 4] }).shots).toBe(0); });
  it('waits for those who swim back from her', () => { for (const s of [1, 2, 3]) expect(over(s, { struck: true, swim: true }).away).toBe(0); });
  it('does as the captain says all the same', () => {
    for (const s of [1, 2, 3]) {
      expect(over(s, { struck: true, told: 'stop', seconds: 25 }).speed).toBeLessThan(0.5);
      expect(over(s, { struck: true, told: s + Math.PI, seconds: 25 }).end).toBeGreaterThan(70);
    }
  });
});
