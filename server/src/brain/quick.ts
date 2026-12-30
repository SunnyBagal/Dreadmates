import { BTN, EYE, FRAME, GRAPPLE, HERO, HOOK, RAIDER, STATION, WORK, aimHook, leakage, mayAble, noCatch, onShip, shipToWorld, wrapAngle, type Catch, type Vec3 } from '@dreadmates/shared';
import type { Brains } from './brains.ts';
import { flat, vec, type Mind } from './mind.ts';

/**
 * The mates' own Q, hero by hero: a quicker way to do what they were about to do. Mates have no ultimates.
 * It goes through the same key and the same rules as a person's.
 */
const eye = vec(), to = vec(), dir: Vec3 = vec(), caught = noCatch();
const seen: Catch = { def: undefined!, pose: undefined!, foes: [], trim: 0, afloat: true, loot: [], swimmers: [], level: () => 0 };

/** What a mate does with Q whatever else they are at. True if it took over their hands this step. A friend's body is only looked after, so it keeps its own. */
export function quick(b: Brains, m: Mind): boolean {
  if (m.kept || !mayAble(m.p)) return false;
  return m.p.hero === HERO.TULLY && shut(b, m);
}

/** Tully's oak: how far off a raider's broadside is worth it, how wide of straight out her guns still bear, and seconds before she fires. And with no gun on us, how many seconds from sinking we must be. */
const OAKEN = { far: 80, wide: 0.55, soon: 2, sinking: 60 } as const;
/** The side to shut, 1 or -1: the one whose raider fires soonest, or else the one that leaks most while she is going down. 0 for neither. */
function side(b: Brains): number {
  const { sim, battle, st } = b.world;
  let to = 0, soon: number = OAKEN.soon;
  for (const f of battle.about()) {
    if (f.boarded || flat(f, sim) > OAKEN.far) continue;
    const at = Math.atan2(sim.x - f.x, sim.z - f.z) - f.heading;
    for (let g = 0; g < RAIDER.cannons.length; g++) {
      if (f.guns[g] >= soon || Math.abs(wrapAngle(at - RAIDER.cannons[g].side * Math.PI / 2)) > OAKEN.wide) continue;
      soon = f.guns[g]; to = Math.sin(Math.atan2(f.x - sim.x, f.z - sim.z) - sim.heading) < 0 ? -1 : 1;
    }
  }
  if (to || b.doom > OAKEN.sinking) return to;
  const port = leakage(st.holes, st.hull, -1), starboard = leakage(st.holes, st.hull, 1);
  return port > starboard ? 1 : -1;
}
/** One side of the ship behind oak, from wherever aboard he is. */
function shut(b: Brains, m: Mind): boolean {
  const { p, body } = m, { sim, st, pose } = b.world;
  if (!onShip(p.frame) || p.station === STATION.CLIMB_HULL || sim.flood >= 1 || st.works.some((w) => w.kind === WORK.BULWARK)) return false;
  const to = side(b);
  if (!to) return false;
  body.aim(pose.heading + to * Math.PI / 2, 0, pose.heading);
  return body.press(BTN.ABILITY);
}

/** Could Rook's hook fetch something this far off, by the look of it? Not with a raider near: it might take hold of her instead. */
export const throws = (b: Brains, m: Mind, a: { x: number; z: number }): boolean =>
  m.p.hero === HERO.ROOK && !m.p.load && onShip(m.p.frame) && (mayAble(m.p) || m.towing > b.now) && !b.foe && flat(b.at(m.p, eye), a) < GRAPPLE.reach - 3;
/** Rook throws his hook at something afloat, or at a swimmer, and stands while it comes in. True while he is at it. */
export function haulIn(b: Brains, m: Mind, a: { x: number; y: number; z: number }, item: number, mate: number): boolean {
  const { p, body } = m, { def, sim, pose, sea, st } = b.world;
  if (m.towing > b.now) { body.face(body.input.yaw, -0.2); return true; }
  if (p.y < def.deck - 0.5 || !p.grounded || !throws(b, m, a)) return false;
  shipToWorld(pose, p.x, p.y + EYE, p.z, eye);
  to.x = a.x; to.z = a.z; to.y = sea.height(a.x, a.z) + (mate < 0 ? 0.2 : (a.y ?? 0) + 1.2);
  const dx = to.x - eye.x, dy = to.y - eye.y, dz = to.z - eye.z, far = Math.hypot(dx, dy, dz) || 1, yaw = Math.atan2(dx, dz), pitch = Math.asin(dy / far);
  dir.x = dx / far; dir.y = dy / far; dir.z = dz / far;
  seen.def = def; seen.pose = pose; seen.trim = sim.trim; seen.afloat = sim.flood < 1; seen.loot = st.loot; seen.swimmers = b.folk; seen.level = (x, z) => sea.height(x, z);
  // The hook takes whatever is nearest the crosshair, so he makes sure of what that is.
  if (!aimHook(seen, p, eye, dir, caught) || caught.hook !== HOOK.NONE || caught.item !== item || caught.mate !== mate) return false;
  body.aim(yaw, pitch, pose.heading);
  if (body.facing(yaw - pose.heading, 0.15) && body.press(BTN.ABILITY)) m.towing = b.now + 0.6 + far / 12;
  return true;
}
/** Nix covers a long swim in one burst, once she faces the way she is going. */
export function dash(m: Mind, x: number, z: number): void {
  const { p, body } = m;
  if (p.hero === HERO.NIX && p.frame === FRAME.WATER && !p.load && Math.hypot(x - p.x, z - p.z) > DASH && body.facing(body.toward(x, z), 0.2) && mayAble(p)) body.press(BTN.ABILITY);
}
/** Metres a burst carries her. */
const DASH = 33;
