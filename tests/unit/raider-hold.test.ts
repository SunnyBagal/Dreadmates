import { describe, expect, it } from 'vitest';
import { BTN, FOE_MEN, FRAME, GOODS, LOAD, LOOT, RAIDER, RAIDERS, STATION, STORES, floatsFor, floorAt, holdHalfWidth } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const { hold, deck } = RAIDER, FORE = hold.open.z1 + 0.6;
/** At anchor out at sea with a raider beside us, and one of us on her deck, before the stairs. `beaten` if none of her men is left. */
function aboard(beaten = true, seed = 3) {
  const room = new TestRoom({ seed }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: 1.57, heading: 0 } });
  room.step();
  Object.assign(a, { frame: FRAME.FOE, x: 0, y: deck, z: FORE, station: STATION.NONE, grounded: true });
  room.step();
  if (beaten) { for (let i = 0; i < FOE_MEN; i++) r.battle.foes[0].crew.strike(i, RAIDERS.health); room.step(); }
  const foe = r.battle.foes[0], hers = () => (r.state.loot as any[]).filter((l) => l.kind && l.frame === FRAME.FOE);
  /** Walk to a spot on whatever floor is underfoot. */
  const walk = (x: number, z: number, seconds = 4) => { for (let i = 0; i < 60 * seconds && Math.hypot(a.x - x, a.z - z) > 0.25; i++) { r.state.hp[a.slot] = 100; room.step({ a: idle({ yaw: Math.atan2(x - a.x, z - a.z), mz: 1 }) }); } return Math.hypot(a.x - x, a.z - z) < 0.3; };
  const use = () => { room.step({ a: idle({ yaw: a.yaw, buttons: BTN.USE }) }); room.step({ a: idle({ yaw: a.yaw }) }); };
  const down = () => walk(0, hold.open.z0 - 0.6), up = () => walk(0, hold.open.z0 - 0.4) && walk(0, FORE);
  return { room, r, a, foe, hers, walk, use, down, up, men: foe.crew.fencers.men as any[] };
}

describe("the raider's lower deck", () => {
  it('has stairs you walk down, and up again', () => {
    const w = aboard();
    expect(w.down()).toBe(true);
    expect(w.a.y).toBeCloseTo(hold.floor, 1); expect(w.a.frame).toBe(FRAME.FOE);
    // The door of the cabin aft is open too.
    expect(w.walk(0, RAIDER.cabin.z - 1)).toBe(true);
    expect(w.walk(0, 0)).toBe(true);
    expect(w.up()).toBe(true); expect(w.a.y).toBeCloseTo(deck, 1);
  });
  it('has room for every one of her goods, clear of the crates, the stairs and each other', () => {
    for (const g of GOODS) {
      expect(floorAt(RAIDER, g.x, g.z, hold.floor)).toBeCloseTo(hold.floor, 2);
      expect(Math.abs(g.x)).toBeLessThan(holdHalfWidth(RAIDER, g.z, hold.floor + 0.1) - 0.2);
      for (const s of STORES) expect(Math.hypot(g.x - s.x, g.z - s.z)).toBeGreaterThan(0.6);
      for (const o of GOODS) if (o !== g) expect(Math.hypot(g.x - o.x, g.z - o.z)).toBeGreaterThan(0.6);
    }
    for (const s of STORES) for (const z of [s.z - s.size / 2, s.z + s.size / 2]) { expect(Math.abs(s.x) + s.size / 2).toBeLessThan(holdHalfWidth(RAIDER, z, hold.floor + 0.1) + 0.12); expect(Math.abs(s.x) - s.size / 2).toBeGreaterThan(hold.open.x + 0.08); }
  });
  it('is followed into by her men, who come back up to their posts afterwards', () => {
    const w = aboard(false);
    w.down(); w.walk(0, -0.6, 2);
    let met = false;
    for (let i = 0; i < 60 * 15 && !met; i++) { w.r.state.hp[w.a.slot] = 100; w.room.step({ a: idle() }); met = w.men.some((m) => m.p.y < deck - 1 && Math.hypot(m.p.x - w.a.x, m.p.z - w.a.z) < 2.5); }
    expect(met).toBe(true);
    w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6] });
    // Our mate may have shot some of them by now, and one may be mending her side. Every other man goes home.
    const away = () => w.men.filter((m, i) => w.foe.crew.up(i) && m.loose && !m.errand);
    for (let i = 0; i < 60 && (i < 5 || away().length); i++) w.room.run(1, { a: idle() });
    expect(away()).toEqual([]);
    w.men.forEach((m, i) => { if (w.foe.crew.up(i)) expect(m.p.y).toBeGreaterThan(deck - 0.1); });
    expect(w.men.some((_, i) => w.foe.crew.up(i))).toBe(true);
  });
});

describe('her goods', () => {
  it('lie below from when one of us first comes aboard, and cannot be lifted while any of her men stands', () => {
    const w = aboard(false);
    expect(w.hers().length).toBeGreaterThan(0);
    for (const l of w.hers()) { expect(l.y).toBeCloseTo(hold.floor, 2); expect(l.deep).toBe(true); }
    const l = w.hers().find((o) => o.kind === LOOT.BARREL);
    Object.assign(w.a, { x: l.x * 0.4, y: hold.floor, z: l.z, yaw: Math.atan2(l.x, 0) });
    w.use();
    expect(w.a.load).toBe(LOAD.NONE); expect(l.by).toBe(0);
  });
  it('cannot be had from her deck, not even standing right over them', () => {
    const w = aboard();
    for (const l of w.hers()) { expect(l.deep).toBe(false); Object.assign(w.a, { x: l.x, y: deck, z: l.z }); w.use(); expect(w.a.load).toBe(LOAD.NONE); }
  });
  it('are lifted below, carried up her stairs and home to our own deck', () => {
    const w = aboard(), l = w.hers().find((o) => o.kind === LOOT.BARREL);
    expect(w.down()).toBe(true); w.walk(l.x * 0.4, l.z);
    w.a.yaw = Math.atan2(l.x - w.a.x, l.z - w.a.z); w.use();
    expect(w.a.load).toBe(LOAD.BARREL); expect(l.by).toBe(w.a.slot + 1);
    expect(w.up()).toBe(true); expect(w.a.load).toBe(LOAD.BARREL);
    // Set down on her deck it stays there, and can be taken up again.
    w.use(); expect(w.a.load).toBe(LOAD.NONE); expect(l.frame).toBe(FRAME.FOE); expect(l.y).toBeCloseTo(deck, 1);
    w.a.yaw = Math.atan2(l.x - w.a.x, l.z - w.a.z); w.use(); expect(l.by).toBe(w.a.slot + 1);
    Object.assign(w.a, { frame: FRAME.SHIP, x: 0, y: w.r.ship.deck, z: -2.4 }); w.use();
    expect(l.frame).toBe(FRAME.SHIP); expect(l.by).toBe(0);
  });
  it('float up when she is sunk: the usual cargo if nobody was aboard, half of what is left if somebody was', () => {
    let left = 0, up = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const w = aboard(true, seed), n = w.hers().length; w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6] });
      const afloat = () => (w.r.state.loot as any[]).filter((l) => l.kind && l.frame === FRAME.WATER && !l.deep).length, was = afloat();
      w.foe.flood = 1; w.room.run(0.2);
      expect(w.hers()).toHaveLength(0); left += n; up += afloat() - was;
    }
    expect(up).toBeGreaterThan(0); expect(up).toBeLessThan(left);
    const room = new TestRoom({ seed: 5 }), r = room.room; room.join('a');
    room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: 1.57, heading: 0 } }); room.step();
    expect((r.state.loot as any[]).some((l) => l.kind && l.frame === FRAME.FOE)).toBe(false);
    r.battle.foes[0].flood = 1; room.run(0.2);
    expect((r.state.loot as any[]).some((l) => l.kind === LOOT.BARREL && l.frame === FRAME.WATER)).toBe(true);
  });
  it('can be fetched for just as long as we were told, however badly she was holed', () => {
    const w = aboard(false); w.foe.flood = 0.3; for (let i = 0; i < 8; i++) w.foe.hurts.strike(RAIDER.beam, i - 4, 1);
    for (let i = 0; i < FOE_MEN; i++) w.foe.crew.strike(i, RAIDERS.health);
    w.room.step(); expect(w.r.state.foes[0].is).toBe(3);
    const long = floatsFor(w.foe.flood); expect(long).toBeGreaterThan(80); expect(long).toBeLessThan(90);
    w.room.run(55); expect(w.foe.flood).toBeLessThan(0.32);
    w.room.run(long - 57); expect(w.foe.flood).toBeLessThan(1);
    w.room.run(4); expect(w.foe.flood).toBeGreaterThanOrEqual(1);
  });
  it('are gone with her when she gets away, but the chest we set down on her is not', () => {
    const w = aboard(), { chest } = w.r.haul;
    Object.assign(chest, { frame: FRAME.FOE, x: 0, y: deck, z: 0, deep: false, by: 0 });
    w.foe.is = 0; w.room.run(0.2);
    expect(w.hers()).toHaveLength(0); expect(chest.kind).toBe(LOOT.CHEST); expect(chest.frame).toBe(FRAME.WATER);
  });
  it('do not take our own things with them, let go of on a ship that is going down, or in the arms of somebody who goes down with her', () => {
    for (const kind of [LOOT.CHEST, LOOT.COFFER, LOOT.BARREL]) for (const held of [false, true]) {
      const w = aboard(), chest = kind === LOOT.CHEST;
      if (chest) { Object.assign(w.r.haul.chest, { deep: false, by: w.a.slot + 1 }); w.a.load = LOOT.CHEST; } else w.r.haul.give(w.a, kind);
      const l = w.r.haul.carried(w.a);
      w.foe.flood = 1; w.room.step(); expect(w.a.frame).toBe(FRAME.FOE);
      // Knocked out, they let go of it.
      if (held) w.r.hurt(w.a, 999); else w.use();
      w.room.run(0.2); expect(w.a.load).toBe(LOAD.NONE); expect([l.kind, l.frame]).toEqual([kind, FRAME.WATER]);
      w.room.run(14); expect(w.foe.is).toBe(0); expect([l.kind, l.frame]).toEqual([kind, FRAME.WATER]); expect(w.hers()).toHaveLength(0);
    }
  });
  it('stay in the arms of somebody who was below when she went down, and swims out', () => {
    const w = aboard(); w.r.haul.give(w.a, LOOT.CHEST); Object.assign(w.a, { y: hold.floor, z: -0.6 });
    w.foe.flood = 1; w.room.run(1); expect(w.a.frame).toBe(FRAME.WATER); expect(w.a.load).toBe(LOOT.CHEST); expect(w.r.haul.carried(w.a).kind).toBe(LOOT.CHEST);
  });
});
