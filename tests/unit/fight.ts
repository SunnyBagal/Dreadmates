import { CUTTER, DT, RAIDER, ROCKS, Sea, rng, shipPose, stepShip } from '@dreadmates/shared';
import { Battle, freshShip } from '../../server/src/battle.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

const pose0 = () => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });

/** A whole fight without the network: our ship just sails on while the enemy does her worst. */
export function fight(seed: number, seconds: number, storm: number, pace: number, sail = 1) {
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
