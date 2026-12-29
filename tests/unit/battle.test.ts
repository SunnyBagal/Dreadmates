import { describe, expect, it } from 'vitest';
import {
  CUTTER, DT, GUN, LEAK, RAIDER, ROCKS, SHIPS, STATION, Sea, ballAt, flightTime, holdHalfWidth, holeFor, holeInReach, inHull, launch, pitchFor, rangeOf, rng, shipPose, shipToWorld, stepFlood, stepShip, sweepShip, traverseOf, type Shot,
} from '@dreadmates/shared';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

const pose0 = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
const shot0 = (): Shot => ({ id: 1, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });

/** A whole fight without the network: our ship just sails on while the enemy does her worst. */
function fight(seed: number, seconds: number, storm: number, pace: number, sail = 1) {
  const st = new VoyageState(), ours = freshShip(), pose = pose0(), sea = new Sea(), log: { type: string; m: any }[] = [];
  st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = 0; st.storm = storm; st.foe = 0;
  const b = new Battle(st, CUTTER, (type, m) => log.push({ type, m }), () => {}, rng(seed));
  Object.assign(ours, { anchor: 0, sail, pace, heading: 0.9 });
  b.arrive(ours, 120, ours.heading + 0.8);
  let near = Infinity, sunkAt = 0, rocks = 0;
  for (let i = 0; i < seconds * 60; i++) {
    st.t += DT;
    sea.set(st.t, storm);
    stepShip(CUTTER, ours, st.t, storm, DT);
    shipPose(CUTTER, ours, ours.turn, sea, pose);
    b.step(ours, pose, sea, DT);
    near = Math.min(near, Math.hypot(b.foe.x - ours.x, b.foe.z - ours.z));
    if (st.foe) for (const r of ROCKS) if (Math.hypot(b.foe.x - r.x, b.foe.z - r.z) < r.r + RAIDER.beam + 1.31) rocks++;
    if (!sunkAt && ours.flood >= 1) sunkAt = i / 60;
  }
  return { st, b, ours, log, near, sunkAt, rocks, fired: log.filter((l) => l.type === 'fire').length, hits: log.filter((l) => l.type === 'hit' && l.m.k === 'ship').length };
}

describe('gunnery', () => {
  it('drops the ball inside the ring, whatever the ship is doing', () => {
    const s = shot0(), p = { x: 0, y: 0, z: 0 };
    for (const roll of [-0.2, 0, 0.2]) for (const range of [GUN.near, 40, 90, GUN.far]) for (const turn of [-GUN.traverse, 0, GUN.traverse]) {
      launch(CUTTER, { ...pose0(), heading: 0.7, roll, y: 0.5 }, 0, turn, range, s);
      ballAt(s, flightTime(range, s.y), p);
      expect(p.y).toBeCloseTo(0, 6);
      expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeCloseTo(range, 6);
      expect(pitchFor(rangeOf(pitchFor(range)))).toBeCloseTo(pitchFor(range), 9);
    }
    expect(rangeOf(-2)).toBe(GUN.near); expect(rangeOf(2)).toBe(GUN.far);
    // Long shots must still arrive before the target is somewhere else entirely.
    expect(flightTime(GUN.far)).toBeLessThan(3.6);
  });
  it.each(SHIPS)('fires outward from every gun of the $name, clear of her own side', (d) => {
    const pose = pose0(), s = shot0(), p = { x: 0, y: 0, z: 0 };
    d.cannons.forEach((c, gun) => {
      for (const turn of [-GUN.traverse, 0, GUN.traverse]) {
        launch(d, pose, gun, turn, GUN.near, s);
        expect(Math.sign(s.vx)).toBe(c.side);
        expect(inHull(d, s.x, s.y, s.z)).toBe(false);
        for (let a = 0; a < 0.3; a += 0.01) { ballAt(s, a, p); expect(inHull(d, p.x, p.y, p.z)).toBe(false); }
      }
      expect(traverseOf(c, c.side * Math.PI / 2)).toBeCloseTo(0, 9);
      expect(d.stations.some((q) => q.id === STATION.CANNON + gun)).toBe(true);
    });
  });
  it('never lets a fast ball skip through a hull', () => {
    const pose = { ...pose0(), x: 30, heading: 0.4, roll: 0.1 }, hit = { x: 0, y: 0, z: 0 };
    let hits = 0;
    for (let k = 0; k < 40; k++) {
      const s = { ...shot0(), y: 1.9, z: (k - 20) * 0.2, vx: 60 };
      for (let i = 0; i < 90; i++) if (sweepShip(CUTTER, pose, s, i * DT, (i + 1) * DT, hit) >= 0) { hits++; expect(Math.abs(hit.x)).toBeGreaterThan(1); break; }
    }
    expect(hits).toBe(40);
  });
});

describe.each(SHIPS)('damage: $name', (d) => {
  it('puts every hole on the inside of the hold, within reach', () => {
    for (let z = d.stern; z < d.bow; z += 0.3) for (const x of [-2, 2]) {
      const h = holeFor(d, x, z, 0.5, { x: 0, y: 0, z: 0 });
      expect(Math.sign(h.x)).toBe(Math.sign(x));
      expect(h.z).toBeGreaterThan(d.hold.z0); expect(h.z).toBeLessThan(d.hold.z1);
      // Standing against the side, you can touch it.
      expect(Math.abs(h.x) - (holdHalfWidth(d, h.z, d.hold.floor + 0.25) - 0.3)).toBeLessThan(LEAK.reach - 0.6);
      expect(h.y - d.hold.floor).toBeLessThan(1.2);
      const hole = { ...h, open: true }, beside = (y: number) => holeInReach([hole], { x: h.x - Math.sign(x) * 0.5, y, z: h.z });
      expect(beside(d.hold.floor)).toBe(hole);
      expect(beside(d.deck)).toBeUndefined();
    }
  });
});

describe('flooding', () => {
  it('fills faster with more holes, pumps dry when tight, and cannot be saved once she goes', () => {
    const run = (f: number, holes: number, s: number) => { for (let i = 0; i < s * 60; i++) f = stepFlood(f, holes, DT); return f; };
    expect(run(0, 1, 60)).toBeCloseTo(LEAK.rate * 60, 3);
    expect(run(0, 4, 20)).toBeCloseTo(LEAK.rate * 80, 3);
    expect(run(0.4, 0, 60)).toBe(0);
    expect(run(1, 0, 20)).toBe(2);
  });
  it('one hole leaves time to act, a full set does not leave long', () => {
    expect(1 / LEAK.rate).toBeGreaterThan(90);
    expect(1 / (LEAK.rate * 8)).toBeLessThan(20);
  });
});

describe('the enemy', () => {
  it('keeps up with a ship at full sail', () => {
    for (let i = 0; i < 8; i++) {
      const { st, b, ours } = fight(i, 60, 0, 1);
      if (st.foe && ours.flood < 1) expect(Math.hypot(b.foe.x - ours.x, b.foe.z - ours.z)).toBeLessThan(90);
    }
  });

  it.each([[0, 0, 1], [0, 1, 1], [1, 0.5, 1], [0, 0, 0], [1, 0, 0]])('closes, lies alongside, hits some and misses some, and stays off the rocks (storm %d, pace %d, sail %d)', (storm, pace, sail) => {
    const runs = Array.from({ length: 12 }, (_, i) => fight(i, 100, storm, pace, sail));
    const fired = runs.reduce((s, r) => s + r.fired, 0), hits = runs.reduce((s, r) => s + r.hits, 0);
    expect(fired / 12).toBeGreaterThan(4);
    expect(hits / fired).toBeGreaterThan(0.2); expect(hits / fired).toBeLessThan(0.8);
    // Even with nobody at the pumps there is time to notice, run below and start patching.
    for (const r of runs) if (r.sunkAt) expect(r.sunkAt).toBeGreaterThan(50);
    for (const r of runs) { expect(r.near).toBeLessThan(60); expect(r.rocks).toBe(0); }
  });
  it('sinks after enough of our shots, and another comes later', () => {
    const st = new VoyageState(), ours = freshShip(), pose = pose0(), sea = new Sea().set(0, 0), log: any[] = [];
    st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = 0; st.storm = 0; st.foe = 0;
    const b = new Battle(st, CUTTER, (type, m) => log.push([type, m]), () => {}, rng(3));
    ours.anchor = 0; b.holdFire = true;
    let shots = 0, sank = 0;
    b.arrive(ours, 40, Math.PI / 2);
    for (let i = 0; i < 200 * 60; i++) {
      st.t += DT;
      shipPose(CUTTER, ours, 0, sea, pose);
      // Fix her broadside on, so this measures damage and not her sailing.
      if (st.foe === FOE.SAILING && !sank) { Object.assign(b.foe, { x: 40, z: 0, heading: 0, speed: 0 }); if (i % 60 === 0) { const n = log.length; b.fire(i % 120 ? 0 : 2, 0, 38, pose, ours); if (log.length > n) shots++; } }
      b.step(ours, pose, sea, DT);
      if (!sank && st.foe === FOE.SINKING) sank = shots;
    }
    expect(sank).toBeGreaterThanOrEqual(5); expect(sank).toBeLessThanOrEqual(14);
    expect(log.filter(([t, m]) => t === 'news' && m === 'foe-sunk')).toHaveLength(1);
    expect(log.filter(([t, m]) => t === 'news' && m === 'foe-sighted').length).toBe(2);
    const p = shipToWorld(pose, 0, 0, 0, { x: 0, y: 0, z: 0 });
    expect(Number.isFinite(p.x)).toBe(true);
  });
});
