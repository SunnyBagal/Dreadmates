import { describe, expect, it } from 'vitest';
import { DT, GUN, HELM_SAIL, SHIPS, Sea, clamp, layFor, rng, shipPose, stepShip, wrapAngle, type ShipDef } from '@dreadmates/shared';
import { Gunner } from '../../client/src/gunner.ts';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { Helmsman } from '../../server/src/pilot.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

/**
 * A gunner on a sailing ship who goes by nothing but the picture: he lays the ring near the diamond, fires, and the shot goes off `lag` seconds later,
 * as it does over a network. Counts whether the ring said it would strike, and whether it did.
 */
export function duel(d: ShipDef, storm: number, seed: number, lag: number, spread: number, shots: number) {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), bo = new Helmsman(), r = rng(seed + 7), said = new Map<number, boolean>(), g = new Gunner();
  const n = { warmHit: 0, warmMiss: 0, coldHit: 0, coldMiss: 0 }, waiting: { at: number; gun: number; world: number; lay: number; warm: boolean }[] = [];
  st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = seed * 40; st.storm = storm; st.foe = 0;
  let next = false;
  const b = new Battle(st, d, (type, m: any) => {
    if (type === 'fire' && m.ship === 0) said.set(m.id, next);
    if (type === 'hit' && said.has(m.id)) { const w = said.get(m.id), h = m.k === 'ship'; if (w) h ? n.warmHit++ : n.warmMiss++; else h ? n.coldHit++ : n.coldMiss++; }
  }, () => {}, rng(seed));
  b.holdFire = true; g.lag = lag;
  Object.assign(ours, { anchor: 0, sail: 1, speed: 6 });
  b.arrive(ours, 120);
  let wait = 0, fired = 0;
  for (let i = 0; i < 400 * 60 && fired < shots; i++) {
    st.t += DT; sea.set(st.t, storm);
    bo.step(d, ours, b.foe, { sail: true, anchor: true }, st.t, DT);
    ours.sail = clamp(ours.sail + (ours.pace > 0.1 ? HELM_SAIL.out : ours.pace < -0.1 ? -HELM_SAIL.in : 0) * DT, 0, 1);
    stepShip(d, ours, st.t, storm, DT); shipPose(d, ours, ours.turn, sea, pose);
    b.foe.flood = 0; st.foe = FOE.SAILING;
    while (waiting.length && waiting[0].at <= st.t) {
      const s = waiting.shift()!;
      next = s.warm; fired++;
      expect(b.fire(s.gun, clamp(wrapAngle(s.world - ours.heading - d.cannons[s.gun].side * Math.PI / 2), -GUN.traverse, GUN.traverse), s.lay, pose, ours)).toBe(true);
    }
    if ((wait -= DT) <= 0) for (const gun of [2, 3]) {
      const foe = { ...b.foe }, side = d.cannons[gun].side * Math.PI / 2;
      g.solve(d, gun, pose, ours.speed, 0, 0, sea, foe);
      const to = Math.atan2(g.leadAt.x - g.from.x, g.leadAt.z - g.from.z), traverse = wrapAngle(to - pose.heading - side) + (r() - 0.5) * spread, lay = layFor(d, Math.max(10, g.leadRange + 3 + (r() - 0.5) * spread * 200));
      if (Math.abs(traverse) > GUN.traverse || g.leadRange > 150) continue;
      g.solve(d, gun, pose, ours.speed, traverse, lay, sea, foe);
      waiting.push({ at: st.t + lag, gun, world: pose.heading + side + traverse, lay, warm: g.strikes });
      wait = 1.5;
      break;
    }
    b.step(ours, pose, sea, DT); b.patchAll();
  }
  return n;
}

describe.each(SHIPS)('the ring on the water: $name', (d) => {
  it.each([[0, 0.05], [1, 0.05], [0, 0.35], [1, 0.35]])('tells the truth about a raider under way (storm %d, %d s of delay)', (storm, lag) => {
    const n = { warmHit: 0, warmMiss: 0, coldHit: 0, coldMiss: 0 };
    for (let seed = 1; seed <= 6; seed++) { const m = duel(d, storm, seed, lag, 0.12, 40); for (const k in n) n[k as keyof typeof n] += m[k as keyof typeof m]; }
    // A warm ring is a promise. Only a third of a second of delay in a storm, with her helm over, may break it now and then.
    expect(n.warmHit / (n.warmHit + n.warmMiss)).toBeGreaterThan(lag < 0.1 ? 0.94 : storm ? 0.85 : 0.94);
    // A cold ring promises nothing: one that only grazes her may still strike.
    expect(n.coldMiss / (n.coldHit + n.coldMiss)).toBeGreaterThan(0.68);
  });
});
