import { describe, expect, it } from 'vitest';
import { CUTTER, DT, HAVEN, HELM_SAIL, HOME, ISLANDS, ROCKS, SHIPS, Sea, berthOf, inHaven, inland, rng, shipPose, stepShip } from '@dreadmates/shared';
import { Battle, FOE, RAID, freshShip } from '../../server/src/battle.ts';
import { Helmsman, MATE } from '../../server/src/pilot.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

const hands = { sail: true, anchor: true };

describe.each(SHIPS)('Bo brings the $name in', (d) => {
  it.each(ISLANDS.flatMap((from) => ISLANDS.filter((to) => to !== from).map((to) => ({ a: from.name, b: to.name, from, to }))))('from $a to $b, without touching anything', ({ from, to }) => {
    for (const storm of [0, 1]) {
      const s = { ...freshShip(), ...berthOf(from, d.beam) }, bo = new Helmsman(), b = berthOf(to, d.beam);
      bo.go(to, false);
      let took = 0, near = Infinity, doing = 0, jump = 0, ground = -99;
      for (let i = 0; i < 200 * 60 && !took; i++) {
        const { x, z } = s;
        doing = bo.step(d, s, undefined, hands, 300 + i * DT, DT);
        if (s.anchor < 0.6) { if (s.pace > 0.1) s.sail = Math.min(1, s.sail + HELM_SAIL.out * DT); else if (s.pace < -0.1) s.sail = Math.max(0, s.sail - HELM_SAIL.in * DT); }
        stepShip(d, s, 300 + i * DT, storm, DT);
        jump = Math.max(jump, Math.hypot(s.x - x, s.z - z));
        for (const r of ROCKS) near = Math.min(near, Math.hypot(s.x - r.x, s.z - r.z) - r.r);
        // Away from either berth she never goes near an island's shallows.
        if (Math.hypot(s.x - b.x, s.z - b.z) > 60 && i > 1800) for (const k of ISLANDS) ground = Math.max(ground, inland(k, s.x, s.z));
        if (doing === MATE.WAITING) took = i / 60;
      }
      expect(took, 'never arrived').toBeGreaterThan(0);
      // Cinderhorn and Penny Cay lie further apart than any two islands did before.
      expect(took).toBeLessThan(Math.hypot(from.x - to.x, from.z - to.z) > 1100 ? 170 : 150);
      expect(Math.hypot(s.x - b.x, s.z - b.z)).toBeLessThan(0.1);
      expect(Math.abs(Math.sin(s.heading))).toBeLessThan(0.02);
      expect(s.anchor).toBe(1);
      expect(near).toBeGreaterThan(d.beam + 1.31);
      expect(ground).toBeLessThan(-9);
      expect(jump).toBeLessThan(0.3);
    }
  });
});

describe('raiders and islands', () => {
  it('let nobody off who only sails past one, and turn away once we have put in there', () => {
    const st = new VoyageState(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), log: any[] = [];
    st.ship = new ShipSchema(); st.t = 50; st.storm = 0;
    const b = new Battle(st, CUTTER, (type, m) => log.push([type, m]), () => {}, rng(3)), ours = { ...freshShip(), ...berthOf(HOME, CUTTER.beam), anchor: 0, speed: 5 };
    const run = (seconds: number, way: number) => { for (let i = 0; i < seconds * 60; i++) { st.t += DT; ours.speed = way; sea.set(st.t, 0); b.step(ours, pose, sea, DT); } };
    b.haven = true; b.arrive(ours, 130, 1); run(10, 5);
    expect(b.spared).toBe(false); expect(log.some(([t, m]) => t === 'news' && m === 'foe-leaves')).toBe(false);
    run(RAID.berth + 1, 0); expect(b.spared).toBe(true); expect(log.filter(([t, m]) => t === 'news' && m === 'foe-leaves')).toHaveLength(1);
    // At anchor there is nothing to wait for.
    run(1, 5); expect(b.spared).toBe(false); ours.anchor = 1; run(0.1, 0); expect(b.spared).toBe(true);
  });
  it('leave a ship in harbour alone, keep out of its waters, and are gone', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const st = new VoyageState(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), log: any[] = [];
      st.ship = new ShipSchema(); st.t = seed * 50; st.storm = 0;
      const b = new Battle(st, CUTTER, (type, m) => log.push([type, m]), () => {}, rng(seed)), ours = { ...freshShip(), ...berthOf(HOME, CUTTER.beam) };
      b.haven = true;
      b.arrive(ours, 130, seed);
      let inside = 0, i = 0;
      for (; i < 120 * 60 && st.foes[0].is !== FOE.NONE; i++) {
        st.t += DT; sea.set(st.t, 0); shipPose(CUTTER, ours, 0, sea, pose);
        b.step(ours, pose, sea, DT);
        inside = Math.max(inside, HOME.r + HAVEN - Math.hypot(b.foes[0].x - HOME.x, b.foes[0].z - HOME.z));
      }
      expect(st.foes[0].is).toBe(FOE.NONE);
      expect(i / 60).toBeLessThan(60);
      expect(inside).toBeLessThan(5);
      expect(log.filter(([t]) => t === 'fire')).toHaveLength(0);
      expect(log.filter(([t, m]) => t === 'news' && m === 'foe-leaves')).toHaveLength(1);
      // And none comes looking while we stay there.
      b.next = 1; ours.anchor = 0;
      for (let k = 0; k < 20 * 60; k++) b.step(ours, pose, sea, DT);
      expect(st.foes[0].is).toBe(FOE.NONE);
    }
  });
  it('never arrive on top of an island', () => {
    const st = new VoyageState();
    st.ship = new ShipSchema(); st.t = 0; st.storm = 0;
    const b = new Battle(st, CUTTER, () => {}, () => {}, rng(2)), r = rng(9);
    for (let i = 0; i < 400; i++) {
      const ours = { ...freshShip(), x: -900 + r() * 1000, z: -950 + r() * 1000 };
      if (Math.hypot(ours.x, ours.z) > 900) continue;
      b.arrive(ours);
      expect(inHaven(b.foes[0].x, b.foes[0].z)).toBe(false);
    }
  });
});
