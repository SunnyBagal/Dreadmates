import { describe, expect, it } from 'vitest';
import { BO, FRAME, HP, ITEM, LAIR, ORDER, STATION, deckHeight, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const seeded = (seed: number, work: () => void): void => { const real = Math.random; Math.random = rng(seed); try { work(); } finally { Math.random = real; } };
/** Bo at the wheel, somebody standing about, and two raiders put on our foredeck. */
function boarded(seed: number) {
  const r = new TestRoom({ seed, mates: 1 }), room = r.room, a = r.join('a', { hero: 3 }), bo = r.player('bo'), d = room.ship;
  r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 5, holdFire: true, foe: { far: 14, bearing: 1.5, heading: 1 } });
  r.run(3); expect(bo.station).toBe(STATION.HELM);
  const f = room.battle.foes[0], { men } = f.crew.fencers;
  for (const i of [1, 2]) { Object.assign(men[i], { over: true, loose: true, leap: 0, armed: 60 }); Object.assign(men[i].p, { x: i - 1.5, z: 4, y: deckHeight(d, 4), grounded: true }); }
  const step = () => {
    room.state.hp[a.slot] = HP.full;
    const s = room.sim, g = s.heading + 1.5;
    if (f.sailing) Object.assign(f, { x: s.x + Math.sin(g) * 14, z: s.z + Math.cos(g) * 14, heading: s.heading, speed: s.speed });
    r.step();
  };
  const aboard = (): boolean => men.some((m: any, k: number) => m.over && (f.men >> k & 1) === 1);
  return { r, room, a, bo, f, men, step, aboard };
}

describe('Bo guards the ship', () => {
  it('leaves the wheel for boarders, with a pistol ball as they come and then his sword, and takes the wheel again', () => {
    let shot = 0, steel = 0, felled = 0, back = 0;
    for (let seed = 1; seed <= 6; seed++) seeded(seed, () => {
      const v = boarded(seed);
      let balls = v.bo.pistol, left = false, ball = false, blade = false;
      expect(balls).toBeGreaterThan(0);
      for (let i = 0; i < 3 * 60 && !left; i++) { v.step(); left = v.bo.station !== STATION.HELM; }
      expect(left).toBe(true);
      const blows = v.bo.blows;
      for (let i = 0; i < 25 * 60 && v.aboard(); i++) { v.step(); if (v.bo.pistol < balls) ball = true; balls = v.bo.pistol; if (v.bo.item === ITEM.SWORD && v.bo.blows !== blows) blade = true; }
      if (ball) shot++;
      if (blade) steel++;
      if ([1, 2].some((k) => !(v.f.men >> k & 1))) felled++;
      for (const k of [1, 2]) v.f.crew.strike(k, 999);
      for (let i = 0; i < 12 * 60 && v.bo.station !== STATION.HELM; i++) { v.room.state.hp[BO] = Math.max(60, v.room.state.hp[BO]); v.step(); }
      if (v.bo.station === STATION.HELM) back++;
    });
    expect({ shot, steel, felled, back }).toEqual({ shot: expect.toSatisfy((n: number) => n >= 5), steel: expect.toSatisfy((n: number) => n >= 4), felled: expect.toSatisfy((n: number) => n >= 4), back: expect.toSatisfy((n: number) => n >= 5) });
  });
  it('fights ashore where he was brought, and is not there unless he was', () => {
    for (const told of [false, true]) seeded(3, () => {
      const r = new TestRoom({ seed: 3, mates: 1 }), { state, guards, brains } = r.room, a = r.join('a', { hero: 3 }), bo = r.player('bo');
      r.cheat('a', { at: [LAIR.quay.x, LAIR.quay.z, 0], anchor: 1, sail: 0, speed: 0, land: [LAIR.x - 14, LAIR.z] }); r.step(); guards.rouse();
      if (told) brains.order(a, ORDER.FOLLOW, bo.slot);
      let armed = 0, ashore = 0, trips = 0, was = bo.frame, shy = 0;
      for (let i = 0; i < 40 * 60; i++) { state.hp[a.slot] = HP.full; r.step({ a: idle() }); if (bo.frame === FRAME.LAND && was === FRAME.SHIP) { trips++; if (state.hp[BO] < 50) shy++; } was = bo.frame; if (bo.frame !== FRAME.LAND) continue; ashore++; if (bo.item === ITEM.SWORD || bo.item === ITEM.PISTOL || bo.item === ITEM.RIFLE) armed++; }
      // Beaten, he goes back aboard, and not straight over to them again.
      if (told) { expect(armed / 60).toBeGreaterThan(3); expect(trips).toBeGreaterThan(0); expect(shy).toBe(0); } else expect(ashore).toBe(0);
    });
  });
});
