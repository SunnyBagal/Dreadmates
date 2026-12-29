import { describe, expect, it } from 'vitest';
import { BRIG, CUTTER, DT, GUN, HELM_SAIL, ROCKS, Sea, rng, shipPose, stepShip, wrapAngle, type ShipDef } from '@dreadmates/shared';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { Helmsman, MATE } from '../../server/src/pilot.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

const hands = { sail: true, anchor: true };
function voyage(d: ShipDef, seed = 1) {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), bo = new Helmsman();
  st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = seed * 40; st.storm = 0; st.foe = 0;
  const b = new Battle(st, d, () => {}, () => {}, rng(seed));
  b.next = Infinity;
  let doing = 0, rocks = 0;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      st.t += DT; sea.set(st.t, 0);
      doing = bo.step(d, ours, st.foe === FOE.SAILING ? b.foe : undefined, hands, st.t, DT);
      if (ours.pace > 0.1) ours.sail = Math.min(1, ours.sail + HELM_SAIL.out * DT); else if (ours.pace < -0.1) ours.sail = Math.max(0, ours.sail - HELM_SAIL.in * DT);
      stepShip(d, ours, st.t, 0, DT); shipPose(d, ours, ours.turn, sea, pose); b.step(ours, pose, sea, DT); b.patchAll();
      for (const r of ROCKS) if (Math.hypot(ours.x - r.x, ours.z - r.z) < r.r + d.beam + 1.31) rocks++;
      each?.();
    }
    return { doing, rocks };
  };
  return { st, ours, bo, b, run };
}

describe.each([CUTTER, BRIG])('the helmsman on the $name', (d) => {
  it('waits at anchor until told, then hauls it up and sails the way he was shown', () => {
    const v = voyage(d);
    expect(v.run(5).doing).toBe(MATE.WAITING);
    expect(v.ours.anchor).toBe(1);
    v.bo.sail(1.2, false);
    expect(v.run(25).doing).toBe(MATE.SAILING);
    expect(v.ours.speed).toBeGreaterThan(6);
    expect(Math.abs(wrapAngle(v.ours.heading - 1.2))).toBeLessThan(0.05);
    v.bo.stop();
    expect(v.run(20).doing).toBe(MATE.WAITING);
    expect(Math.abs(v.ours.speed)).toBeLessThan(0.4);
  });
  it('never hits a rock, whatever course he is given', () => {
    for (const r of ROCKS) {
      const v = voyage(d);
      // Straight at each rock in turn.
      v.bo.sail(Math.atan2(r.x, r.z), false);
      expect(v.run(Math.hypot(r.x, r.z) / 7 + 12).rocks).toBe(0);
    }
  });
  it('keeps a raider in reach of the guns, and leaves her when told to', () => {
    let bears = 0, all = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const v = voyage(d, seed);
      Object.assign(v.ours, { anchor: 0, sail: 1, speed: 6 });
      v.b.arrive(v.ours, 110, 0.8);
      v.run(25);
      expect(v.run(50, () => {
        const f = v.b.foe, off = Math.abs(wrapAngle(Math.atan2(f.x - v.ours.x, f.z - v.ours.z) - v.ours.heading));
        all++;
        if (Math.abs(off - Math.PI / 2) < GUN.traverse && Math.hypot(f.x - v.ours.x, f.z - v.ours.z) < GUN.far) bears++;
      }).rocks).toBe(0);
      if (seed === 1) { v.bo.sail(2, true); expect(v.run(10).doing).toBe(MATE.SAILING); }
    }
    console.log(d.name, 'guns bear', (bears / all).toFixed(2));
    expect(bears / all).toBeGreaterThan(0.75);
  });
});
