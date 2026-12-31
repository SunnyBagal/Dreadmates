import { describe, expect, it } from 'vitest';
import { FRAME, HULL, MEN, RAIDER, RAIDERS, STATION, hullHalfWidth } from '@dreadmates/shared';
import { HURTS, Hurts } from '../../server/src/hurts.ts';
import { FOE } from '../../server/src/foe.ts';
import { WORK } from '../../server/src/menders.ts';
import { DT, TestRoom } from './room.ts';

/** A raider off our side with everybody holding their fire, and nobody moving. */
function off(far = 34) {
  const room = new TestRoom({ seed: 3 }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  r.battle.fire = () => false; // Bo would go on holing her.
  room.step();
  const f = r.battle.foes[0], men = r.state.foes[0].fencers;
  const hole = (n: number) => { for (let i = 0; i < n; i++) f.hurts.strike(-RAIDER.beam, i * 1.1 - 2, 1); };
  return { room, r, a, f, men, hole, at: () => [...men].findIndex((m: any) => m.work === WORK.HAMMER || m.work === WORK.PUMP) };
}

describe("a raider's side", () => {
  it('wears as ours does: a patch gives back a quarter, and the good planks run out', () => {
    const h = new Hurts();
    let rounds = 0;
    for (; h.hull > 0 && rounds < 100; rounds++) { h.strike(1, 0, 1); let n = 0; while (!h.patch(h.worst()!, DT)) n++; if (!rounds) expect(n * DT).toBeCloseTo(HURTS.patch, 0); if (rounds === HURTS.planks) expect(n * DT).toBeCloseTo(HURTS.patch * HULL.scrap, 0); }
    // However well they mend, shot after shot takes her apart.
    expect(rounds).toBeLessThan(35); expect(h.planks).toBe(0);
  });
  it('lets in more once there is nowhere left to hole, and leaks faster as she wears', () => {
    const h = new Hurts();
    for (let i = 0; i < HURTS.most; i++) expect(h.strike(1, 0, 1)).toBe(0);
    expect(h.strike(1, 0, 1)).toBeGreaterThan(0); expect(h.leaking).toBeGreaterThan(HURTS.most);
    h.renew(); expect([h.hull, h.open, h.leaking]).toEqual([1, 0, 0]);
  });
});

describe('mending her', () => {
  it('is one man at a time, one hole at a time, at the rail where the hole is, and then the pump', () => {
    const w = off(); w.hole(3); w.f.flood = 0.3;
    let hammered = 0, pumped = 0, before = 3;
    for (let n = 0; n < 90 * 60 && !(pumped && w.f.flood < 0.05); n++) {
      w.room.step();
      const busy = [...w.men].filter((m: any) => m.work > 0); expect(busy.length).toBeLessThanOrEqual(1);
      const open = w.f.hurts.open; expect(before - open).toBeLessThanOrEqual(1); before = open;
      if (busy[0]?.work === WORK.HAMMER) { hammered++; expect(busy[0].x).toBeLessThan(-hullHalfWidth(RAIDER, busy[0].z) + 1.6); expect(busy[0].y).toBeGreaterThan(RAIDER.deck - 0.2); }
      if (busy[0]?.work === WORK.PUMP) { pumped++; expect(open).toBe(0); }
    }
    expect(hammered * DT).toBeGreaterThan(HURTS.patch * 2.5); expect(pumped).toBeGreaterThan(0);
    expect(w.f.hurts.open).toBe(0); expect(w.f.flood).toBeLessThan(0.06); expect(w.f.hurts.hull).toBeLessThan(0.95);
    // And back to his place with his musket.
    w.room.run(12); expect(w.at()).toBe(-1); expect(w.men.every((m: any) => !m.loose)).toBe(true);
  });
  it('costs her a musket and slows her guns', () => {
    const w = off(); expect(w.f.crew.hands).toBe(3);
    w.hole(4); w.room.run(5);
    expect(w.f.crew.hands).toBe(2);
    w.r.battle.holdFire = false;
    const who = w.at(); expect(who).toBeGreaterThan(0);
    for (let n = 0; n < 60 * 15; n++) { w.room.step(); if (w.men[who].work) expect(w.r.state.foes[0].men & (MEN.aim << (who - 1))).toBe(0); }
  });
  it('stops when he is shot, until another takes up the hammer', () => {
    const w = off(); w.hole(4); w.room.run(5);
    const who = w.at(), open = w.f.hurts.open; w.f.crew.strike(who, RAIDERS.health * 3);
    w.room.step(); expect(w.at()).toBe(-1);
    w.room.run(2); expect(w.f.hurts.open).toBe(open);
    for (let n = 0; n < 600 && w.at() < 0; n++) w.room.step(); const next = w.at(); expect(next).toBeGreaterThan(0); expect(next).not.toBe(who);
    for (const i of [1, 2, 3]) w.f.crew.strike(i, RAIDERS.health * 3); w.room.run(12);
    expect(w.at()).toBe(-1); expect(w.f.hurts.open).toBeGreaterThan(0); expect(w.f.is).toBe(FOE.SAILING);
  });
  it('is dropped for steel when we come aboard', () => {
    const w = off(); w.hole(4); w.room.run(5); expect(w.at()).toBeGreaterThan(0);
    Object.assign(w.a, { frame: FRAME.FOE, x: 0.3, y: RAIDER.deck, z: 0.2, station: STATION.NONE, grounded: true });
    w.room.run(0.2); expect(w.at()).toBe(-1); expect(w.men.every((m: any) => m.armed)).toBe(true);
  });
  it('is told to the crew who can see her: how worn she is, and who is at what', () => {
    const w = off(); w.hole(2); w.room.step();
    expect(w.r.state.foes[0].hull).toBeCloseTo(w.f.hurts.hull, 5);
  });
});
