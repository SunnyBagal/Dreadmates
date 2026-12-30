import { describe, expect, it } from 'vitest';
import { HELM, LOOT, ORDER, ROCKS, STATION, TRADER, berthOf, wrapAngle } from '@dreadmates/shared';
import { apart, chase, press } from './chase.ts';
import { TestRoom, idle } from './room.ts';

/** She is astern of us, half sunk and slow, and Bo was told to sail the other way. */
function sea(more: object = {}, far = 300) {
  const r = new TestRoom({ seed: 4, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 });
  r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 7, holdFire: true, foe: { far, bearing: Math.PI, heading: 0, flood: 0.83 }, ...more });
  Object.assign(a, { x: 0, y: room.ship.deck, z: 0, station: STATION.NONE });
  room.order(a, 0); r.run(2);
  return { r, room, a, bo: r.player('bo'), said: () => r.sent.filter((s) => s.type === 'say').map((s) => s.m.text as string) };
}
describe('T on a raider', () => {
  it('sends Bo after her, however far off, though he was told to sail elsewhere', () => {
    for (const far of [200, 425]) for (const seed of [1, 2]) expect(chase(seed, far, true).caught).toBeGreaterThan(0);
    const v = sea(); press(v.r); v.r.run(3);
    expect(v.said().some((s) => /After her|get away/.test(s))).toBe(true); expect(v.bo.station).toBe(STATION.HELM); expect(v.room.state.mate).toBe(HELM.FINISHING);
  });
  it('calls him from following you, and holds until a newer order', () => {
    const v = sea(); v.room.brains.order(v.a, ORDER.FOLLOW, v.bo.slot); v.r.run(3); press(v.r); v.r.run(6);
    expect(v.bo.station).toBe(STATION.HELM); expect(v.room.bo.hunt).toBe(true);
    const far = apart(v.r); v.room.order(v.a, 0); v.r.run(20);
    expect(v.room.bo.hunt).toBe(false); expect(apart(v.r)).toBeGreaterThan(far); expect(Math.abs(wrapAngle(v.room.sim.heading))).toBeLessThan(0.3);
    // And once more: the mark is on her still, and T is the newest word again.
    press(v.r); v.r.run(1); expect(v.room.bo.hunt).toBe(true);
  });
  it('without it he sails on as he was told', () => { const v = sea(); v.r.run(20); expect(v.room.bo.hunt).toBe(false); expect(apart(v.r)).toBeGreaterThan(330); });
  it('lets her go once she is lost from sight, and says so', () => {
    const v = sea(); press(v.r); v.r.run(2); const f = v.room.battle.foes[0]; Object.assign(f, { x: 1000, z: 0 }); v.room.sim.x = -1000;
    v.room.state.storm = v.room.stormTarget = 1; v.r.run(7);
    expect(v.room.bo.hunt).toBe(false); expect(v.said().some((s) => /Lost sight|can't see her/.test(s))).toBe(true);
  });
  it('leaves a person at the wheel alone', () => {
    const v = sea(); v.a.station = STATION.HELM; v.r.run(1); const was = v.room.sim.heading; press(v.r); v.r.run(8, { a: idle() });
    expect(v.a.station).toBe(STATION.HELM); expect(Math.abs(wrapAngle(v.room.sim.heading - was))).toBeLessThan(0.05);
  });
  it('puts a ship in no state to fight to rights first', () => {
    const v = sea({ breach: 4, flood: 0.6 }); press(v.r); let patched = false;
    for (let i = 0; i < 20 * 60; i++) { v.r.step(); patched ||= v.room.brains.mindOf(v.bo.slot).job?.name === 'patch'; }
    expect(patched).toBe(true); expect(v.room.battle.openHoles).toBeLessThan(4);
  });
  it('keeps her off the rocks on the way', () => {
    for (const k of ROCKS.slice(0, 6)) {
      const v = sea({ at: [k.x, k.z - k.r - 110, 0], speed: 7 }); Object.assign(v.room.battle.foes[0], { x: k.x + 4, z: k.z + k.r + 110 }); press(v.r); let hit = 0;
      for (let i = 0; i < 40 * 60; i++) { v.r.step(); const s = v.room.sim; if (Math.hypot(k.x - s.x, k.z - s.z) < k.r + v.room.ship.beam + 1.35) hit++; }
      expect(hit).toBe(0);
    }
  });
});
describe('nearly in harbour', () => {
  /** Bound for the trader from so far off, with something afloat a little to one side. */
  const turns = (far: number, kind: number, loot = false): boolean => {
    const r = new TestRoom({ seed: 4, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), b = berthOf(TRADER, room.ship.beam); let turned = false;
    r.cheat('a', { at: [b.x, b.z + far, Math.PI], anchor: 0, sail: 1, speed: 7 }); r.step();
    room.haul.float(kind, b.x + 14, b.z + far - 55); room.bo.go(TRADER, false); if (loot) room.brains.order(a, ORDER.LOOT, -1);
    // Loot starts them on their own round, so the course is set again after it.
    if (loot) room.bo.go(TRADER, false);
    for (let i = 0; i < 6 * 60; i++) { r.step(); turned ||= room.bo.errand?.doing === HELM.SALVAGE; }
    return turned;
  };
  it('a barrel is passed by, but not a chest, nor anything when told to fetch it, nor a barrel far out', () => {
    expect(turns(250, LOOT.PLANKS)).toBe(false); expect(turns(250, LOOT.CHEST)).toBe(true); expect(turns(250, LOOT.PLANKS, true)).toBe(true); expect(turns(620, LOOT.PLANKS)).toBe(true);
  });
});
