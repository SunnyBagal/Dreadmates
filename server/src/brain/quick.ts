import { BTN, EYE, FRAME, GRAPPLE, HERO, HOOK, aimHook, mayAble, noCatch, onShip, shipToWorld, type Catch, type Vec3 } from '@dreadmates/shared';
import type { Brains } from './brains.ts';
import { flat, vec, type Mind } from './mind.ts';

/**
 * The mates' own Q, hero by hero: a quicker way to do what they were about to do. Mates have no ultimates.
 * It goes through the same key and the same rules as a person's.
 */
const eye = vec(), to = vec(), dir: Vec3 = vec(), caught = noCatch();
const seen: Catch = { def: undefined!, pose: undefined!, foes: [], trim: 0, afloat: true, loot: [], swimmers: [], level: () => 0 };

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
