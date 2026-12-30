import { beforeEach, describe, expect, it } from 'vitest';
import {
  BANKS, BREATH, BTN, CUTTER, DEEP, FACE, FRAME, HOME, HP, ISLANDS, LOAD, LOOT, PIER, PLAYER, ROCKS, STATION, WADE, WRECK, WRECKS,
  groundHeight, hullHalfWidth, hullProfile, isUnder, keelLine, railTop, rng, seaBed, shipToWorld, stepPlayer, waterY, worldToShip, worldY, wreckToWorld,
  type PlayerInput, type PlayerState,
} from '@dreadmates/shared';
import { DT, TestRoom, idle } from './room.ts';

const swimmer = (o: Partial<PlayerState> = {}): PlayerState => ({ frame: FRAME.WATER, x: 500, y: PLAYER.float, z: 500, vx: 0, vy: 0, vz: 0, grounded: false, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...o });
const swim = (p: PlayerState, seconds: number, i: Partial<PlayerInput> = {}): void => { for (let n = 0; n < seconds * 60; n++) stepPlayer(CUTTER, p, idle(i), DT); };
/** Somebody splashing about with no plan: every few steps a new way to go. */
function antics(seed: number): () => PlayerInput {
  const r = rng(seed);
  let left = 0, i = idle();
  return () => {
    if (left-- <= 0) { left = 5 + Math.floor(r() * 50); i = idle({ mx: Math.floor(r() * 3) - 1, mz: r() < 0.75 ? 1 : Math.floor(r() * 3) - 1, yaw: r() * 6.28, pitch: (r() - 0.6) * 2.4, buttons: (r() < 0.25 ? BTN.DIVE : 0) | (r() < 0.25 ? BTN.JUMP : 0) }); }
    return i;
  };
}
/** Places with something to swim against. */
const spots: [string, number, number][] = [
  ['pier', HOME.quay.x, HOME.z], ['under the pier', HOME.quay.x - HOME.side * 6, HOME.z], ['reef', ROCKS[0].x + ROCKS[0].r * 1.5, ROCKS[0].z], ['shore', ISLANDS[1].x, ISLANDS[1].z - ISLANDS[1].r * 1.1],
  ['wreck', WRECKS[0].x, WRECKS[0].z], ['the other wreck', WRECKS[1].x, WRECKS[1].z], ['open sea', 500, 500],
];

describe('swimming under water', () => {
  it('goes down with C or by looking down, comes up with Space, and hangs still in between', () => {
    const p = swimmer();
    swim(p, 3, { buttons: BTN.DIVE });
    expect(p.y).toBeLessThan(-8);
    const at = p.y;
    swim(p, 3);
    expect(Math.abs(p.y - at)).toBeLessThan(1.4);
    swim(p, 6, { buttons: BTN.JUMP });
    expect(p.y).toBeCloseTo(PLAYER.float, 1);
    // A glance at the water while swimming keeps you on top. Looking well down takes you under.
    swim(p, 4, { mz: 1, pitch: -0.45 });
    expect(p.y).toBeCloseTo(PLAYER.float, 1);
    swim(p, 4, { mz: 1, pitch: -0.8 });
    expect(p.y).toBeLessThan(-7); expect(p.z).toBeGreaterThan(520);
  });
  it('is no faster in any direction than on the surface', () => {
    const r = rng(4), p = swimmer({ y: -20 });
    for (let n = 0; n < 200; n++) { swim(p, 0.5, { mx: 1, mz: 1, yaw: r() * 6.28, pitch: (r() - 0.5) * 3, buttons: r() < 0.5 ? BTN.JUMP : BTN.DIVE }); expect(Math.hypot(p.vx, p.vy, p.vz)).toBeLessThan(PLAYER.swim + 0.01); if (p.y > -5 || p.y < -34) p.y = -20; }
  });
  it('breaks the surface softly, however it comes to it', () => {
    for (const i of [{ buttons: BTN.JUMP }, { mz: 1, pitch: 1.2 }, { mz: 1, pitch: 0.4 }]) {
      const p = swimmer({ y: -12 });
      let was = p.vy, jolt = 0, top = -99;
      for (let n = 0; n < 900; n++) { stepPlayer(CUTTER, p, idle(i), DT); jolt = Math.max(jolt, Math.abs(p.vy - was)); was = p.vy; top = Math.max(top, p.y); }
      expect(jolt).toBeLessThan(0.4); expect(top).toBeLessThan(-0.4); expect(p.y).toBeCloseTo(PLAYER.float, 1);
    }
  });
  it('replays to the same answer, and to within a hair from what the server sends', () => {
    for (const [name, x, z] of spots) {
      const go = antics(9), a = swimmer({ x, z, y: Math.max(-6, seaBed(x, z)) }), inputs = Array.from({ length: 1200 }, go);
      let worst = 0;
      // At 150 ms the client is nine steps ahead: it starts again from the server's word, in 32 bits, and does those steps over.
      for (let n = 0; n + 9 < inputs.length; n++) {
        stepPlayer(CUTTER, a, inputs[n], DT);
        if (n % 60) continue;
        const twin = { ...a }, sent = { ...a };
        for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const) sent[k] = Math.fround(sent[k]);
        const b = { ...a };
        for (let m = 1; m <= 9; m++) for (const q of [b, twin, sent]) stepPlayer(CUTTER, q, inputs[n + m], DT);
        expect(twin).toEqual(b);
        worst = Math.max(worst, Math.hypot(sent.x - b.x, sent.y - b.y, sent.z - b.z));
      }
      expect(worst, name).toBeLessThan(0.002);
    }
  });
  it('is never moved more than 10 cm a step beyond its own swimming, and never sinks into the bottom', () => {
    for (const [name, x, z] of spots) for (let seed = 0; seed < 8; seed++) {
      const go = antics(seed * 7 + 1), r = rng(seed), px = x + (r() - 0.5) * 8, pz = z + (r() - 0.5) * 8, p = swimmer({ x: px, z: pz, y: Math.max(-1.3 - r() * 8, seaBed(px, pz)) });
      for (let n = 0; n < 1500; n++) {
        const was = { ...p };
        stepPlayer(CUTTER, p, go(), DT);
        const own = Math.max(Math.hypot(was.vx, was.vy, was.vz), Math.hypot(p.vx, p.vy, p.vz)) * DT + 0.006;
        expect(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) - own, name).toBeLessThan(0.101);
        if (n > 60 && seaBed(p.x, p.z) < WADE.stand) expect(p.y - seaBed(p.x, p.z), `${name} at ${p.x}, ${p.z}`).toBeGreaterThan(-0.35);
        // Ashore the server would have stood them up by now.
        if (groundHeight(p.x, p.z) > WADE.stand) Object.assign(p, swimmer({ x: px, z: pz, y: Math.max(-3, seaBed(px, pz)) }));
      }
    }
  });
  it('passes under a pier and is stopped by its planks, not thrown', () => {
    const b = HOME.piers.boxes[1], p = swimmer({ x: (b.x0 + b.x1) / 2, z: b.z0 - 4 });
    for (let n = 0; n < 60 * 9; n++) { stepPlayer(CUTTER, p, idle({ mz: 1, buttons: n % 30 < 3 ? BTN.JUMP : 0 }), DT); if (p.z > b.z0 && p.z < b.z1) expect(p.y + PLAYER.height).toBeLessThan(PIER.top - PIER.thick + 0.02); }
    expect(p.z).toBeGreaterThan(b.z1);
  });
});

describe('the bottom of the sea', () => {
  it('falls from every beach to the open sea bed without a cliff', () => {
    for (const i of ISLANDS) for (let g = 0; g < 6.28; g += 0.2) {
      let was = groundHeight(i.x + Math.sin(g) * i.r, i.z + Math.cos(g) * i.r);
      for (let far = i.r; far < i.r + 130; far += 0.5) { const h = groundHeight(i.x + Math.sin(g) * far, i.z + Math.cos(g) * far); expect(Math.abs(h - was), `${i.name} ${far}`).toBeLessThan(0.6); was = h; }
      expect(was).toBe(DEEP);
    }
  });
  it('leaves room for a keel over every bank, and lays each wreck level', () => {
    for (const b of BANKS) { expect(b.top).toBeLessThan(-12); for (let g = 0; g < 6; g++) expect(seaBed(b.x + Math.sin(g) * 11, b.z + Math.cos(g) * 11)).toBeCloseTo(b.top, 1); }
  });
  it('carries the waves down only so far, and there is one way back', () => {
    for (let level = -4.4; level <= 4.4; level += 0.4) {
      expect(worldY(-25, level)).toBe(-25); expect(worldY(PLAYER.float, level)).toBeCloseTo(PLAYER.float + level, 6);
      let was = -99;
      for (let y = -15; y < 1; y += 0.05) { const w = worldY(y, level); expect(w).toBeGreaterThan(was); was = w; expect(waterY(w, level)).toBeCloseTo(y, 3); }
    }
  });
});

describe('a wreck', () => {
  const w = WRECKS[0], at = { x: 0, z: 0 };
  const local = (p: PlayerState) => { const s = Math.sin(w.yaw), c = Math.cos(w.yaw), x = p.x - w.x, z = p.z - w.z; return { x: c * x - s * z, z: s * x + c * z }; };
  it('can be swum into where she broke, and out again through the deck', () => {
    wreckToWorld(w, 0, 5, at);
    const p = swimmer({ x: at.x, z: at.z, y: w.y + 0.4 });
    swim(p, 3.2, { mz: 1, yaw: w.yaw + Math.PI });
    expect(local(p).z).toBeLessThan(-4.5); expect(p.y - w.y).toBeLessThan(1);
    swim(p, 1.15, { mz: 1, yaw: w.yaw }); swim(p, 0.8);
    swim(p, 3, { buttons: BTN.JUMP });
    expect(p.y - w.y).toBeGreaterThan(4);
  });
  it('is solid from outside and from in', () => {
    for (const [x, z, yaw] of [[4, -4, -Math.PI / 2], [-4, -4, Math.PI / 2], [0, -10, 0], [0, -5, Math.PI / 2], [0, -5, Math.PI]]) {
      wreckToWorld(w, x, z, at);
      const p = swimmer({ x: at.x, z: at.z, y: w.y + 0.5 }), inside = Math.abs(x) < WRECK.half && z > WRECK.stern;
      swim(p, 4, { mz: 1, yaw: w.yaw + yaw });
      const l = local(p);
      expect(Math.abs(l.x) < WRECK.half && l.z > WRECK.stern).toBe(inside);
    }
  });
});

describe('in the room', () => {
  let r: TestRoom, p: any;
  const dive = (x: number, y: number, z: number) => r.cheat('a', { water: [x, y, z] });
  // A shark comes by chance on a long dive, and has tests of its own.
  beforeEach(() => { r = new TestRoom(); p = r.join('a'); r.cheat('a', { shark: false }); });

  /** How deep inside the hull somebody is, in metres to the nearest way out. */
  const stuck = (): number => {
    const l = worldToShip(r.room.pose, p.x, worldY(p.y, r.room.sea.height(p.x, p.z)), p.z, { x: 0, y: 0, z: 0 });
    if (p.frame !== FRAME.WATER || l.z <= CUTTER.stern || l.z >= CUTTER.bow) return 0;
    const keel = keelLine(CUTTER, l.z), top = railTop(CUTTER, l.z), head = l.y + 1.7;
    return Math.max(0, Math.min(head - keel, hullHalfWidth(CUTTER, l.z) * hullProfile((Math.min(head, top) - keel) / (top - keel)) - Math.abs(l.x)));
  };
  it('lets the ship pass over a swimmer at full speed, on the surface or below, in a calm and in a storm', () => {
    for (const storm of [0, 1]) for (const y of [PLAYER.float, -2.5, -4]) for (const off of [0, 0.8, -2]) {
      r = new TestRoom({ storm }); p = r.join('a');
      r.cheat('a', { at: [0, 0, 0], sail: 1, anchor: 0, speed: 11, pace: 1 });
      dive(off, y, 26);
      let deepest = 0, jump = 0;
      for (let n = 0; n < 60 * 5; n++) {
        const was = { x: p.x, y: p.y, z: p.z, v: Math.hypot(p.vx, p.vy, p.vz) };
        r.step({ a: idle({ buttons: y < -2 && p.y > y ? BTN.DIVE : 0 }) });
        deepest = Math.max(deepest, stuck());
        jump = Math.max(jump, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z));
      }
      expect(jump).toBeLessThan(0.16); expect(deepest, `storm ${storm}, ${y}, ${off}`).toBeLessThan(0.9); expect(stuck()).toBeLessThan(0.05);
    }
  });
  it('swims beneath a ship at anchor from side to side, and is held off her keel from below', () => {
    r.cheat('a', { at: [0, 0, 0], anchor: 1 });
    dive(6, -4.5, 0);
    r.run(4, { a: idle({ mz: 1, yaw: -Math.PI / 2, pitch: 0 }) });
    expect(p.frame).toBe(FRAME.WATER); expect(p.x).toBeLessThan(-4);
    dive(0, -5, 0);
    r.run(4, { a: idle({ buttons: BTN.JUMP }) });
    expect(stuck()).toBeLessThan(0.15);
  });
  it('gives forty seconds of breath, then takes a little health at a time', () => {
    dive(500, -20, 500);
    r.run(BREATH.full - 1);
    expect(isUnder(p)).toBe(true); expect(r.room.state.hp[0]).toBe(HP.full); expect(r.room.state.breath[0]).toBeLessThan(5);
    let was: number = HP.full, t = 0;
    while (r.room.state.hp[0] > 0 && t < 60) { r.step(); t += DT; expect(was - r.room.state.hp[0]).toBeLessThanOrEqual(BREATH.harm); was = r.room.state.hp[0]; }
    expect(t).toBeGreaterThan(18); expect(t).toBeLessThan(24);
    expect(p.station).toBe(STATION.DOWN);
    r.run(HP.down + 0.2);
    expect(p.frame).toBe(FRAME.SHIP); expect(r.room.state.hp[0]).toBe(HP.full); expect(r.room.state.breath[0]).toBe(100);
  });
  it('has it all back after a few seconds with the head out', () => {
    dive(500, -8, 500); r.run(20);
    expect(r.room.state.breath[0]).toBeLessThan(55);
    r.run(BREATH.back + 3, { a: idle({ buttons: BTN.JUMP }) });
    expect(p.y).toBeGreaterThan(FACE); expect(r.room.state.breath[0]).toBe(100);
  });
  it('can bring the chest up from the very bottom on one breath, but only just', () => {
    const c = r.room.haul.chest;
    dive(500, PLAYER.float, 500);
    Object.assign(c, { frame: FRAME.WATER, x: 500, z: 500, y: DEEP, deep: true, by: 0, work: 0 });
    let t = 0;
    while (!p.load && t < 40) { t += DT; const near = p.y < DEEP + 1.5; r.step({ a: near ? idle({ buttons: Math.round(t * 60) % 20 < 4 ? BTN.USE : 0 }) : idle({ buttons: BTN.DIVE }) }); }
    expect(p.load).toBe(LOAD.CHEST); expect(c.deep).toBe(false); expect(t).toBeLessThan(14);
    while (p.y < FACE && t < 60) { t += DT; r.step({ a: idle({ buttons: BTN.JUMP }) }); }
    expect(t).toBeGreaterThan(30); expect(t).toBeLessThan(BREATH.full);
    // Let go, and it goes back down.
    r.step(); r.step({ a: idle({ buttons: BTN.USE }) });
    expect(p.load).toBe(0); expect(c).toMatchObject({ deep: true, y: DEEP });
  });
  it('keeps something in each wreck that a rope from above cannot reach', () => {
    for (const w of WRECKS) {
      const at = wreckToWorld(w, w.find.x, w.find.z, { x: 0, z: 0 }), find = r.room.state.loot.find((a: any) => a.kind && Math.hypot(a.x - at.x, a.z - at.z) < 0.1);
      expect(find).toMatchObject({ kind: LOOT.COFFER, deep: true, frame: FRAME.WATER }); expect(find.y).toBeCloseTo(w.y, 1);
      dive(at.x, PLAYER.float, at.z); r.step();
      expect(r.room.haul.handyFor(p, r.room.pose, r.room.sea).act).not.toBe('haul');
      dive(at.x, w.y + 0.2, at.z); r.step(); r.step({ a: idle({ buttons: BTN.USE }) });
      expect(p.load).toBe(LOAD.COFFER);
      r.cheat('a', { place: [0, CUTTER.deck, 0] });
    }
  });
});

describe('letting go of the hull', () => {
  it.each([1, 2])('deep beside ship %i puts you back in the water, at the same height, not under her deck', (level) => {
    for (const side of [1, -1]) for (const z of [-4.2, -1, 2]) for (const deep of [-1, -1.8, -2.55]) {
      const r = new TestRoom({ level }), p = r.join('a'), st = r.room.state, d = r.room.ship;
      r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0 }); r.step();
      // Hands on her side, as the server leaves someone who has just taken hold.
      p.frame = FRAME.SHIP; p.station = STATION.CLIMB_HULL; p.x = side * hullHalfWidth(d, z); p.y = deep; p.z = z; p.vx = p.vy = p.vz = 0;
      r.step({ a: idle({ mz: -1 }) });
      const w = r.room.pose, was = shipToWorld(w, side * hullHalfWidth(d, z), deep, z, { x: 0, y: 0, z: 0 });
      expect(p.frame).toBe(FRAME.WATER);
      expect(Math.abs(worldY(p.y, r.room.sea.height(p.x, p.z)) - was.y)).toBeLessThan(0.15);
      expect(st.hp[p.slot]).toBe(100);
    }
  });
});
