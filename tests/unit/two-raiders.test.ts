import { afterEach, describe, expect, it } from 'vitest';
import { FOES, FOE_MEN, FRAME, MEN, RAIDER, RAIDERS, foeFrame, foeMan, foeOf, manSlot, onDeck, onFoe, rng, shipsApart, Sea, DT } from '@dreadmates/shared';
import { Battle } from '../../server/src/battle.ts';
import { FOE, freshShip } from '../../server/src/foe.ts';
import { PlayerSchema, ShipSchema, VoyageState } from '../../server/src/schema.ts';
import { TestRoom, idle } from './room.ts';
import { Wire } from './wire.ts';

const open: Wire[] = [];
afterEach(() => { for (const w of open.splice(0)) { w.room.clock.stop(); w.room.setFixedTimestep(() => {}, 1); } });
/** One raider off each side, holding their fire, and one of ours. */
function between() {
  const room = new TestRoom({ seed: 3 }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: Math.PI / 2, heading: 0 }, foe2: { far: 34, bearing: -Math.PI / 2, heading: 0 } });
  room.step();
  return { room, r, a, one: r.battle.foes[0], two: r.battle.foes[1] };
}
/** How often the raid after the first of a voyage is two ships, with so many people aboard. */
const raidsOf = (voyage: number, people = 1, first = false) => {
  const pairs: boolean[] = [];
  for (let seed = 1; seed <= 60; seed++) {
    const st = new VoyageState(), room = new TestRoom(), ours = { ...freshShip(), anchor: 0 };
    st.ship = new ShipSchema(); st.t = 0; st.storm = 0; st.voyage = voyage;
    const b = new Battle(st, room.room.ship, () => {}, () => {}, rng(seed));
    const come = () => { b.next = 0; b.step(ours, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, new Sea().set(0, 0), DT); };
    for (let i = 0; i < people; i++) { const p = new PlayerSchema(); p.slot = i; p.bot = false; st.players.set(String(i), p); }
    come(); if (!first) { expect(b.foes[1].is).toBe(FOE.NONE); b.gone(b.foes[0], 9); come(); }
    expect(b.foes[0].is).toBe(FOE.SAILING);
    pairs.push(b.foes[1].is === FOE.SAILING);
  }
  return pairs.filter(Boolean).length / pairs.length;
};

describe('two raiders at once', () => {
  it('each has a deck and men with numbers of their own', () => {
    expect(new Set(Array.from({ length: FOES }, (_, i) => foeFrame(i))).size).toBe(FOES);
    for (let id = 0; id < FOES; id++) {
      expect(foeOf(foeFrame(id))).toBe(id); expect(onFoe(foeFrame(id))).toBe(true); expect(onDeck(foeFrame(id))).toBe(true);
      for (let man = 0; man < FOE_MEN; man++) { expect(manSlot(id, man)).toBeLessThan(0); expect(foeMan(manSlot(id, man))).toEqual({ id, man }); }
    }
    for (const f of [FRAME.SHIP, FRAME.WATER, FRAME.LAND]) { expect(foeOf(f)).toBe(-1); expect(onFoe(f)).toBe(false); }
  });
  it('never come as the first raid of a voyage, nor for one person who has yet to sell a chest', () => {
    for (const people of [1, 2, 4]) expect(raidsOf(5, people, true)).toBe(0);
    expect(raidsOf(0)).toBe(0);
  });
  it('are common after that, more so with more people aboard, and still not every time', () => {
    const [one, two, four] = [1, 2, 4].map((n) => raidsOf(1, n));
    expect(one).toBeGreaterThan(0.3); expect(two).toBeGreaterThan(one); expect(four).toBeGreaterThan(two); expect(four).toBeLessThan(0.95);
    expect(raidsOf(0, 2)).toBeGreaterThan(0.4);
  });
  it('never lie inside one another', () => {
    const w = between();
    Object.assign(w.two, { x: w.one.x + 0.5, z: w.one.z + 1, heading: 0.3 });
    w.room.run(4);
    const { x, z } = w.two;
    shipsApart(RAIDER, w.one, RAIDER, w.two);
    expect(Math.hypot(w.two.x - x, w.two.z - z)).toBeLessThan(0.1);
  });
  it('have crews that fall, strike and sink each on their own', () => {
    const w = between();
    Object.assign(w.a, { frame: FRAME.FOE2, x: 0.3, y: RAIDER.deck, z: 0.2, station: 0, grounded: true });
    w.room.step();
    for (let i = 0; i < FOE_MEN; i++) w.two.crew.strike(i, RAIDERS.health);
    w.room.step();
    expect([w.one.is, w.two.is]).toEqual([FOE.SAILING, FOE.TAKEN]);
    expect(w.one.men & MEN.all).toBe(MEN.all); expect(w.two.men & MEN.all).toBe(0);
    // The first goes down, and the next raid is not counted from there while the other is still about.
    w.one.flood = 0.9999; w.one.hurts.strike(1, 0, 5); w.room.run(1);
    expect(w.one.is).toBe(FOE.SINKING); expect(w.two.is).toBe(FOE.TAKEN);
    w.r.battle.gone(w.one, 50); expect(w.r.battle.next).toBe(Infinity);
    w.r.battle.gone(w.two, 50); expect(w.r.battle.next).toBe(50);
  });
  it('are boarded one at a time: her captain lets go of the wheel and the other sails on', () => {
    const w = between();
    Object.assign(w.a, { frame: FRAME.FOE2, x: 0.3, y: RAIDER.deck, z: 0.2, station: 0, grounded: true });
    w.room.run(0.5, { a: idle() });
    expect([w.one.boarded, w.two.boarded]).toEqual([false, true]);
    expect(w.r.state.foes[0].fencers.some((m: any) => m.loose)).toBe(false);
    expect(w.r.state.foes[1].fencers.some((m: any) => m.loose)).toBe(true);
  });
  it('are hidden by the dark each for herself', () => {
    const w = new Wire({ hour: 0, seed: 3 }); open.push(w); w.join('a');
    w.cheat('a', { at: [0, 0, 0], holdFire: true, foe: { far: 60, bearing: 1.5 }, foe2: { far: 330, bearing: -1.5 } });
    w.run(0.2);
    const [one, two] = [...w.ears.get('a')!.state.foes];
    expect(one.ship?.x).toBeDefined(); expect(two.ship?.x).toBeUndefined(); expect(two.is).toBe(FOE.SAILING);
  });
});
