import { describe, expect, it } from 'vitest';
import { DT, GUN, HELM_SAIL, SHIPS, Sea, rng, shipPose, stepShip, type ShipDef } from '@dreadmates/shared';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { solve } from '../../server/src/mate.ts';
import { Helmsman } from '../../server/src/pilot.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

/** One player at the guns while Bo steers. At `shaky` 1 they hit a bit under half the time, at a half about three times in four, and they are not quite as fast as the gun. Gives the seconds from their first shot to her sinking. */
function duel(d: ShipDef, seed: number, storm: number, shaky: number): number {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), bo = new Helmsman(), r = rng(seed + 99), lay = { traverse: 0, lift: 0, range: 0 };
  st.ship = new ShipSchema(); st.t = seed * 40; st.storm = storm;
  const b = new Battle(st, d, () => {}, () => {}, rng(seed)), shake = () => r() + r() + r() - 1.5;
  Object.assign(ours, { anchor: 0, sail: 1, speed: 6 });
  b.arrive(ours, 210);
  let begun = 0, wait = 0;
  for (let i = 0; i < 200 * 60; i++) {
    st.t += DT; sea.set(st.t, storm);
    bo.step(d, ours, b.foes[0], { sail: true, anchor: true }, st.t, DT);
    if (ours.pace > 0.1) ours.sail = Math.min(1, ours.sail + HELM_SAIL.out * DT); else if (ours.pace < -0.1) ours.sail = Math.max(0, ours.sail - HELM_SAIL.in * DT);
    stepShip(d, ours, st.t, storm, DT); shipPose(d, ours, ours.turn, sea, pose);
    if ((wait -= DT) <= 0) for (const g of d.cannons.length > 2 ? [2, 3] : [0, 1]) {
      const f = b.foes[0], a = solve(d, pose, g, ours.speed, b.foes[0].pose.x, b.foes[0].pose.z, b.foes[0].pose.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay);
      if (a.range > 90 || Math.abs(a.traverse) > GUN.traverse || !b.fire(g, a.traverse + shake() * 0.16 * shaky, a.lift + shake() * 0.06 * shaky, pose, ours)) continue;
      wait = 1.5; begun ||= i / 60;
      break;
    }
    b.step(ours, pose, sea, DT); b.patchAll();
    if (st.foes[0].is === FOE.SINKING) return i / 60 - begun;
  }
  return Infinity;
}

describe.each(SHIPS)('$name', (d) => {
  it.each([[0, 1], [1, 1], [0, 0.5], [1, 0.5]])('with nobody aboard her to mend, a fight for one player lasts about a minute (storm %d, hands that shake %d)', (storm, shaky) => {
    const last = Array.from({ length: 11 }, (_, i) => duel(d, i, storm, shaky)).sort((a, b) => a - b);
    expect(last[5]).toBeGreaterThan(30); expect(last[5]).toBeLessThan(60);
    expect(last[1]).toBeGreaterThan(22); expect(last[9]).toBeLessThan(90);
  });
});
