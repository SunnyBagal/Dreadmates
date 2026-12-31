import { describe, expect, it } from 'vitest';
import { FRAME, HELM, ISLANDS, ORDER, STATION, TRADER, berthOf, digSite, siteCount, wrapAngle } from '@dreadmates/shared';
import { FIT, UNFIT, sent } from './sent.ts';
import { TestRoom } from './room.ts';

describe('T on a raider sends him in, however things stand', () => {
  it.each(FIT.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    const o = sent(c);
    expect(o.gave).toBe(false); expect(o.caught).toBeGreaterThan(0);
    // Coming round takes room, but he never opens the range for long.
    expect(o.most).toBeLessThan(70);
  });
});
describe('T on a raider, in no state to fight', () => {
  it.each(UNFIT.map((c) => [c.name, c] as const))('%s: he says so and asks, and goes in when told again', (_n, c) => {
    const once = sent({ ...c, limit: 6 }), twice = sent({ ...c, again: 3 });
    expect(once.said.some((s) => /T again/.test(s))).toBe(true); expect(once.caught).toBe(-1);
    expect(twice.said.some((s) => /In we go|your head/.test(s))).toBe(true); expect(twice.caught > 0 || twice.lost && twice.steers).toBe(true);
  });
  it('once she is put to rights he goes without being asked', () => { const o = sent({ ...UNFIT[0], cheat: { breach: 4, flood: 0.6 }, limit: 150 }); expect(o.said.some((s) => /T again/.test(s))).toBe(true); expect(o.caught).toBeGreaterThan(0); });
});
describe('T a little to one side of a raider', () => {
  const sea = (cheat: object = {}, land?: number[]) => {
    const r = new TestRoom({ seed: 4, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 });
    r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 7, holdFire: true, foe: { far: 220, bearing: 0.8, heading: 0 }, ...cheat });
    Object.assign(a, { x: 0, y: room.ship.deck, z: 0, station: STATION.NONE }); if (land) r.cheat('a', { land }); r.run(1);
    const f = room.battle.foes[0], s = room.sim;
    return { r, room, a, to: (): number => Math.atan2(f.x - s.x, f.z - s.z) };
  };
  it('means her, and not a course past her', () => {
    for (const off of [-0.2, 0.15]) { const v = sea(); v.room.order(v.a, wrapAngle(v.to() + off)); expect(v.room.bo.hunt).toBe(true); expect(v.room.state.mark).toBe(1); }
  });
  it('well to one side it is a course, and he leaves her be', () => {
    const v = sea(); v.room.order(v.a, wrapAngle(v.to() + 0.5)); expect(v.room.bo.hunt).toBe(false); expect(v.room.bo.told).toBe('sail');
  });
  it('one nobody can see is not given away', () => {
    const v = sea({ storm: 1, hour: 0 }); v.room.battle.foes[0].x *= 2; v.room.battle.foes[0].z *= 2; v.room.order(v.a, v.to()); expect(v.room.bo.hunt).toBe(false);
  });
  it('from ashore it still calls the ship', () => { const v = sea({}, [TRADER.x, TRADER.z]); expect(v.a.frame).toBe(FRAME.LAND); v.room.order(v.a, v.to()); expect(v.room.bo.hunt).toBe(false); expect(v.room.bo.bound?.id).toBe(TRADER.id); });
  it('once she is gone he sails on from there, and does not turn back to an old course', () => {
    // Open sea: with an island there he would rightly go back to it, as he did once Tollwater rose on the old heading.
    const v = sea(); v.room.order(v.a, 2); expect(v.room.bo.told).toBe('sail'); v.r.run(1); v.room.brains.mark(0); v.r.run(25);
    const was = v.room.sim.heading; v.room.battle.gone(v.room.battle.foes[0], Infinity); v.r.run(6);
    expect(v.room.bo.hunt).toBe(false); expect(Math.abs(wrapAngle(v.room.sim.heading - was))).toBeLessThan(0.5);
  });
  it('T somewhere else still calls him off', () => {
    const v = sea(); v.room.brains.mark(0); v.r.run(5); v.room.order(v.a, wrapAngle(v.to() + Math.PI)); v.r.run(25);
    expect(v.room.bo.hunt).toBe(false); expect([HELM.SAILING, HELM.GUNNING]).toContain(v.room.state.mate); expect(v.room.brains.mindOf(v.r.player('bo').slot).order).toBe(ORDER.NONE);
  });
});
describe('T towards the gold mark, from the deck in every harbour', () => {
  it.each(ISLANDS.flatMap((from) => ISLANDS.filter((to) => to !== from).map((to) => [from.name, to.name, from, to] as const)))('%s to %s: Bo sails there', (_f, _t, from, to) => {
    const r = new TestRoom({ seed: 4, mates: 1 }), { room } = r, a = r.join('a', { hero: 3 }), at = berthOf(from, room.ship.beam ?? 3);
    r.cheat('a', { at: [at.x, at.z, 0], anchor: 1, sail: 0, speed: 0 }); Object.assign(a, { frame: FRAME.SHIP, x: 0, y: room.ship.deck, z: 0, station: STATION.NONE });
    // Penny Cay is where the chest goes once it is aboard. Where none is ever buried, it was left lying.
    const c = room.state.loot[0], site = Array.from({ length: siteCount }, (_, i) => i).find((i) => digSite(i).isle === to);
    Object.assign(c, to === TRADER ? { by: 0, frame: FRAME.SHIP, deep: false } : { by: 0, frame: FRAME.LAND, deep: site !== undefined, x: to.x, z: to.z }); room.state.site = site ?? 0;
    room.order(a, Math.atan2(to.x - room.sim.x, to.z - room.sim.z));
    expect(room.bo.bound?.name).toBe(to.name);
  });
});
