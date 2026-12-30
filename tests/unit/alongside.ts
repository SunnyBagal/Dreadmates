// Told to fight, how long does Bo hold us close enough to a raider to leap across, and what does it cost us?
// `[TEAM=1,4] [OTHERS=2] node tests/unit/alongside.ts [seeds] [ship 1|2] [storm] [seconds] [idle|leap]`. With `leap` the owner goes to the rail and jumps when he can.
import { BO, BTN, DT, FRAME, ORDER, RAIDER, hullHalfWidth, rng, shipToWorld, worldToShip, type Pose, type ShipDef } from '@dreadmates/shared';
import type { Sim } from '../../server/src/battle.ts';
import { TestRoom, idle } from './room.ts';

/** A leap anybody makes from the rail, metres from hull to hull, and how fast the two may slide past each other meanwhile. */
const LEAP = { gap: 2.5, slide: 2 } as const;
const at = { x: 0, y: 0, z: 0 }, l = { x: 0, y: 0, z: 0 };
/** The least water between the two hulls along the length you can run up in, and where on our side that is. */
export function gapOf(d: ShipDef, ours: Pose, hers: Pose, out = { gap: 99, x: 0, z: 0 }): typeof out {
  out.gap = 99;
  for (let z = d.stern + 1.5; z < d.bow - 2.5; z += 0.5) for (const side of [1, -1]) {
    const x = side * hullHalfWidth(d, z); shipToWorld(ours, x, d.deck, z, at); worldToShip(hers, at.x, at.y, at.z, l);
    if (l.z < RAIDER.stern + 0.5 || l.z > RAIDER.bow - 1.5) continue;
    const gap = Math.max(0, Math.abs(l.x) - hullHalfWidth(RAIDER, l.z));
    if (gap < out.gap) { out.gap = gap; out.x = x; out.z = z; }
  }
  return out;
}
/** How fast we slide along or away from her as someone on her deck sees it, her own turning counted. */
function drift(s: Sim, f: Sim): number {
  const sin = Math.sin(f.heading), cos = Math.cos(f.heading), dx = s.x - f.x, dz = s.z - f.z, vx = Math.sin(s.heading) * s.speed - sin * f.speed - f.turn * dz, vz = Math.cos(s.heading) * s.speed - cos * f.speed + f.turn * dx;
  return Math.hypot(vx, vz);
}
export interface Closing { /** Seconds she could be leapt to, in all and at one stretch, and when first. */ close: number; spell: number; first: number; /** Seconds until we sank, or 0. */ sunk: number; hits: number; hull: number; crew: number; /** Seconds until somebody stood on her deck, or 0. */ over: number; taken: number; /** Seconds until she sank, or 0, and the water in her at the end. */ lost: number; water: number; /** Mean turning while close, radians a second. */ spin: number }
export function alongside(seed: number, level = 1, storm = 0, limit = 120, options: { team?: number[]; leap?: boolean; /** Seconds of it that will do: the fight is not watched any further. */ enough?: number; /** What the hired mates are told instead of fighting. */ others?: number } = {}): Closing {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, level, storm, mates: 1 }), room = r.room, d = room.ship, a = r.join('a', { hero: 3, team: options.team });
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, foe: { far: 190, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI } });
    r.step(); room.brains.order(a, ORDER.FIGHT, -1);
    if (options.others) for (const m of room.brains.minds) if (m.p.slot !== BO) room.brains.order(a, options.others, m.p.slot);
    const o: Closing = { close: 0, spell: 0, first: 0, sunk: 0, hits: 0, hull: 1, crew: 0, over: 0, taken: 0, lost: 0, water: 0, spin: 0 }, g = { gap: 99, x: 0, z: 0 };
    let run = 0;
    for (let i = 0; i < limit * 60; i++) {
      const s = room.sim, f = room.battle.foes[0], slide = drift(s, f);
      gapOf(d, room.pose, room.battle.foes[0].pose, g);
      const near = g.gap < LEAP.gap && slide < LEAP.slide, input = idle();
      if (options.leap && a.frame === FRAME.SHIP && g.gap < 12) {
        // Two steps back from the rail, then a run at it.
        const side = Math.sign(g.x), z = Math.max(d.stern + 4.3, Math.min(4, g.z)), back = side * (d.beam - 2);
        if (near && Math.abs(a.x - back) < 1.5 || a.vx * side > 3) { input.yaw = side * Math.PI / 2; input.mz = 1; if (hullHalfWidth(d, a.z) - Math.abs(a.x) < 1.1) input.buttons = BTN.JUMP; }
        else { const dx = back - a.x, dz = z - a.z; if (Math.hypot(dx, dz) > 0.3) { input.yaw = Math.atan2(dx, dz); input.mz = 1; } }
      }
      if (options.leap && a.frame === FRAME.WATER) { const w = room.battle.foes[0].pose; input.yaw = Math.atan2(w.x - a.x, w.z - a.z); input.mz = 1; }
      r.step({ a: input });
      if (process.env.TRACE && i % 120 === 0) console.log((i / 60).toFixed(0).padStart(4), 'do', room.state.mate, 'far', Math.hypot(f.x - s.x, f.z - s.z).toFixed(0).padStart(3), 'gap', g.gap.toFixed(1), 'slide', slide.toFixed(1), 'v', s.speed.toFixed(1), f.speed.toFixed(1), 'pace', s.pace.toFixed(2), f.pace.toFixed(2), 'turn', s.turn.toFixed(2), f.turn.toFixed(2), 'flood', s.flood.toFixed(2), 'hull', room.state.hull.toFixed(2), 'men', room.state.foes[0].men & 7, 'me', a.frame, a.station, 'bo', room.brains.minds[0].job?.name);
      if (s.flood >= 1) { o.sunk = i / 60; break; }
      if (a.frame === FRAME.FOE && !a.station && !o.over) o.over = i / 60;
      if (room.state.foes[0].is !== 1) { if (room.state.foes[0].is === 3) o.taken = i / 60; else o.lost = i / 60; break; }
      if (near) { o.close += DT; o.spin += Math.abs(s.turn) * DT; run += DT; o.first ||= i / 60; o.spell = Math.max(o.spell, run); if (o.close >= (options.enough ?? Infinity)) break; } else run = 0;
    }
    o.water = room.battle.foes[0].flood; o.spin /= o.close || 1; o.hull = room.state.hull; o.crew = [1, 2, 4].filter((b) => !(room.state.foes[0].men & b)).length;
    for (const { type, m } of r.sent) if (type === 'hit' && m.k === 'ship' && !m.ship) o.hits++;
    return o;
  } finally { Math.random = real; }
}
if (process.argv[1]?.endsWith('alongside.ts')) {
  const seeds = Number(process.argv[2] ?? 12), level = Number(process.argv[3] ?? 1), storm = Number(process.argv[4] ?? 0), limit = Number(process.argv[5] ?? 120), one = Number(process.env.SEED ?? 0);
  const all = Array.from({ length: one ? 1 : seeds }, (_, i) => alongside(one || i + 1, level, storm, limit, { team: process.env.TEAM?.split(',').map(Number), leap: process.argv[6] === 'leap', others: Number(process.env.OTHERS ?? 0) }));
  const mean = (f: (c: Closing) => number, of = all): string => (of.reduce((s, c) => s + f(c), 0) / Math.max(1, of.length)).toFixed(1);
  console.log(`ship ${level} storm ${storm} team ${process.env.TEAM ?? '-'}: 15 s or more ${all.filter((c) => c.close >= 15).length}/${all.length}, at one stretch ${all.filter((c) => c.spell >= 15).length}; close ${mean((c) => c.close)} s, from ${mean((c) => c.first, all.filter((c) => c.first))} s; spin ${mean((c) => c.spin * 57)} deg/s; we sank ${all.filter((c) => c.sunk).length} (at ${mean((c) => c.sunk, all.filter((c) => c.sunk))} s), hits ${mean((c) => c.hits)}, hull ${mean((c) => c.hull * 100)}%; her crew down ${mean((c) => c.crew)}; she sank ${all.filter((c) => c.lost).length}, water in her ${mean((c) => c.water * 100)}%; over ${all.filter((c) => c.over).length} at ${mean((c) => c.over, all.filter((c) => c.over))} s, taken ${all.filter((c) => c.taken).length} | ${all.map((c) => c.close.toFixed(0)).join(' ')}`);
  process.exit(0);
}
