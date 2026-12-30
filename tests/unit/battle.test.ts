import { describe, expect, it } from 'vitest';
import {
  BAIL, CUTTER, DT, GUN, HULL, LEAK, leakage, MORTAR, SHIPS, STATION, Sea, ballAt, barrel, carry, flightTime, holdHalfWidth, holeFor, holeInReach, inHull, launch, layOf, liftFor, muzzle, pitchFor, rangeOf, reloadOf, rng, shipPose, shipToWorld, stepFlood, sweepShip, traverseOf, worldToShip, wrapAngle, type ShipDef, type Shot,
} from '@dreadmates/shared';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { fight } from './fight.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

const pose0 = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });
const shot0 = (): Shot => ({ id: 1, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });

/** The Cutter as she would be with mortars. */
const MORTARS: ShipDef = { ...CUTTER, cannons: CUTTER.cannons.map((c) => ({ ...c, kind: 'mortar' as const })) };

describe('cannons', () => {
  it('sends the ball where the barrel points, however she rolls, pitches and sails', () => {
    const s = shot0(), p = { x: 0, y: 0, z: 0 }, lie = { traverse: 0, lift: 0 }, tip = { ...p }, back = { ...p };
    for (const roll of [-0.25, 0, 0.2]) for (const pitch of [-0.1, 0.12]) for (const speed of [0, 9]) for (const lift of [GUN.low, 0, 0.1, GUN.high]) for (const turn of [-GUN.traverse, 0, GUN.traverse]) CUTTER.cannons.forEach((c, gun) => {
      const pose = { x: 4, y: 0.5, z: -7, heading: 0.7, pitch, roll };
      launch(CUTTER, pose, gun, turn, lift, speed, s);
      // The barrel as it is drawn: two points along it, carried through the ship's tilt.
      barrel(pose, c, turn, lift, lie);
      const yaw = c.side * Math.PI / 2 + lie.traverse, flat = Math.cos(lie.lift);
      muzzle(CUTTER, c, lie.traverse, p, lie.lift);
      shipToWorld(pose, p.x, p.y, p.z, tip);
      shipToWorld(pose, p.x - Math.sin(yaw) * flat, p.y - Math.sin(lie.lift), p.z - Math.cos(yaw) * flat, back);
      expect(Math.hypot(s.x - tip.x, s.y - tip.y, s.z - tip.z)).toBeLessThan(1e-9);
      // Seen from her own deck, so without the way she gives it.
      const vx = s.vx - Math.sin(pose.heading) * speed, vz = s.vz - Math.cos(pose.heading) * speed;
      expect(Math.hypot(vx, s.vy, vz)).toBeCloseTo(GUN.speed, 9);
      expect(vx / GUN.speed).toBeCloseTo(tip.x - back.x, 9); expect(s.vy / GUN.speed).toBeCloseTo(tip.y - back.y, 9); expect(vz / GUN.speed).toBeCloseTo(tip.z - back.z, 9);
      // And that is where the gunner was looking, whatever the deck was doing.
      expect(s.vy / GUN.speed).toBeCloseTo(Math.sin(lift), 9);
      expect(Math.atan2(vx, vz)).toBeCloseTo(wrapAngle(pose.heading + c.side * Math.PI / 2 + turn), 9);
    });
  });
  it('drops in a shallow arc, and reaches what it is tipped for', () => {
    const s = shot0(), p = { x: 0, y: 0, z: 0 };
    for (const range of [20, 40, 85, 140]) for (const rise of [-1.5, 0, 3]) {
      const lift = liftFor(range, rise);
      launch(CUTTER, pose0(), 0, 0, lift, 0, s);
      ballAt(s, range / Math.hypot(s.vx, s.vz), p);
      expect(p.y - s.y).toBeCloseTo(rise, 6);
      if (range <= 85) expect(Math.abs(lift)).toBeLessThan(0.2);
    }
    launch(CUTTER, pose0(), 0, 0, 0.1, 0, s);
    ballAt(s, carry(0.1, s.y) / Math.hypot(s.vx, s.vz), p);
    expect(p.y).toBeCloseTo(0, 6);
    expect(carry(GUN.high)).toBeGreaterThan(GUN.far - 5);
  });
  it('loads in about 1.3 seconds, and forgives a click that comes a moment early', () => {
    const st = new VoyageState(), pose = pose0(), ours = freshShip(), fired: number[] = [];
    st.ship = new ShipSchema(); st.t = 0; st.storm = 0;
    const b = new Battle(st, CUTTER, (type) => { if (type === 'fire') fired.push(st.t); }, () => {}, rng(1)), sea = new Sea().set(0, 0);
    b.next = Infinity;
    for (let i = 0; i < 60 * 13.5; i++) { st.t += DT; b.fire(0, 0, 0, pose, ours); b.step(ours, pose, sea, DT); }
    expect(fired.length).toBeGreaterThanOrEqual(10); expect(fired.length).toBeLessThanOrEqual(11);
    expect((fired[9] - fired[0]) / 9).toBeCloseTo(GUN.reload, 1);
  });
  it.each(SHIPS)('fires outward from every gun of the $name, clear of her own side', (d) => {
    const s = shot0(), p = { x: 0, y: 0, z: 0 }, q = { ...p };
    d.cannons.forEach((c, gun) => {
      if (c.kind === 'mortar') return; // It turns all the way round, and has tests of its own below.
      for (const roll of [-0.15, 0, 0.15]) for (const turn of [-GUN.traverse, 0, GUN.traverse]) for (const lift of [GUN.low, GUN.high]) {
        const pose = { ...pose0(), roll };
        launch(d, pose, gun, turn, lift, 0, s);
        expect(Math.sign(s.vx)).toBe(c.side);
        for (let a = 0; a < 0.3; a += 0.01) { ballAt(s, a, p); worldToShip(pose, p.x, p.y, p.z, q); expect(inHull(d, q.x, q.y, q.z)).toBe(false); }
      }
      expect(traverseOf(c, c.side * Math.PI / 2)).toBeCloseTo(0, 9);
      expect(d.stations.some((q) => q.id === STATION.CANNON + gun)).toBe(true);
    });
  });
});

describe('mortars, kept for bigger ships', () => {
  it('drops the ball inside the ring, whatever the ship is doing', () => {
    const s = shot0(), p = { x: 0, y: 0, z: 0 };
    for (const roll of [-0.2, 0, 0.2]) for (const range of [MORTAR.near, 40, 90, MORTAR.far]) for (const turn of [-MORTAR.traverse, 0, MORTAR.traverse]) {
      launch(MORTARS, { ...pose0(), heading: 0.7, roll, y: 0.5 }, 0, turn, range, 6, s);
      ballAt(s, flightTime(range, s.y), p);
      expect(p.y).toBeCloseTo(0, 6);
      expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeCloseTo(range, 6);
      expect(pitchFor(rangeOf(pitchFor(range)))).toBeCloseTo(pitchFor(range), 9);
    }
    expect(rangeOf(-2)).toBe(MORTAR.near); expect(rangeOf(2)).toBe(MORTAR.far);
    // Long shots must still arrive before the target is somewhere else entirely.
    expect(flightTime(MORTAR.far)).toBeLessThan(3.6);
  });
  it('fires outward, clear of her own side, and is laid by range and not by tilt', () => {
    const pose = pose0(), s = shot0(), p = { x: 0, y: 0, z: 0 };
    MORTARS.cannons.forEach((c, gun) => {
      for (const turn of [-MORTAR.traverse, 0, MORTAR.traverse]) {
        launch(MORTARS, pose, gun, turn, MORTAR.near, 0, s);
        // Whichever way it is turned, for it turns all the way round.
        expect(Math.cos(Math.atan2(s.vx, s.vz) - pose.heading - c.side * Math.PI / 2 - turn)).toBeCloseTo(1, 9);
        expect(inHull(MORTARS, s.x, s.y, s.z)).toBe(false);
        for (let a = 0; a < 0.3; a += 0.01) { ballAt(s, a, p); expect(inHull(MORTARS, p.x, p.y, p.z)).toBe(false); }
      }
      expect(layOf(c, 0.3)).toBe(rangeOf(0.3)); expect(reloadOf(c)).toBe(MORTAR.reload);
      expect(traverseOf(c, c.side * Math.PI / 2 + 2)).toBeCloseTo(2, 9);
    });
  });
});

describe('a ball in flight', () => {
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
  it('fills faster with more holes, pumps a little out when tight but not a lot, and cannot be saved once she goes', () => {
    const run = (f: number, holes: number, s: number) => { for (let i = 0; i < s * 60; i++) f = stepFlood(f, holes, DT); return f; };
    expect(run(0, 1, 60)).toBeCloseTo(LEAK.rate * 60, 3);
    expect(run(0, 4, 20)).toBeCloseTo(LEAK.rate * 80, 3);
    expect(run(BAIL.tide - 0.01, 0, 60)).toBe(0);
    expect(run(BAIL.tide + 0.01, 0, 60)).toBe(BAIL.tide + 0.01);
    expect(run(1, 0, 20)).toBe(2);
  });
  it('one hole leaves time to act, a full set does not leave long', () => {
    expect(1 / LEAK.rate).toBeGreaterThan(90);
    // Eight holes have worn her timbers too, and that lets it in faster.
    expect(1 / (LEAK.rate * leakage(Array(8).fill({ open: true, size: 1 }), 1 - 8 * HULL.hole))).toBeLessThan(20);
  });
});

describe('the enemy', () => {
  it('keeps up with a ship at full sail', () => {
    for (let i = 0; i < 8; i++) {
      const { st, b, ours } = fight(i, 60, 0, 1);
      if (st.foes[0].is && ours.flood < 1) expect(Math.hypot(b.foes[0].x - ours.x, b.foes[0].z - ours.z)).toBeLessThan(90);
    }
  });

  it('sinks after enough of our shots, and another comes later', () => {
    const st = new VoyageState(), ours = freshShip(), pose = pose0(), sea = new Sea().set(0, 0), log: any[] = [];
    st.ship = new ShipSchema(); st.t = 0; st.storm = 0;
    const b = new Battle(st, CUTTER, (type, m) => log.push([type, m]), () => {}, rng(3));
    ours.anchor = 0; b.holdFire = true;
    let shots = 0, sank = 0;
    b.arrive(ours, 40, Math.PI / 2);
    for (let i = 0; i < 200 * 60; i++) {
      st.t += DT;
      shipPose(CUTTER, ours, 0, sea, pose);
      // Fix her broadside on, so this measures damage and not her sailing.
      if (st.foes[0].is === FOE.SAILING && !sank) { Object.assign(b.foes[0], { x: 40, z: 0, heading: 0, speed: 0 }); if (b.fire(0, 0, liftFor(38, -1), pose, ours)) shots++; }
      b.step(ours, pose, sea, DT);
      if (!sank && st.foes[0].is === FOE.SINKING) sank = shots;
    }
    // One gun, never missing: about 25 seconds of work.
    expect(sank * GUN.reload).toBeGreaterThan(15); expect(sank * GUN.reload).toBeLessThan(32);
    expect(log.filter(([t, m]) => t === 'news' && m === 'foe-sunk')).toHaveLength(1);
    expect(log.filter(([t, m]) => t === 'news' && m === 'foe-sighted').length).toBe(2);
    const p = shipToWorld(pose, 0, 0, 0, { x: 0, y: 0, z: 0 });
    expect(Number.isFinite(p.x)).toBe(true);
  });
});
