import { describe, expect, it } from 'vitest';
import { BTN, FRAME, HAVEN, HP, HULL, ISLANDS, LAIR, LOOT, LOST, PLANKS, ROCKS, SHIPS, SINK_SECONDS, STATION, WORLD_RADIUS, onShip, rng, type PlayerInput } from '@dreadmates/shared';
import { nextBerth, room } from '../../server/src/castaway.ts';
import { FOE } from '../../server/src/battle.ts';
import { TestRoom, idle } from './room.ts';

const [HOME] = ISLANDS;
const swims = (r: TestRoom, id: string, y = -1.22, off = 30) => r.cheat(id, { water: [40 + off, y, 40] });

/** Everything somebody can be doing when the ship goes, what they do with their hands meanwhile, and where that leaves them when the next one comes. */
interface Row { state: string; set: (r: TestRoom, id: string) => void; hands: (t: number) => PlayerInput; wakes: boolean; keeps?: number }
const still = () => idle();
const ROWS: Row[] = [
  { state: 'aboard and still', set: () => {}, hands: still, wakes: true },
  { state: 'aboard and walking', set: () => {}, hands: (t) => idle({ mz: 1, yaw: t }), wakes: true },
  { state: 'at a station', set: (r, id) => r.cheat(id, { station: STATION.CANNON }), hands: still, wakes: true },
  { state: 'climbing the mast', set: (r, id) => r.cheat(id, { station: STATION.CLIMB_MAST }), hands: () => idle({ mz: 1 }), wakes: true },
  { state: 'below deck', set: (r, id) => r.cheat(id, { place: [0, -0.45, -1] }), hands: still, wakes: true },
  { state: 'aboard with a chest in the arms', set: (r, id) => r.cheat(id, { hands: LOOT.COFFER }), hands: still, wakes: true, keeps: 0 },
  { state: 'aboard, then out through the water', set: () => {}, hands: (t) => (t > 5 ? idle({ mz: 1, buttons: Math.floor(t * 4) % 2 ? BTN.JUMP : 0 }) : idle()), wakes: false },
  { state: 'swimming', set: (r, id) => swims(r, id), hands: () => idle({ mz: 1 }), wakes: false },
  { state: 'swimming, and now and then stopping to look', set: (r, id) => swims(r, id), hands: (t) => idle({ mz: t % 3 < 1 ? 1 : 0, yaw: t }), wakes: false },
  { state: 'afloat, with nobody at the keys', set: (r, id) => swims(r, id), hands: still, wakes: true },
  { state: 'diving', set: (r, id) => swims(r, id, -12), hands: () => idle({ buttons: BTN.DIVE }), wakes: false },
  { state: 'diving, hanging still to look about', set: (r, id) => swims(r, id, -20), hands: still, wakes: false },
  { state: 'carrying something in the water', set: (r, id) => { swims(r, id); r.cheat(id, { hands: LOOT.BARREL }); }, hands: still, wakes: false, keeps: LOOT.BARREL },
  { state: 'ashore', set: (r, id) => r.cheat(id, { land: [HOME.x + HOME.side * 25, HOME.z] }), hands: () => idle({ mz: 0.2 }), wakes: false },
  { state: 'ashore, with nobody at the keys', set: (r, id) => r.cheat(id, { land: [HOME.x + HOME.side * 25, HOME.z] }), hands: still, wakes: false },
  { state: 'ashore with something in the arms', set: (r, id) => r.cheat(id, { land: [HOME.x + HOME.side * 25, HOME.z], hands: LOOT.BARREL }), hands: still, wakes: false, keeps: LOOT.BARREL },
  { state: 'knocked out aboard', set: (r, id) => r.cheat(id, { hurt: 100 }), hands: still, wakes: true },
  { state: 'knocked out in the water', set: (r, id) => { swims(r, id); r.cheat(id, { hurt: 100 }); }, hands: () => idle({ mz: 1 }), wakes: true },
  { state: 'knocked out ashore', set: (r, id) => { r.cheat(id, { land: [HOME.x + HOME.side * 25, HOME.z], hurt: 100 }); }, hands: still, wakes: true },
  { state: 'asking in the water to go back', set: (r, id) => swims(r, id), hands: (t) => idle({ mz: 1, buttons: t > 3 && t < 3.1 ? BTN.USE : 0 }), wakes: true },
  { state: 'asking with something in the arms', set: (r, id) => { swims(r, id); r.cheat(id, { hands: LOOT.BARREL }); }, hands: (t) => idle({ mz: 1, buttons: t > 3 && t < 3.1 ? BTN.USE : 0 }), wakes: true, keeps: 0 },
];

/** A ship in open water that has just been lost. `mates` lets Bo think of more than the wheel. */
function wreck(n: number, mates = false) {
  const r = new TestRoom({ mates: mates ? 1 : 0 }), ids = ['a', 'b', 'c', 'd'].slice(0, n);
  for (const id of ids) r.join(id);
  r.cheat('a', { at: [0, 0, 0.4], anchor: 0, sail: 0, speed: 0, shark: false });
  const news = () => r.sent.filter((s) => s.type === 'news').map((s) => s.m.id);
  return { r, ids, news, ship: r.room.sim };
}
/** Sail on with everybody's hands until the next ship has come. */
function sink(r: TestRoom, hands: Record<string, (t: number) => PlayerInput>, each?: (t: number) => void): void {
  r.cheat('a', { flood: 1 });
  let t = 0;
  for (; r.room.sim.flood >= 1; t += 1 / 60) {
    expect(t).toBeLessThan(SINK_SECONDS + 1);
    const go: Record<string, PlayerInput> = {};
    for (const [id, h] of Object.entries(hands)) go[id] = h(t);
    r.step(go); each?.(t);
  }
  expect(t).toBeGreaterThan(SINK_SECONDS - 0.5);
}
/** Whoever is not aboard can always get there: let go of everything, step clear of it, then press F. */
function neverStuck(r: TestRoom, ids: string[]): void {
  r.run(0.2);
  for (const id of ids) {
    if (onShip(r.player(id).frame)) continue;
    if (r.player(id).frame === FRAME.LAND && r.player(id).load) { r.step({ [id]: idle({ buttons: BTN.USE }) }); r.run(1, { [id]: idle({ mz: -1 }) }); }
    r.step({ [id]: idle({ buttons: BTN.USE }) }); r.step();
    expect(r.player(id).frame, id).toBe(FRAME.SHIP);
    r.run(0.2);
    // And has the use of their legs.
    const { x, z } = r.player(id);
    r.run(0.5, { [id]: idle({ mz: -1 }) });
    expect(Math.hypot(r.player(id).x - x, r.player(id).z - z)).toBeGreaterThan(0.3);
  }
}
function check(r: TestRoom, id: string, row: Row, before: { x: number; z: number }): void {
  const p = r.player(id), hp = r.room.state.hp[p.slot];
  expect(onShip(p.frame), row.state).toBe(row.wakes);
  expect(hp, row.state).toBe(HP.full);
  if (row.wakes) { expect(p.station).toBe(STATION.NONE); expect(p.y).toBeCloseTo(r.room.ship.deck, 1); }
  else expect(Math.hypot(p.x - before.x, p.z - before.z), row.state).toBeLessThan(0.3);
  if (row.keeps !== undefined) expect(p.load, row.state).toBe(row.keeps);
}

describe('when the ship is lost', () => {
  it.each(ROWS)('alone, $state', (row) => {
    const { r } = wreck(1), p = r.player('a'), last = { x: 0, z: 0 };
    row.set(r, 'a');
    sink(r, { a: row.hands }, () => { if (r.room.sim.flood >= 1) { last.x = p.x; last.z = p.z; } });
    check(r, 'a', row, last);
    neverStuck(r, ['a']);
  });
  it('four at once, each at something different, in every mixture', () => {
    for (let k = 0; k < ROWS.length; k++) {
      const { r, ids } = wreck(4), rows = ids.map((_, i) => ROWS[(k + i * 5) % ROWS.length]), last = ids.map(() => ({ x: 0, z: 0 }));
      ids.forEach((id, i) => rows[i].set(r, id));
      sink(r, Object.fromEntries(ids.map((id, i) => [id, rows[i].hands])), () => { if (r.room.sim.flood >= 1) ids.forEach((id, i) => { last[i].x = r.player(id).x; last[i].z = r.player(id).z; }); });
      ids.forEach((id, i) => check(r, id, rows[i], last[i]));
      neverStuck(r, ids);
    }
  });
  it('someone who joins as she goes down wakes with the rest, and someone who leaves takes nothing with them', () => {
    const { r } = wreck(2);
    r.cheat('b', { hands: LOOT.CHEST });
    let joined = false;
    sink(r, {}, (t) => { if (t > 4 && !joined) { joined = true; r.leave('b'); r.join('c'); } });
    expect(r.player('c').frame).toBe(FRAME.SHIP);
    const chest = r.room.state.loot[0];
    expect(chest.by).toBe(0); expect(chest.frame).toBe(FRAME.WATER); expect(chest.deep).toBe(true);
    neverStuck(r, ['a', 'c']);
  });
  it('takes nobody off her against their will, and lets nobody out before the water has closed over them', () => {
    const { r } = wreck(1), p = r.player('a');
    let out = 0;
    sink(r, { a: (t) => idle({ buttons: Math.floor(t * 6) % 2 ? BTN.JUMP : 0 }) }, (t) => { if (!out && p.frame !== FRAME.SHIP) out = t; else if (!out) expect(p.frame).toBe(FRAME.SHIP); });
    // A few seconds of her going under, and time enough left to swim clear.
    expect(out).toBeGreaterThan(1); expect(out).toBeLessThan(5);
    expect(r.room.state.breath[0]).toBeGreaterThan(80);
  });
  it('says so once, and the next one is sound, dry and fitted out', () => {
    const { r, news, ship } = wreck(1);
    r.cheat('a', { breach: 4, hull: 0.2, planks: 0 });
    sink(r, {});
    expect(news().filter((n) => n === 'sunk')).toHaveLength(1);
    expect(news().filter((n) => n === 'new-ship')).toHaveLength(1);
    expect(ship.flood).toBe(0); expect(r.room.battle.openHoles).toBe(0);
    expect(r.room.state.hull).toBe(1); expect(r.room.state.planks).toBe(PLANKS.start); expect(HULL.hole).toBeGreaterThan(0);
  });
});

describe('pressing F to go back to the ship', () => {
  it('takes one press and no time, and makes nobody fitter than they were', () => {
    const { r } = wreck(1), p = r.player('a');
    swims(r, 'a', -1.22, 60); r.cheat('a', { hurt: 40 });
    r.step({ a: idle({ buttons: BTN.USE }) });
    expect(p.frame).toBe(FRAME.SHIP); expect(p.y).toBeCloseTo(r.room.ship.deck, 1);
    expect(r.room.state.hp[p.slot]).toBe(HP.full - 40);
  });
  it('is not for somebody close by her, who can swim', () => {
    const { r } = wreck(1), p = r.player('a');
    swims(r, 'a', -1.22, 0); p.x = r.room.sim.x + 15; p.z = r.room.sim.z;
    r.step({ a: idle({ buttons: BTN.USE }) }); r.run(0.5);
    expect(p.frame).toBe(FRAME.WATER);
  });
  it('leaves what they carry in the sea, and ashore only sets it down: there it takes a press of its own, a few steps on', () => {
    const { r } = wreck(1), p = r.player('a');
    swims(r, 'a', -1.22, 60); r.cheat('a', { hands: LOOT.BARREL });
    r.step({ a: idle({ buttons: BTN.USE }) });
    expect(p.load).toBe(0); expect(p.frame).toBe(FRAME.SHIP);
    expect(r.room.state.loot.filter((l: any) => l.kind === LOOT.BARREL && l.frame === FRAME.WATER).length).toBeGreaterThan(0);
    r.cheat('a', { land: [HOME.x + HOME.side * 25, HOME.z], hands: LOOT.BARREL });
    r.step(); r.run(3, { a: idle({ buttons: BTN.USE }) });
    expect(p.load).toBe(0); expect(p.frame).toBe(FRAME.LAND);
    r.run(1, { a: idle({ mz: -1 }) }); r.step({ a: idle({ buttons: BTN.USE }) });
    expect(p.frame).toBe(FRAME.SHIP);
  });
  it('never puts anyone aboard a ship that is under water: they wake on the next', () => {
    const { r, ship } = wreck(1), p = r.player('a');
    swims(r, 'a');
    sink(r, { a: (t) => idle({ mz: 1, buttons: t > 1 && t < 1.1 ? BTN.USE : 0 }) }, () => { if (ship.flood >= 1) expect(p.frame).toBe(FRAME.WATER); });
    expect(p.frame).toBe(FRAME.SHIP);
  });
});

describe('where the next ship comes', () => {
  const random = rng(11);
  it('open water 150 to 350 m off, clear of rocks, shores and raiders, wherever the last one sank', () => {
    let tight = 0;
    for (let i = 0; i < 600; i++) {
      const g = random() * 6.28, far = Math.sqrt(random()) * (WORLD_RADIUS - 5), from = { x: Math.sin(g) * far, z: Math.cos(g) * far };
      const foe = i % 2 ? { x: from.x + 40, z: from.z - 20 } : undefined, wait = i % 3 ? [] : [{ x: from.x + 12, z: from.z }];
      const at = nextBerth(from, wait, foe ? [foe] : [], random), off = Math.hypot(at.x - from.x, at.z - from.z);
      expect(off).toBeGreaterThanOrEqual(LOST.near); expect(off).toBeLessThanOrEqual(LOST.far);
      expect(Math.hypot(at.x, at.z)).toBeLessThan(WORLD_RADIUS - 20);
      for (const k of ROCKS) expect(Math.hypot(k.x - at.x, k.z - at.z)).toBeGreaterThan(k.r + 20);
      for (const k of ISLANDS) expect(Math.hypot(k.x - at.x, k.z - at.z)).toBeGreaterThan(k.r + HAVEN);
      if (foe) expect(Math.hypot(foe.x - at.x, foe.z - at.z)).toBeGreaterThan(120);
      if (room(at.x, at.z, foe ? [foe] : []) < 0) tight++;
    }
    expect(tight).toBeLessThan(6);
  });
  it('even beside the black island and up against a pier', () => {
    for (const k of ISLANDS) for (let i = 0; i < 40; i++) {
      const g = random() * 6.28, from = { x: k.x + Math.sin(g) * (k.r + 12), z: k.z + Math.cos(g) * (k.r + 12) }, at = nextBerth(from, [], [], random);
      expect(room(at.x, at.z)).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(at.x - LAIR.x, at.z - LAIR.z)).toBeGreaterThan(LAIR.r + 80);
    }
  });
});

describe('the raider that sank her', () => {
  it('sails away, holds her fire, and is only forgotten when she is far off', () => {
    const { r } = wreck(1), st = r.room.state;
    r.cheat('a', { foe: { far: 45, bearing: 1.5, heading: 0 } });
    sink(r, { a: () => idle({ mz: 1 }) });
    expect(st.foes[0].is).toBe(FOE.SAILING);
    r.sent.length = 0;
    let far = 0;
    for (let i = 0; i < 100 * 60 && st.foes[0].is === FOE.SAILING; i++) { r.step(); far = Math.hypot(r.room.battle.foes[0].x - r.room.sim.x, r.room.battle.foes[0].z - r.room.sim.z); expect(far).toBeGreaterThan(90); }
    expect(st.foes[0].is).toBe(FOE.NONE); expect(far).toBeGreaterThan(200);
    expect(r.sent.filter((s) => s.type === 'fire' && s.m.ship === 1)).toHaveLength(0);
  });
});

describe('Bo, with the next ship', () => {
  it.each([1, 2, 3])('brings her to someone who stayed in the water, and gets them aboard: %i', (seed) => {
    const real = Math.random; Math.random = rng(seed);
    try {
      const { r } = wreck(1, true), p = r.player('a');
      swims(r, 'a', -1.22, 20);
      sink(r, { a: (t) => idle({ mz: t % 2 < 1 ? 1 : 0, yaw: t }) });
      expect(p.frame).toBe(FRAME.WATER);
      let t = 0;
      for (; t < 100 && p.frame !== FRAME.SHIP; t += 1 / 60) r.step();
      expect(t).toBeLessThan(75);
    } finally { Math.random = real; }
  });
  it('comes alongside for someone ashore', () => {
    const { r } = wreck(1, true), p = r.player('a');
    r.cheat('a', { land: [HOME.x + HOME.side * 25, HOME.z] });
    sink(r, {});
    expect(p.frame).toBe(FRAME.LAND);
    r.run(1);
    expect(r.room.state.bound).toBe(HOME.id + 1);
  });
});

describe.each(SHIPS)('losing the $name', (d) => {
  it('takes everybody down with her, from any deck, and gives them the same ship again, sound and dry, with room to walk', () => {
    const r = new TestRoom({ level: d.level }), ids = ['a', 'b', 'c', 'd'];
    for (const id of ids) r.join(id);
    r.cheat('a', { at: [0, 0, 0.4], anchor: 0, sail: 0, speed: 0, shark: false, breach: 5, hull: 0.4 });
    r.cheat('a', { place: [0, d.hold.floor, d.hold.z0 + 3] }); r.cheat('b', { station: STATION.CLIMB_MAST }); r.cheat('c', { station: STATION.CANNON + d.cannons.length - 1 }); r.cheat('d', { place: [0, d.quarterdeck, d.stern + 2] });
    sink(r, { b: () => idle({ mz: 1 }) });
    expect(r.room.state.level).toBe(d.level);
    expect(r.room.state.hull).toBe(1); expect(r.room.battle.openHoles).toBe(0);
    for (const id of ids) { const p = r.player(id); expect(onShip(p.frame), id).toBe(true); expect(p.y, id).toBeCloseTo(d.deck, 1); }
    neverStuck(r, ids);
  });
});
