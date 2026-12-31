import { describe, expect, it } from 'vitest';
import { BO, BTN, HP, ORDER, STATION, deckHeight, rng, stationById } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const seeded = (seed: number, work: () => void): void => { const real = Math.random; Math.random = rng(seed); try { work(); } finally { Math.random = real; } };
/** A person at the wheel, Bo at a gun with a raider abeam, and then two of her men on our foredeck. Seconds until Bo goes for them, or -1 if he does not in twelve. */
function manned(seed: number, order: number): number {
  let after = -1;
  seeded(seed, () => {
    const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), d = room.ship, wheel = stationById(d, STATION.HELM)!;
    r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 5, holdFire: true, foe: { far: 24, bearing: 1.5, heading: 1 } });
    Object.assign(a, { x: wheel.x, y: wheel.y, z: wheel.z });
    r.step({ a: idle({ yaw: Math.atan2(wheel.prop.x - wheel.x, wheel.prop.z - wheel.z), buttons: BTN.USE }) });
    const f = room.battle.foes[0], { men } = f.crew.fencers;
    const step = () => { room.state.hp[a.slot] = HP.full; const s = room.sim, g = s.heading + 1.5; if (f.sailing) Object.assign(f, { x: s.x + Math.sin(g) * 24, z: s.z + Math.cos(g) * 24, heading: s.heading, speed: s.speed }); r.step(); };
    if (order) room.brains.order(a, order, BO);
    for (let i = 0; i < 8 * 60; i++) step();
    expect(a.station).toBe(STATION.HELM); expect(r.player('bo').station).toBeGreaterThanOrEqual(STATION.CANNON);
    for (const i of [1, 2]) { Object.assign(men[i], { over: true, loose: true, leap: 0, armed: 60 }); Object.assign(men[i].p, { x: i - 1.5, z: 4, y: deckHeight(d, 4), grounded: true }); }
    for (let i = 0; i < 12 * 60 && after < 0; i++) { step(); if (room.brains.mindOf(BO).job?.name === 'fight') after = i / 60; }
  });
  return after;
}

describe('Bo at a gun while a person steers', () => {
  it('leaves it for boarders, as he leaves the wheel for them', () => { for (const seed of [1, 2, 3]) { const s = manned(seed, ORDER.NONE); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThan(2); } });
  it('and also when he was told to man the guns', () => { for (const seed of [1, 2, 3]) { const s = manned(seed, ORDER.GUNS); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThan(2); } });
});

describe('a hired mate at a gun while a person steers', () => {
  it.each([['told nothing', ORDER.NONE], ['told to man the guns', ORDER.GUNS]])('%s, leaves it for boarders, and mans one again when they are dead', (_, order) => {
    for (const seed of [1, 2, 3]) seeded(seed, () => {
      const r = new TestRoom({ seed, mates: 1 }), { room } = r, a = r.join('a', { hero: 3, team: [1, 4] }), d = room.ship, wheel = stationById(d, STATION.HELM)!;
      r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 5, holdFire: true, foe: { far: 24, bearing: 1.5, heading: 1 } });
      Object.assign(a, { x: wheel.x, y: wheel.y, z: wheel.z });
      r.step({ a: idle({ yaw: Math.atan2(wheel.prop.x - wheel.x, wheel.prop.z - wheel.z), buttons: BTN.USE }) });
      const f = room.battle.foes[0], { men } = f.crew.fencers, minds = room.brains.minds;
      const step = () => { for (const m of minds) room.state.hp[m.p.slot] = HP.full; room.state.hp[a.slot] = HP.full; const s = room.sim, g = s.heading + 1.5; if (f.sailing) Object.assign(f, { x: s.x + Math.sin(g) * 24, z: s.z + Math.cos(g) * 24, heading: s.heading, speed: s.speed }); r.step(); };
      if (order) room.brains.order(a, order, -1);
      for (let i = 0; i < 8 * 60; i++) step();
      const guns = () => minds.filter((m: any) => m.p.station >= STATION.CANNON && m.p.slot !== BO);
      expect(guns().length).toBeGreaterThan(0); const mates = guns();
      for (const i of [1, 2]) { Object.assign(men[i], { over: true, loose: true, leap: 0, armed: 60 }); Object.assign(men[i].p, { x: i - 1.5, z: 1, y: deckHeight(d, 1), grounded: true }); }
      let left = false;
      for (let i = 0; i < 2 * 60; i++) { step(); left ||= mates.some((m: any) => m.job?.name === 'fight'); }
      expect(left).toBe(true);
      for (const i of [1, 2]) f.crew.strike(i, 999);
      let back = false; for (let i = 0; i < 15 * 60 && !back; i++) { step(); back = guns().length > 0; }
      expect(back).toBe(true);
    });
  });
});

describe('whom Bo follows', () => {
  it('is not a newcomer who has the place of the friend who told him to', () => {
    const r = new TestRoom({ seed: 3, mates: 1 }), { brains } = r.room; r.join('a', { hero: 3 });
    const b = r.join('b', { hero: 1 }); r.step(); brains.order(b, ORDER.FOLLOW, BO); r.run(1); r.leave('b'); r.run(1);
    const c = r.join('c', { hero: 2 }); expect(c.slot).toBe(b.slot); r.run(1);
    const m = brains.mindOf(BO); expect(m.order === ORDER.FOLLOW && brains.person(m.by) === c).toBe(false);
  });
});
