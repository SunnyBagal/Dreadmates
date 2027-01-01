import { ACT, BLOWS_ON, BOON, BTN, EYE, FOE_MEN, FRAME, GRAPPLE, GUARD, HEART, HERO, HOOK, HP, BOMB, IRON, PLIGHT, RAIDER, STATION, STICKY, WORK, aimHook, bursting, flyBall, groundHeight, hullHalfWidth, leakage, lob, lobbed, mayAble, noCatch, onShip, sees, shipToWorld, worldToShip, wrapAngle, type Catch, type Pose, type Vec3 } from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import type { Brains } from './brains.ts';
import { flat, vec, type Mind } from './mind.ts';

/**
 * The mates' own Q, hero by hero: a quicker way to do what they were about to do. An ultimate they call only when somebody tells them to: see `powers.ts`.
 * It goes through the same key and the same rules as a person's.
 */
const eye = vec(), to = vec(), dir: Vec3 = vec(), caught = noCatch();
const seen: Catch = { def: undefined!, pose: undefined!, foes: [], trim: 0, afloat: true, loot: [], swimmers: [], level: () => 0 };

/** What a mate does with Q whatever else they are at. True if it took over their hands this step. A friend's body is only looked after, so it keeps its own. */
export function quick(b: Brains, m: Mind): boolean {
  if (m.kept || !mayAble(m.p)) return false;
  const use = QUICK[m.p.hero];
  return use !== undefined && use(b, m);
}

/** Tully's oak: how far off a raider's broadside is worth it, how wide of straight out her guns still bear, and seconds before she fires. And with no gun on us, how many seconds from sinking we must be. */
const OAKEN = { far: 80, wide: 0.55, soon: 2, sinking: 60 } as const;
/** Is that side behind oak or wind already? One of them there is enough. */
const covered = (b: Brains, to: number): boolean => b.world.st.works.some((w) => onShip(w.frame) && w.yaw === to && (w.kind === WORK.BULWARK || (w.kind === WORK.WIND && w.n === BLOWS_ON.WALL)));
/** The side, 1 or -1, on which a raider fires soonest, or 0 if no gun is about to. */
export function sideOf(b: Brains): number {
  const { sim, battle } = b.world;
  let to = 0, soon: number = OAKEN.soon;
  for (const f of battle.about()) {
    if (f.boarded || flat(f, sim) > OAKEN.far) continue;
    const at = Math.atan2(sim.x - f.x, sim.z - f.z) - f.heading;
    for (let g = 0; g < RAIDER.cannons.length; g++) {
      if (f.guns[g] >= soon || Math.abs(wrapAngle(at - RAIDER.cannons[g].side * Math.PI / 2)) > OAKEN.wide) continue;
      soon = f.guns[g]; to = Math.sin(Math.atan2(f.x - sim.x, f.z - sim.z) - sim.heading) < 0 ? -1 : 1;
    }
  }
  return to && !covered(b, to) ? to : 0;
}
/** The side to shut: where the shot is coming from, or else the one that leaks most while she is going down. */
function side(b: Brains): number {
  const { st } = b.world, to = sideOf(b);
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

/** Gale's wall of wind, on the side a raider is about to fire from. It stands where she faces, so she turns to it first. */
function wall(b: Brains, m: Mind): boolean {
  const { p, body } = m, { sim, st } = b.world;
  if (!onShip(p.frame) || sim.flood >= 1 || st.works.some((w) => w.kind === WORK.WIND)) return false;
  const to = sideOf(b);
  if (!to) return false;
  body.face(to * Math.PI / 2);
  if (body.facing(to * Math.PI / 2, 0.5)) body.press(BTN.ABILITY);
  return true;
}

/** Silk leaves a double when somebody has just hurt them and less than half their health is left. The second waits until they can be seen again. */
function straw(b: Brains, m: Mind): boolean {
  const { p, body } = m;
  return b.world.st.hp[p.slot] < HP.full / 2 && m.hurt < HURT && !(b.world.st.boons[p.slot] & BOON.UNSEEN) && p.frame !== FRAME.WATER && p.grounded && p.station === STATION.NONE && !p.load && body.press(BTN.ABILITY);
}
/** Seconds after a wound in which whoever did it is still about. */
const HURT = 3;
/** Unseen, and with nothing to gain by a shot or a cut, which would show them at once. */
export const hiding = (b: Brains, m: Mind): boolean => m.p.hero === HERO.SILK && m.p.station === STATION.NONE && (b.world.st.boons[m.p.slot] & BOON.UNSEEN) !== 0;

/** Saffron sets her pot down by anybody close who is hurt, herself among them. */
function pot(b: Brains, m: Mind): boolean {
  const { p, body } = m, { hp } = b.world.st;
  if (p.frame === FRAME.WATER || !p.grounded || p.station !== STATION.NONE || p.load) return false;
  let who: typeof p | undefined, least: number = POTS.below;
  for (const o of b.folk) if (o.frame === p.frame && hp[o.slot] > 0 && hp[o.slot] < least && Math.abs(o.y - p.y) < 1.2 && flat(o, p) < POTS.near) { least = hp[o.slot]; who = o; }
  if (!who) return false;
  // It goes down a step in front of her, so she faces whom it is for.
  const yaw = who === p ? body.input.yaw : body.toward(who.x, who.z);
  body.face(yaw, -0.3);
  if (body.facing(yaw, 0.4)) body.press(BTN.ABILITY);
  return true;
}
/** Below what health, and how near. */
const POTS = { below: 60, near: 4 } as const;

/** How far off Juno trusts her arm, and how near a friend a guardian must be. */
const WOO = { far: 34, by: 5 } as const;
/** Juno throws her heart at the nearest raider who has a mate beside him to turn on, a little ahead of a ship under way, or at a guardian that is on one of us and has another near. */
export function woo(b: Brains, m: Mind): boolean {
  const { p, body } = m, { st, battle, def, pose, sea } = b.world;
  if (p.frame === FRAME.WATER || p.load) return false;
  Object.assign(eye, b.at(p, eye)); eye.y += EYE;
  let near: number = WOO.far;
  const look = (x: number, y: number, z: number): void => {
    const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    if (far >= near || !sees(eye, x, y, z)) return;
    dir.x = (x - eye.x) / far; dir.y = (y - eye.y) / far; dir.z = (z - eye.z) / far;
    if (flyBall(eye, dir, far - 0.5, (u, v) => sea.height(u, v), [{ def, pose }], to) === 'none') { near = far; at.x = x; at.y = y; at.z = z; }
  };
  for (const f of battle.about()) {
    const { crew } = f;
    for (let i = 0; crew && i < FOE_MEN; i++) {
      const { men } = crew.fencers;
      if (crew.charms.on(i) || !crew.stands(i, spot) || !men.some((o, k) => k !== i && crew.up(k) && o.over === men[i].over)) continue;
      // He is carried along by his ship while it is on its way.
      const t = men[i].over ? 0 : Math.hypot(spot.x - eye.x, spot.z - eye.z) / HEART.speed;
      look(spot.x + Math.sin(f.heading) * f.speed * t, spot.y + 1.2, spot.z + Math.cos(f.heading) * f.speed * t);
    }
  }
  if (p.frame === FRAME.LAND) for (const g of st.guards) {
    if (!(g.act === ACT.HUNTING || g.act >= ACT.SNAP) || g.act === ACT.COVER || g.plight & PLIGHT.CHARMED || g.kind === GUARD.BELLWARDEN || !b.folk.some((o) => o.frame === FRAME.LAND && st.hp[o.slot] > 0 && Math.hypot(o.x - g.x, o.z - g.z) < WOO.by)) continue;
    look(g.x, groundHeight(g.x, g.z) + 1, g.z);
  }
  if (near >= WOO.far) return false;
  const yaw = Math.atan2(at.x - eye.x, at.z - eye.z), heading = b.heading(p);
  body.aim(yaw, Math.asin(Math.max(-1, Math.min(1, (at.y - eye.y) / near))), heading);
  if (body.facing(yaw - heading, 0.3)) body.press(BTN.ABILITY);
  return true;
}

/** Metres clear of the blast that every friend must be, for the ships do not stand still while it burns. */
const CLEAR = STICKY.reach + 5;
const from = vec(), v = vec(), at = vec(), last = vec(), spot = vec(), l = vec();
const ours: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, hers: Pose = { ...ours };
/** Where a ship will be so many seconds from now, if she holds her course. */
const ahead = (pose: Pose, s: { heading: number; speed: number }, t: number, out: Pose): Pose => { Object.assign(out, pose); out.x += Math.sin(s.heading) * s.speed * t; out.z += Math.cos(s.heading) * s.speed * t; return out; };
const alone = (b: Brains, x: number, z: number): boolean => b.folk.every((p) => { const o = b.at(p, spot); return Math.hypot(o.x - x, o.z - z) > CLEAR; });
/** Lay a keg on her deck: `dir` is the way to look. False if it will not get there, or a friend would be too near. */
export function lays(b: Brains, m: Mind, f: Foe): Vec3 | undefined {
  const { def, pose, sim, sea } = b.world, { p } = m, g = STICKY.gravity, vv = STICKY.speed ** 2;
  shipToWorld(pose, p.x, p.y + EYE, p.z, eye);
  let t = 0, yaw = 0, up = 0;
  for (let k = 0; k < 3; k++) {
    shipToWorld(ahead(f.pose, f, t, hers), 0, RAIDER.deck + 0.3, 0, to);
    const far = Math.hypot(to.x - eye.x, to.z - eye.z), h = to.y - eye.y + 0.15, root = vv * vv - g * (g * far * far + 2 * h * vv);
    if (root < 0) return undefined;
    up = Math.atan((vv - Math.sqrt(root)) / (g * far)); yaw = Math.atan2(to.x - eye.x, to.z - eye.z); t = far / (Math.cos(up) * STICKY.speed);
  }
  const pitch = up - STICKY.up;
  dir.x = Math.sin(yaw) * Math.cos(pitch); dir.y = Math.sin(pitch); dir.z = Math.cos(yaw) * Math.cos(pitch);
  lob(dir, v); Object.assign(from, eye); from.y -= 0.15; Object.assign(last, from);
  // The whole way there: our own rail and any rock count too.
  const wood = [{ def, pose: ours }, { def: RAIDER, pose: hers }], level = (x: number, z: number): number => sea.height(x, z);
  for (let age = 0.08; age < 3; age += 0.08) {
    lobbed(from, v, age, at); ahead(pose, sim, age, ours); ahead(f.pose, f, age, hers);
    const dx = at.x - last.x, dy = at.y - last.y, dz = at.z - last.z, n = Math.hypot(dx, dy, dz) || 1e-6;
    to.x = dx / n; to.y = dy / n; to.z = dz / n;
    const hit = flyBall(last, to, n, level, wood, at);
    if (hit === 'none') { Object.assign(last, at); continue; }
    if (hit !== 'wood') return undefined;
    worldToShip(hers, at.x, at.y, at.z, l);
    if (l.z < RAIDER.stern || l.z > RAIDER.bow || Math.abs(l.x) > hullHalfWidth(RAIDER, l.z) + 0.7) return undefined;
    // Her men may heave it over that same side, and there it goes up as well.
    const { x, z } = at;
    shipToWorld(hers, (l.x < 0 ? -1 : 1) * (RAIDER.beam + 7.5), 0, l.z, last);
    return alone(b, x, z) && alone(b, last.x, last.z) ? dir : undefined;
  }
  return undefined;
}
/** Ember lobs a keg on to a raider's deck: the one the guns go for if she can, or another. */
function keg(b: Brains, m: Mind): boolean {
  const { p, body } = m, { def, sim, pose, battle } = b.world;
  if (b.now < m.lobbing || !onShip(p.frame) || p.y < def.deck - 0.5 || p.load || sim.flood >= 1) return false;
  const good = (f: Foe): boolean => b.fair(f, false) && flat(f, sim) < LOB && !!lays(b, m, f);
  if (!(b.target && good(b.target)) && !battle.about().some((f) => f !== b.target && good(f))) { m.lobbing = b.now + 0.4; return false; }
  const yaw = Math.atan2(dir.x, dir.z);
  body.aim(yaw, Math.asin(dir.y), pose.heading);
  if (body.facing(yaw - pose.heading, 0.3)) body.press(BTN.ABILITY);
  return true;
}
/** The way to look for an iron to find a raider's side, a little below her rail, or nothing if it would not get there. */
export function spears(b: Brains, m: Mind, f: Foe): Vec3 | undefined {
  const { p } = m, { pose } = b.world, vv = IRON.speed ** 2, g = IRON.gravity;
  shipToWorld(pose, p.x, p.y + EYE, p.z, eye); eye.y -= 0.1;
  let t = 0, yaw = 0, up = 0;
  for (let k = 0; k < 3; k++) {
    shipToWorld(ahead(f.pose, f, t, hers), 0, RAIDER.deck - 0.5, 0, to);
    const far = Math.hypot(to.x - eye.x, to.z - eye.z), root = vv * vv - g * (g * far * far + 2 * (to.y - eye.y) * vv);
    if (root < 0) return undefined;
    up = Math.atan((vv - Math.sqrt(root)) / (g * far)); yaw = Math.atan2(to.x - eye.x, to.z - eye.z); t = far / (Math.cos(up) * IRON.speed);
  }
  const pitch = up - IRON.up;
  dir.x = Math.sin(yaw) * Math.cos(pitch); dir.y = Math.sin(pitch); dir.z = Math.cos(yaw) * Math.cos(pitch);
  return dir;
}
/** How far off Smoke's bomb still gets on to a raider's deck, and how near a guardian must be to a friend. */
const FLASH = { far: 27, near: 14, by: 5 } as const;
/** Smoke blinds a raider's gunners who are on us, or a guardian who is on one of us. */
function flash(b: Brains, m: Mind): boolean {
  const { p, body } = m, { st, battle, sim } = b.world;
  if (p.frame === FRAME.WATER || p.load) return false;
  Object.assign(eye, b.at(p, eye)); eye.y += EYE;
  let found = false;
  if (onShip(p.frame)) { const f = battle.about().find((o) => !o.boarded && flat(o, sim) < FLASH.far); if (f) { found = true; at.x = f.x; at.z = f.z; at.y = f.pose.y + RAIDER.deck + 1; } }
  else if (p.frame === FRAME.LAND) for (const g of st.guards) if (!found && (g.act === ACT.HUNTING || g.act >= ACT.SNAP) && g.act !== ACT.COVER && !(g.plight & PLIGHT.BLIND) && Math.hypot(g.x - p.x, g.z - p.z) < FLASH.near && b.folk.some((o) => o.frame === FRAME.LAND && st.hp[o.slot] > 0 && Math.hypot(o.x - g.x, o.z - g.z) < FLASH.by)) { found = true; at.x = g.x; at.z = g.z; at.y = groundHeight(g.x, g.z) + 1; }
  if (!found) return false;
  const yaw = Math.atan2(at.x - eye.x, at.z - eye.z), far = Math.max(1, Math.hypot(at.x - eye.x, at.z - eye.z)), heading = b.heading(p);
  body.aim(yaw, Math.atan2(at.y - eye.y, far) + BOMB.gravity * far / (2 * BOMB.speed ** 2) - BOMB.up, heading);
  if (body.facing(yaw - heading, 0.3)) body.press(BTN.ABILITY);
  return true;
}
/** How far off a mate trusts their arm, and how fast she must be going for a cask to be worth it. */
const SPEAR = { far: 42, way: 3 } as const;
/** Marlow puts a cask on a raider that is under way, from our own deck. */
function harpoon(b: Brains, m: Mind): boolean {
  const { p, body } = m, { def, sim, pose, battle } = b.world;
  if (!onShip(p.frame) || p.y < def.deck - 0.5 || p.load || sim.flood >= 1) return false;
  const f = battle.about().find((o) => !o.boarded && o.speed > SPEAR.way && flat(o, sim) < SPEAR.far);
  if (!f || !spears(b, m, f)) return false;
  const yaw = Math.atan2(dir.x, dir.z);
  body.aim(yaw, Math.asin(dir.y), pose.heading);
  if (body.facing(yaw - pose.heading, 0.3)) body.press(BTN.ABILITY);
  return true;
}
/** Metres off at which it is worth working out whether a keg would reach. */
const LOB = 48;

const QUICK: Readonly<Partial<Record<number, (b: Brains, m: Mind) => boolean>>> = { [HERO.EMBER]: keg, [HERO.TULLY]: shut, [HERO.GALE]: wall, [HERO.SILK]: straw, [HERO.SAFFRON]: pot, [HERO.JUNO]: woo, [HERO.MARLOW]: harpoon, [HERO.SMOKE]: flash };

/** Could Rook's hook fetch something this far off, by the look of it? Not with a raider near: it might take hold of her instead. */
export const throws = (b: Brains, m: Mind, a: { x: number; z: number }): boolean =>
  m.p.hero === HERO.ROOK && !m.p.load && onShip(m.p.frame) && (mayAble(m.p) || m.towing > b.now) && !b.foe && flat(b.at(m.p, eye), a) < GRAPPLE.reach - 3;
/** What Rook's hook would take, seen from here along `way`: the mast, a rail, a raider or something afloat. */
export function catches(b: Brains, p: Mind['p'], from: Vec3, way: Vec3): Vec3 | undefined {
  const { def, sim, pose, sea, st, battle } = b.world;
  Object.assign(seen, { def, pose, trim: sim.trim, afloat: sim.flood < 1, loot: st.loot, swimmers: b.folk, level: (x: number, z: number) => sea.height(x, z), foes: battle.foes.map((f) => ({ pose: f.sailing ? f.pose : undefined, trim: 0 })) });
  const got = aimHook(seen, p, from, way, caught);
  seen.foes = [];
  return got ? caught.at : undefined;
}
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
export function dash(m: Mind, x: number, z: number, least: number = DASH): void {
  const { p, body } = m;
  if (p.hero === HERO.NIX && p.frame === FRAME.WATER && !p.load && Math.hypot(x - p.x, z - p.z) > least && body.facing(body.toward(x, z), 0.2) && mayAble(p)) body.press(BTN.ABILITY);
}
/** Metres a burst carries her. */
const DASH = 33;
/** Racing home, and close by the ship's side: up on a spout and down on her deck. She must not be sailing out from under it. */
export function vault(b: Brains, m: Mind, x: number, z: number): void {
  const { p, body } = m, far = Math.hypot(x - p.x, z - p.z);
  if (p.hero === HERO.NIX && bursting(p) && p.frame === FRAME.WATER && !p.hook && p.beat <= 1 && far > VAULT.near && far < VAULT.far && b.world.sim.speed < VAULT.pace && b.world.sim.flood < 1 && body.facing(body.toward(x, z), 0.25)) body.press(BTN.ABILITY);
}
/** Metres from her side, near and far, the most she may be sailing at, and from how far home it is worth setting off in a burst. */
export const VAULT = { near: 1.2, far: 5.5, pace: 3, home: 12 } as const;
