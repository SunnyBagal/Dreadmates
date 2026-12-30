import { beforeEach, describe, expect, it } from 'vitest';
import { CUTTER, DT, FIRES, FRAME, HP, KEG, LOOT, RAIDER, Sea, groundHeight, rng, type Pose } from '@dreadmates/shared';
import { Battle, freshShip } from '../../server/src/battle.ts';
import { Haul } from '../../server/src/haul.ts';
import { Powder } from '../../server/src/powder.ts';
import { PlayerSchema, ShipSchema, VoyageState } from '../../server/src/schema.ts';
import type { Targets } from '../../server/src/targets.ts';

let st: VoyageState, haul: Haul, battle: Battle, powder: Powder, pose: Pose, sea: Sea, log: { type: string; m: any }[], targets: Targets[];
const pose0 = (): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
const booms = () => log.filter((l) => l.type === 'blast').length;
const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) powder.step(DT); };
const kegs = () => st.loot.filter((a) => a.kind === LOOT.POWDER);
function keg(frame: number, x: number, y: number, z: number) {
  haul.float(LOOT.POWDER, x, z);
  const a = st.loot.filter((o) => o.kind === LOOT.POWDER && !o.deep && o.frame === FRAME.WATER && o.x === x).at(-1)!;
  return Object.assign(a, { frame, y });
}
function crew(slot: number, frame: number, x: number, y: number, z: number): PlayerSchema {
  const p = new PlayerSchema();
  Object.assign(p, { slot, frame, x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 });
  st.players.set(`p${slot}`, p);
  return p;
}

beforeEach(() => {
  st = new VoyageState(); log = []; targets = [];
  Object.assign(st, { t: 0, storm: 0, ship: new ShipSchema() });
  for (let i = 0; i < 4; i++) st.hp.push(HP.full);
  const send = (type: string, m: unknown) => { log.push({ type, m }); };
  pose = pose0(); sea = new Sea().set(10, 0);
  battle = new Battle(st, CUTTER, send, (at) => powder.jolt(at, 1.9), rng(2));
  haul = new Haul(st, CUTTER, send, rng(4));
  for (const a of st.loot) a.kind = LOOT.NONE;
  powder = new Powder({
    st, def: CUTTER, pose, sea, targets, send, foe: (id) => (id === 0 && battle.foes[0].sailing ? { def: RAIDER, pose: battle.foes[0].pose } : undefined),
    holeOurs: (x, z) => battle.breach(x, z), holeFoe: (id) => battle.batter(battle.foes[id]), hurt: (p, by) => { st.hp[p.slot] = Math.max(0, st.hp[p.slot] - by); },
  });
  targets.push(powder); battle.targets = targets;
});

describe('a powder keg', () => {
  it('is hit by a ball that touches it, and by nothing that passes wide, over or short', () => {
    keg(FRAME.LAND, 100, 0, 0);
    const shot = (y: number, z: number, x1 = 110) => powder.sweep({ x: 90, y, z }, { x: x1, y, z }, 0.05);
    expect(shot(0.4, 0)!.along).toBeCloseTo((10 - KEG.r - 0.05) / 20, 3);
    expect(shot(0.4, 1)).toBeUndefined(); expect(shot(1.6, 0)).toBeUndefined(); expect(shot(0.4, 0, 98)).toBeUndefined();
    expect(powder.sweep({ x: 110, y: 0.4, z: 0 }, { x: 120, y: 0.4, z: 0 }, 0.05)).toBeUndefined();
  });

  it('goes up when struck, hurting those near by how near they are, and nobody far off', () => {
    const a = keg(FRAME.LAND, 100, 0, 0), by = crew(0, FRAME.LAND, 101, 0, 0), off = crew(1, FRAME.LAND, 104.5, 0, 0), clear = crew(2, FRAME.LAND, 108, 0, 0);
    powder.strike(st.loot.indexOf(a), 35); run(0.1);
    expect(booms()).toBe(0); // A blade does not do it.
    powder.strike(st.loot.indexOf(a), 50);
    run(0.1);
    expect(booms()).toBe(1); expect(a.kind).toBe(LOOT.NONE);
    expect(st.hp[0]).toBeLessThan(30); expect(st.hp[1]).toBeLessThan(HP.full); expect(st.hp[1]).toBeGreaterThan(40); expect(st.hp[2]).toBe(HP.full);
    expect(by.vx).toBeGreaterThan(0); expect(Math.hypot(by.vx, by.vz)).toBeLessThanOrEqual(KEG.throw + 1e-6); expect(off.vx).toBeGreaterThan(0); expect(clear.vx).toBe(0);
  });

  it('sets off the others beside it a moment later, and spares one well away', () => {
    const a = keg(FRAME.LAND, 100, 0, 0); keg(FRAME.LAND, 103, 0, 0); keg(FRAME.LAND, 107, 0, 0); keg(FRAME.LAND, 130, 0, 0);
    powder.strike(st.loot.indexOf(a), 50);
    run(0.05); expect(booms()).toBe(1);
    run(1.5); expect(booms()).toBe(3); expect(kegs()).toHaveLength(1);
  });

  it('burns for a moment on a fire, so there is time to run, and is safe a step away from one', () => {
    const f = FIRES[0], a = keg(FRAME.LAND, f.x + 0.5, groundHeight(f.x, f.z), f.z), b = keg(FRAME.LAND, f.x + 9, groundHeight(f.x, f.z), f.z);
    run(KEG.fuse * 0.6);
    expect(booms()).toBe(0); expect(a.work).toBeGreaterThan(0.4); expect(b.work).toBe(0);
    run(KEG.fuse * 0.6);
    expect(booms()).toBe(1); expect(b.kind).toBe(LOOT.POWDER);
  });

  it('blows up in the arms of whoever carries it', () => {
    const p = crew(0, FRAME.LAND, 100, 0, 0), a = keg(FRAME.LAND, 100, 0, 0);
    a.by = 1; p.load = LOOT.POWDER;
    expect(powder.sweep({ x: 90, y: 1.1, z: 0.4 }, { x: 110, y: 1.1, z: 0.4 }, 0.05)!.id).toBe(st.loot.indexOf(a));
    powder.strike(st.loot.indexOf(a), 50); run(0.1);
    expect(p.load).toBe(0); expect(st.hp[0]).toBeLessThan(35);
  });

  it('holes our ship from the deck or from alongside, and not from across the water', () => {
    const at = (frame: number, x: number, y: number) => { battle.patchAll(); const a = keg(frame, x, y, 1); powder.strike(st.loot.indexOf(a), 50); run(0.1); return battle.openHoles; };
    expect(at(FRAME.SHIP, 1, CUTTER.deck)).toBe(KEG.holes);
    expect(at(FRAME.WATER, CUTTER.beam + 1.5, 0)).toBe(KEG.holes);
    expect(at(FRAME.WATER, CUTTER.beam + 9, 0)).toBe(0);
  });

  it('floated against a raider, does her more harm than several cannonballs, but only while it is beside her', () => {
    battle.arrive(freshShip(), 100, 0);
    Object.assign(battle.foes[0].pose, pose0(), { x: 60, z: 60 });
    const a = keg(FRAME.WATER, 85, 0, 60); powder.strike(st.loot.indexOf(a), 50); run(0.1);
    expect(battle.foes[0].flood).toBe(0);
    const b = keg(FRAME.WATER, 60 + RAIDER.beam + 1.5, 0, 60); powder.strike(st.loot.indexOf(b), 50); run(0.1);
    expect(battle.foes[0].flood).toBeGreaterThan(0.35); expect(battle.foes[0].flood).toBeLessThan(1);
  });

  it('is set off by our own cannonball, and by one that comes aboard close to it', () => {
    const ours = freshShip();
    Object.assign(ours, { x: 0, z: 0, anchor: 1 });
    // Fire off the side and put a keg where the ball passes.
    battle.next = Infinity;
    battle.fire(0, 0, 40, pose, ours);
    const s = log.find((l) => l.type === 'fire')!.m, t = 0.25;
    keg(FRAME.LAND, s.x + s.vx * t, s.y + s.vy * t - 10 * t * t - 0.4, s.z + s.vz * t);
    for (let i = 0; i < 60; i++) { battle.step(ours, pose, sea, DT); powder.step(DT); }
    expect(booms()).toBe(1);
    const a = keg(FRAME.SHIP, 1.2, CUTTER.deck, 1);
    powder.jolt({ x: 2.2, y: CUTTER.deck, z: 3.5 }, 1.9); run(0.1); expect(a.kind).toBe(LOOT.POWDER);
    powder.jolt({ x: 2.2, y: CUTTER.deck, z: 1.5 }, 1.9); run(0.1); expect(a.kind).toBe(LOOT.NONE);
  });

  it('hurts whatever else is on the list, once', () => {
    let struck = 0;
    targets.push({ sweep: (from, _to, r) => (Math.hypot(from.x - 102, from.z) < r ? { id: 7, along: 0 } : undefined), strike: (id, damage) => { expect(id).toBe(7); expect(damage).toBeGreaterThan(50); struck++; } });
    const a = keg(FRAME.LAND, 100, 0, 0); powder.strike(st.loot.indexOf(a), 50); run(0.1);
    expect(struck).toBe(1);
  });

  it('is left alone while buried', () => {
    const a = keg(FRAME.LAND, 100, 0, 0); a.deep = true;
    expect(powder.sweep({ x: 90, y: 0.4, z: 0 }, { x: 110, y: 0.4, z: 0 }, 0.1)).toBeUndefined();
    powder.jolt({ x: 100, y: 0.4, z: 0 }, 2); run(0.2); expect(booms()).toBe(0);
  });
});
