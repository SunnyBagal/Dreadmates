import { describe, expect, test } from 'vitest';
import { BTN, FLOW, FRAME, GRAPPLE, HERO, HOOK, LOAD, LOOT, MOVES, PLAYER, RAIDER, SPOUT, STATION, STREAM, TAP, aimHook, charges, hookFlight, noCatch, shipToWorld, stepPlayer, type PlayerInput } from '@dreadmates/shared';
import { LEFT, sea } from './play.ts';
import { TestRoom, idle } from './room.ts';

const { ROOK, NIX } = HERO, Q = BTN.ABILITY;
/** A hand's crosshair, in the world, on something in the world, from somebody's eye. */
function at(r: TestRoom, id: string, x: number, y: number, z: number, over: Partial<PlayerInput> = {}): PlayerInput {
  const p = r.player(id), w = p.frame === FRAME.SHIP ? shipToWorld(r.room.pose, p.x, p.y, p.z, { x: 0, y: 0, z: 0 }) : p;
  const dx = x - w.x, dy = y - w.y - 1.54, dz = z - w.z, yaw = Math.atan2(dx, dz);
  return idle({ seen: Math.round(r.room.state.t * 60) & 0xffff, aimYaw: yaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)), yaw: yaw - (p.frame === FRAME.SHIP ? r.room.pose.heading : 0), ...over });
}
const onShip = (r: TestRoom, x: number, y: number, z: number) => shipToWorld(r.room.pose, x, y, z, { x: 0, y: 0, z: 0 });
const start = (hero: number, options: object = {}) => { const r = new TestRoom(options); return { r, p: r.join('a', { hero }) }; };
/** Out at sea, at anchor, away from any pier. */
const atSea = (hero: number) => { const s = start(hero); s.r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0 }); return s; };

describe('grapple', () => {
  test('hangs from the yard, swings, and lets go with the way it had', () => {
    const { r, p } = atSea(ROOK), d = r.room.ship;
    r.cheat('a', { place: [0, d.deck, -1.6] });
    r.run(0.2);
    const y = onShip(r, d.sail.half * 0.94, d.sail.yard, d.mast.z);
    r.step({ a: at(r, 'a', y.x, y.y, y.z, { buttons: Q }) });
    expect(p.hook).toBe(HOOK.SWING);
    expect(p.cool).toBe(MOVES[ROOK].q.wait);
    expect(charges(p)).toBe(2);
    // The flight is long enough for the word to reach a slow connection.
    expect(p.knack).toBeGreaterThanOrEqual(GRAPPLE.least);
    r.run(0.7);
    expect(p.station).toBe(STATION.ROPE);
    let fast = 0, wide = 0, low = 9;
    for (let i = 0; i < 240; i++) { r.step({ a: idle({ mz: p.vx >= 0 ? 1 : -1, yaw: Math.PI / 2 }) }); fast = Math.max(fast, Math.hypot(p.vx, p.vz)); wide = Math.max(wide, Math.abs(p.x)); if (i > 120) low = Math.min(low, p.y); }
    expect(fast).toBeGreaterThan(6);
    expect(wide).toBeGreaterThan(d.beam + 1.5);
    expect(low).toBeGreaterThan(d.deck);
    while (p.vx < 5) r.step({ a: idle({ mz: 1, yaw: Math.PI / 2 }) });
    r.step({ a: idle({ buttons: BTN.JUMP }) });
    expect(p.station).toBe(STATION.NONE);
    r.run(0.3);
    expect(p.vx).toBeGreaterThan(4);
  });
  test('holding one key swings higher and higher, but never wildly', () => {
    const { r, p } = atSea(ROOK), d = r.room.ship;
    r.cheat('a', { place: [0, d.deck, -1.6] });
    r.run(0.2);
    const y = onShip(r, d.sail.half * 0.94, d.sail.yard, d.mast.z);
    r.step({ a: at(r, 'a', y.x, y.y, y.z, { buttons: Q }) });
    r.run(1);
    const best = (): number => { let v = 0; for (let i = 0; i < 180; i++) { r.step({ a: idle({ mz: 1 }) }); v = Math.max(v, Math.hypot(p.vx, p.vy, p.vz)); } return v; };
    const first = best(), then = Math.max(best(), best());
    console.log(first, then, p.y);
    expect(p.station).toBe(STATION.ROPE);
    expect(then).toBeGreaterThan(7);
    expect(then).toBeLessThan(14);
  });
  test('brings a swimmer up over the rail', () => {
    const { r, p } = atSea(ROOK), d = r.room.ship;
    r.cheat('a', { swim: true, over: 0 });
    r.run(0.5);
    const y = onShip(r, d.beam, d.deck + d.rail, 0);
    r.step({ a: at(r, 'a', y.x, y.y, y.z, { buttons: Q }) });
    expect([p.frame, p.station, p.hook]).toEqual([FRAME.SHIP, STATION.ROPE, HOOK.HAUL]);
    r.run(2);
    expect([p.frame, p.station, p.grounded]).toEqual([FRAME.SHIP, STATION.NONE, true]);
    expect(Math.abs(p.x)).toBeLessThan(d.beam);
  });
  test('reaches the pier from the deck, and the deck from the pier', () => {
    const { r, p } = start(ROOK), d = r.room.ship;
    r.cheat('a', { place: [0, d.deck, 0.9] });
    r.run(0.3);
    const seen = r.room.ables.parts[ROOK].seen, eye = onShip(r, p.x, p.y + 1.54, p.z);
    // Whatever way round she lies, some part of the pier can be hooked.
    let dir: any, got = noCatch();
    for (let g = 0; g < 6.28 && !dir; g += 0.05) for (const u of [-0.1, -0.2, -0.3]) { const v = { x: Math.sin(g) * Math.cos(u), y: Math.sin(u), z: Math.cos(g) * Math.cos(u) }; if (aimHook(seen, p, eye, v, got) && got.frame === FRAME.LAND) { dir = [g, u]; break; } }
    expect(dir).toBeDefined();
    r.step({ a: idle({ aimYaw: dir[0], aimPitch: dir[1], buttons: Q }) });
    r.run(2.5);
    expect([p.frame, p.station, p.grounded]).toEqual([FRAME.LAND, STATION.NONE, true]);
    r.run(3);
    const back = onShip(r, 0, d.nest.y + d.nest.rail, d.mast.z);
    r.step({ a: at(r, 'a', back.x, back.y, back.z, { buttons: Q }) });
    r.run(3);
    expect(p.frame).toBe(FRAME.SHIP);
    expect(p.y).toBeCloseTo(d.nest.y, 1);
  });
  test('pulls floating loot into empty hands', () => {
    const { r, p } = atSea(ROOK);
    const w = onShip(r, 14, 0, 0);
    r.cheat('a', { afloat: [LOOT.BARREL, w.x, w.z] });
    r.run(0.2);
    const a = r.room.state.loot.find((l: any) => l.kind === LOOT.BARREL && l.frame === FRAME.WATER && Math.hypot(l.x - w.x, l.z - w.z) < 2);
    r.step({ a: at(r, 'a', a.x, 0.2, a.z, { buttons: Q }) });
    r.run(2);
    expect(p.load).toBe(LOAD.BARREL);
    expect(a.by).toBe(p.slot + 1);
  });
  test('a throw at nothing costs only a moment', () => {
    const { r, p } = atSea(ROOK);
    r.step({ a: idle({ aimPitch: 1.4, aimYaw: 3, buttons: Q }) });
    expect(p.hook).toBe(HOOK.NONE);
    expect([p.cool, p.beat]).toEqual([0, TAP]);
  });
  test('never pulls on a hook it has left behind', () => {
    const { r, p } = atSea(ROOK), d = r.room.ship, y = onShip(r, d.sail.half * 0.94, d.sail.yard, d.mast.z);
    r.step({ a: at(r, 'a', y.x, y.y, y.z, { buttons: Q }) });
    r.cheat('a', { water: [30, -1.2, 30] }); r.room.ables.moved(p);
    r.run(1.5);
    expect([p.frame, p.hook]).toEqual([FRAME.WATER, HOOK.NONE]);
  });
});

describe('a slow connection', () => {
  // The player's own screen steps on alone, and hears what became of the press only 150 ms later.
  test('a hook pulls at the same step on their screen and on the server', () => {
    const { r, p } = atSea(ROOK), d = r.room.ship, y = onShip(r, d.sail.half * 0.94, d.sail.yard, d.mast.z);
    r.cheat('a', { place: [0, d.deck, -1.6] }); r.run(0.2);
    const press = at(r, 'a', y.x, y.y, y.z, { buttons: Q, mz: 1 }), mine = { ...p.toJSON() } as any;
    r.step({ a: press }); stepPlayer(d, mine, press, 1 / 60);
    const word = { ...p.toJSON() } as any, walk = idle({ mz: 1, yaw: press.yaw });
    for (let i = 0; i < 9; i++) { r.step({ a: walk }); stepPlayer(d, mine, walk, 1 / 60); }
    // Until the word comes both have done the same thing.
    expect(Math.hypot(mine.x - p.x, mine.y - p.y, mine.z - p.z)).toBeLessThan(1e-3);
    // Then the nine steps are played again from it, as the client does.
    for (let i = 0; i < 9; i++) stepPlayer(d, word, walk, 1 / 60);
    for (let i = 0; i < 90; i++) { r.step({ a: walk }); stepPlayer(d, word, walk, 1 / 60); }
    expect(p.station).toBe(STATION.ROPE);
    expect(Math.hypot(word.x - p.x, word.y - p.y, word.z - p.z)).toBeLessThan(0.05);
  });
  test('no hook lands sooner than 230 ms', () => { expect(hookFlight(3) / 60).toBeGreaterThan(0.23); });
});

describe('slipstream', () => {
  test('is far faster than swimming, and leaves a current that carries a friend and a chest', () => {
    const { r, p } = atSea(NIX), b = r.join('b', { hero: ROOK });
    r.cheat('a', { water: [60, -1.22, 60] }); r.cheat('b', { water: [60, -1.22, 62] });
    r.run(0.3);
    r.step({ a: idle({ buttons: Q, mz: 1 }) });
    r.run(STREAM.steps / 60, { a: idle({ mz: 1 }) });
    expect(p.z - 60).toBeGreaterThan(20);
    expect(r.room.state.flows.filter((f: any) => f.on).length).toBeGreaterThan(8);
    r.cheat('b', { hands: LOOT.BARREL });
    r.run(2, { b: idle({ mz: 1 }) });
    expect(b.z - 62).toBeGreaterThan(12);
    r.run(STREAM.lasts + 1);
    expect(r.room.state.flows.every((f: any) => !f.on)).toBe(true);
  });
  test('from the deck it is a dive over the rail', () => {
    const { r, p } = atSea(NIX), d = r.room.ship;
    r.cheat('a', { place: [1.4, d.deck, 0.2] });
    r.run(0.2);
    r.step({ a: idle({ buttons: Q, yaw: Math.PI / 2 }) });
    r.run(1.6, { a: idle({ yaw: Math.PI / 2 }) });
    expect(p.frame).toBe(FRAME.WATER);
    expect(p.knack).toBeGreaterThan(0);
  });
  test('a current lets anyone who swims against it be', () => {
    const { r } = atSea(NIX), b = r.join('b', { hero: ROOK });
    r.cheat('a', { water: [60, -1.22, 60] }); r.cheat('b', { water: [60, -1.22, 74] });
    r.step({ a: idle({ buttons: Q, mz: 1 }), b: idle({ mz: 1, yaw: Math.PI }) });
    r.run(3.2, { a: idle({ mz: 1 }), b: idle({ mz: 1, yaw: Math.PI }) });
    expect(b.z).toBeLessThan(70);
  });
});

describe('the spout', () => {
  /** Nix in the water, racing at her side from `off` metres away, who presses again after half a second. */
  const race = (off: number, friend = false) => {
    const w = sea([NIX, ROOK], 40), side = w.f.x - RAIDER.beam - off, b = w.ps[1]; w.r.cheat('a', { water: [side - 6, PLAYER.float, 0] });
    if (friend) w.r.cheat('b', { water: [side - 9, PLAYER.float, 0] });
    const h = (buttons = 0) => ({ a: idle({ yaw: LEFT, aimYaw: LEFT, mz: 1, buttons }), b: idle({ yaw: LEFT, aimYaw: LEFT, mz: 1 }) });
    w.r.step(h(Q)); w.r.run(0.6, h()); w.r.step(h(Q));
    return { w, b, h };
  };
  test('throws Nix from beside her on to her deck, and lays out whoever stands there', () => {
    for (const off of [1, 4, 7]) {
      const { w, h } = race(off); expect(w.told('spout')).toHaveLength(1);
      const m = w.crew.fencers.men[1].p; let high = 0, down = false;
      for (let i = 0; i < 120 && !down; i++) { Object.assign(w.crew.fencers.men[1].p, { x: w.p.frame === FRAME.FOE ? w.p.x + 1 : m.x, z: 0 }); w.r.step(h()); high = Math.max(high, w.p.y); down = w.p.frame === FRAME.FOE && w.p.grounded; }
      expect(down).toBe(true); expect(high).toBeGreaterThan(3); w.r.step();
      expect(w.told('splash')).toMatchObject([{ spout: true }]); expect(w.crew.health(1)).toBeLessThan(1);
    }
  });
  test('goes on standing for a friend, who lands on her deck as well, and is gone after its time', () => {
    const { w, b, h } = race(4, true); expect(w.st.flows.filter((f: any) => f.on === FLOW.SPOUT)).toHaveLength(1);
    let up = false; for (let i = 0; i < 60 * 5 && !(b.frame === FRAME.FOE && b.grounded); i++) { w.r.step({ b: h().b }); up ||= w.r.room.ables.flung(b.slot); }
    expect([up, b.frame]).toEqual([true, FRAME.FOE]);
    w.r.run(SPOUT.lasts); expect(w.st.flows.some((f: any) => f.on === FLOW.SPOUT)).toBe(false); expect(w.r.room.ables.flung(b.slot)).toBe(false);
  });
  test('is one to a burst, and nothing without one', () => {
    const { r, p } = atSea(NIX), told = () => r.sent.filter((m) => m.type === 'able' && m.m.k === 'spout').length; r.cheat('a', { water: [60, PLAYER.float, 60] }); r.run(0.3);
    r.step({ a: idle({ buttons: Q, mz: 1 }) }); r.run(0.6, { a: idle({ mz: 1 }) }); r.step({ a: idle({ buttons: Q, mz: 1 }) }); expect(told()).toBe(1);
    // Down in the sea again with some of the burst left, and long after it.
    for (let i = 0; i < 240; i++) r.step({ a: idle({ mz: 1, buttons: i % 40 === 39 ? Q : 0 }) });
    expect(told()).toBe(1); expect(p.frame).toBe(FRAME.WATER); expect(p.knack).toBe(0);
  });
  test('a hand that presses and the server agree to the last centimetre', () => {
    const { r, p } = atSea(NIX); r.cheat('a', { water: [60, PLAYER.float, 60] }); r.run(0.3);
    const mine = Object.fromEntries(Object.keys(p.toJSON()).map((k) => [k, p[k]])) as any;
    for (let i = 0; i < 160; i++) { const a = idle({ mz: 1, yaw: 0.4, buttons: i === 0 || i === 40 ? Q : 0 }); r.step({ a }); stepPlayer(r.room.ship, mine, a, 1 / 60); }
    expect(p.hook).toBe(1); expect(Math.hypot(mine.x - p.x, mine.y - p.y, mine.z - p.z)).toBeLessThan(0.02);
  });
});
