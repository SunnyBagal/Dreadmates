import { describe, expect, it } from 'vitest';
import { BTN, FRAME, HP, LOOT, RAIDER, STATION, foeFrame, hullHalfWidth, stationById, type PlayerInput } from '@dreadmates/shared';
import { FOE, RAID } from '../../server/src/battle.ts';
import { TestRoom, idle } from './room.ts';

const at = (id: number) => stationById(RAIDER, id)!;
/** A beaten raider `far` metres off, with one of us standing at a place of hers. */
function taken(far = 60, mates = 0) {
  const r = new TestRoom({ mates }), a = r.join('a'), f = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0.4], anchor: 1, sail: 0, speed: 0, foe: { far }, holdFire: true });
  r.cheat('a', { fell: true });
  const stand = (id: number, who = 'a') => { const s = at(id); r.cheat(who, { aboard: [s.x, s.z, 0, s.y] }); const p = r.player(who); return Math.atan2(s.prop.x - p.x, s.prop.z - p.z); };
  const take = (id: number, who = 'a') => { const yaw = stand(id, who); r.step({ [who]: idle({ yaw }) }); r.step({ [who]: idle({ yaw, buttons: BTN.USE }) }); r.step({ [who]: idle({ yaw }) }); return yaw; };
  stand(STATION.HELM); r.run(0.2);
  const told = (id: string) => r.sent.filter((s) => s.type === 'news' && s.m?.id === id).length;
  return { r, a, f, stand, take, told };
}
const drive: PlayerInput = idle({ mz: 1 });

describe('a raider we have taken', () => {
  it('is ours once somebody takes her wheel, and not before: then she sails where they steer her', () => {
    const { r, a, f, take, told } = taken();
    expect(f.is).toBe(FOE.TAKEN); expect(f.ours).toBe(false);
    take(STATION.HELM);
    expect(a.station).toBe(STATION.HELM); expect(f.ours).toBe(true); expect(told('foe-ours')).toBe(1);
    // She came bow on to us. Turned away, she has open water before her.
    f.heading += Math.PI;
    const { x, z, heading } = f, { sim } = r.room, ours = { x: sim.x, z: sim.z };
    r.run(12, { a: drive });
    expect(Math.hypot(f.x - x, f.z - z)).toBeGreaterThan(30); expect(f.speed).toBeGreaterThan(3);
    r.run(5, { a: idle({ mz: 1, mx: 1 }) });
    expect(Math.abs(f.heading - heading)).toBeGreaterThan(0.3);
    // Our own ship knows nothing of it.
    expect(Math.hypot(sim.x - ours.x, sim.z - ours.z)).toBeLessThan(5); expect(sim.anchor).toBe(1);
  });
  it('floats for as long as one of us is aboard, and goes down like any other once she is left', () => {
    const { r, a, f, take } = taken();
    take(STATION.HELM); r.run(150);
    expect(f.is).toBe(FOE.TAKEN); expect(f.flood).toBeLessThan(0.05);
    r.cheat('a', { place: [0, r.room.ship.deck, 0] }); r.run(130);
    expect(f.is === FOE.NONE || f.is === FOE.SINKING).toBe(true); expect(f.ours).toBe(false); expect(a.frame).toBe(FRAME.SHIP);
  });
  it('drops and raises her own anchor with C, and ours stays where it is', () => {
    const { r, f, take } = taken();
    take(STATION.HELM); r.run(4, { a: drive });
    r.step({ a: idle({ buttons: BTN.DIVE }) }); r.run(1);
    expect(f.anchor).toBe(1); r.run(4); expect(f.speed).toBeLessThan(1);
    r.step({ a: idle({ buttons: BTN.DIVE }) }); r.run(1);
    expect(f.anchor).toBe(0); expect(r.room.sim.anchor).toBe(1);
  });
  it('fires her guns for us: at a raider they tell, and our own ship takes no harm from them', () => {
    const { r, a, f, take } = taken(), { battle } = r.room, g = RAIDER.cannons.findIndex((c: { side: number }) => c.side > 0), c = RAIDER.cannons[g];
    const yaw = take(STATION.CANNON + g);
    expect(a.station).toBe(STATION.CANNON + g); expect(f.ours).toBe(true);
    // Our ship lies between her and nobody: right under the muzzle.
    Object.assign(f, { x: 100, z: 0, heading: 0, speed: 0 }); r.cheat('a', { at: [100 + 30, c.z, 0] });
    r.sent.length = 0;
    r.run(0.3, { a: idle({ yaw: Math.PI / 2, buttons: BTN.FIRE }) }); r.run(2, { a: idle({ yaw: Math.PI / 2 }) });
    const fired = r.sent.filter((s) => s.type === 'fire');
    expect(fired).toHaveLength(1); expect(fired[0].m.ship).toBe(1);
    expect(battle.openHoles).toBe(0); expect(r.room.state.hull).toBe(1); expect(yaw).toBeDefined();
    // The other raider, in the same place.
    r.cheat('a', { at: [0, 0, 0], foe2: { far: 100 } });
    const e = battle.foes[1]; r.room.battle.holdFire = true;
    for (let i = 0; i < 400 && !e.flood; i++) { Object.assign(e, { x: 128, z: c.z, heading: 0, speed: 0 }); Object.assign(f, { x: 100, z: 0, heading: 0, speed: 0 }); r.step({ a: idle({ yaw: Math.PI / 2, buttons: BTN.FIRE }) }); }
    expect(e.flood).toBeGreaterThan(0);
  });
  it('sends whoever sailed her home to our own deck when she goes down', () => {
    const { r, a, f, take, told } = taken();
    take(STATION.HELM); r.cheat('a', { hurt: 30 }); r.run(1, { a: drive }); f.flood = 0.9999; f.hurts.strike(1, 0, 40); r.run(1);
    expect(f.is).toBe(FOE.SINKING); expect(a.frame).toBe(FRAME.SHIP); expect(a.station).toBe(STATION.NONE); expect(r.room.state.hp[a.slot]).toBe(HP.full - 30);
    expect(told('foe-ours')).toBe(1);
  });
  it('and when they are knocked out aboard her they wake on our own', () => {
    const { r, a, take } = taken();
    take(STATION.HELM); r.cheat('a', { hurt: 100 }); r.run(HP.down + 0.5);
    expect(a.frame).toBe(FRAME.SHIP); expect(r.room.state.hp[a.slot]).toBe(HP.full);
  });
  it('is never where F takes you from the water: that is always our own ship', () => {
    const { r, a, f, take } = taken(120);
    take(STATION.HELM); r.run(1);
    r.cheat('a', { water: [f.x + Math.cos(f.heading) * (hullHalfWidth(RAIDER, 0) + 6), -1.22, f.z - Math.sin(f.heading) * (hullHalfWidth(RAIDER, 0) + 6)] });
    r.step(); r.step({ a: idle({ buttons: BTN.USE }) });
    expect(a.frame).toBe(FRAME.SHIP);
  });
  it('has room for two: one at her wheel, one at a gun of hers, and a third at our own wheel', () => {
    const { r, f, take } = taken(); r.join('b'); r.join('c');
    take(STATION.HELM); take(STATION.CANNON, 'b'); r.cheat('c', { station: STATION.HELM }); r.run(2, { a: drive });
    expect(r.player('a').station).toBe(STATION.HELM); expect(r.player('b').station).toBe(STATION.CANNON); expect(r.player('c').station).toBe(STATION.HELM);
    expect(f.pace).toBeGreaterThan(0.5); expect(r.room.sim.pace).toBe(0);
  });
  it('lets the next raid come while she is sailed, one ship, which goes for whichever of ours is nearer', () => {
    const { r, f, take } = taken(), { battle } = r.room;
    take(STATION.HELM); expect(battle.next).toBeCloseTo(RAID.again, -1);
    r.cheat('a', { anchor: 0 }); battle.next = 0.1; r.run(1, { a: drive });
    const e = battle.foes[1];
    expect(f.is).toBe(FOE.TAKEN); expect(e.is).toBe(FOE.SAILING);
    Object.assign(f, { x: 0, z: 0, heading: 0 }); r.cheat('a', { at: [0, 400, 0], anchor: 1 }); Object.assign(e, { x: 40, z: 0, heading: 0, fought: 200 });
    battle.holdFire = false;
    const before = f.hurts.hull; r.run(40, { a: drive });
    expect(f.hurts.hull).toBeLessThan(before); expect(r.room.state.hull).toBe(1);
  });
  it('gives up what is in her hold to whoever stands over it, before anything else', () => {
    const { r, a, take } = taken();
    take(STATION.HELM); r.step({ a: idle({ buttons: BTN.USE }) }); expect(a.station).toBe(STATION.NONE);
    const s = at(STATION.HELM); r.cheat('a', { aboard: [s.x, s.z, 0, s.y], hands: LOOT.BARREL }); r.step();
    r.step({ a: idle({ buttons: BTN.USE }) }); expect(a.load).toBe(0); expect(a.station).toBe(STATION.NONE); expect(a.frame).toBe(foeFrame(0));
  });
});
