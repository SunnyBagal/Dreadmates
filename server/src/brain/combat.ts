import { ACT, BO, BTN, EYE, FOE_MEN, FRAME, GUARDS, foeOf, HERO, ITEM, LAIR, ORDER, PISTOL, RAIDERS, REACH, RIFLE, HAND, HANDS, RAIDER, STATION, bearing, blowOf, footing, groundHeight, headAt, hidden, onFoe, onShip, strokeOf, FOES, type Vec3, goesWith } from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import type { Brains } from './brains.ts';
import { DONE, FAIL, GOING, flat, vec, type Mind } from './mind.ts';
import { JOB, TOLD } from './kinds.ts';
import { go, railBy } from './travel.ts';
import { veiled } from '../tricks.ts';

/** Raiders on foot are numbered after the guardians, ship by ship. */
const MEN = 100;
/** And before them, from this down, the line each raider may have on our rail. */
const LINE = 99;
/** How much more pressing that is than a gun, and than boarders are. */
const HOOKED = 84;
/** What Bo thinks of boarders: only rocks ahead matter more. */
const GUARDIAN = 104;
/** Told to come along he still fights what comes at him, before he walks on; but he does not run off after it, further than so many metres. */
const ALONG = { score: 92, far: 20 } as const;
const shipOf = (b: Brains, id: number): Foe => b.world.battle.foes[Math.floor((id - MEN) / FOE_MEN)], manOf = (id: number): number => (id - MEN) % FOE_MEN, numberOf = (f: Foe, i: number): number => MEN + f.id * FOE_MEN + i;
/** Seconds to settle an aim, and how far off it is, in radians. */
const SETTLE = { rifle: 0.45, pistol: 0.2 } as const, UNSTEADY = 0.03;
const w = vec(), t = vec(), l = vec();
const best = { id: -1, score: 0 }, crown = { y: 0, out: 0, r: 0, trunk: 0, neck: 0 };
/** Does the weak place of this guardian show? */
const bare = (b: Brains, i: number): boolean => { const g = b.world.st.guards[i], k = blowOf(g.act, g.part); return g.act === ACT.REELING || (!!k?.open && b.now - b.began[i] > k.wind + g.hold / 100 + k.strike + 0.1); };

/** Where the thing numbered `id` stands, at about the height of its middle. False if it is dead or gone. */
function mark(b: Brains, id: number): boolean {
  if (id >= MEN) { const f = shipOf(b, id); if (!f.sailing || !f.crew!.stands(manOf(id), t)) return false; t.y += RAIDERS.tall * 0.55; return true; }
  const g = b.world.st.guards[id];
  if (!g || g.act === ACT.DEAD) return false;
  t.x = g.x; t.z = g.z; t.y = footing(g.kind, g.x, g.z) + 0.9;
  return true;
}
const shake = (b: Brains): number => (b.random() + b.random() + b.random() - 1.5) * 2 * UNSTEADY;

export const combat = {
  /** Whom to fight: whatever is awake and nearest ashore, or a raider with a musket. */
  pick(b: Brains, m: Mind): typeof best | undefined {
    const { p } = m, { st } = b.world, told = m.order === ORDER.FIGHT, along = goesWith(m.order);
    best.id = -1; best.score = 0;
    const there = p.frame === FRAME.LAND && Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r + 10;
    // From the ship he goes only if he was told to come along or to fight.
    if (there || (b.leave(m) && !b.foe && b.world.sim.anchor > 0.6 && Math.hypot(b.world.sim.x - LAIR.x, b.world.sim.z - LAIR.z) < LAIR.r + 60 && (b.led || st.hp[p.slot] > 65) && !b.spent(m) && b.prowling())) {
      let near = Infinity;
      for (let i = 0; i < st.guards.length; i++) {
        const g = st.guards[i], up = g.act >= ACT.WAKING && g.act !== ACT.SEARCHING && g.act !== ACT.HOMING && g.act !== ACT.COVER;
        // He lets sleeping monsters lie, unless he is told to go for them.
        if (g.act === ACT.DEAD || (!up && !told)) continue;
        const far = flat(g, b.at(p, w)) - (m.at === i && m.job?.id === JOB.FIGHT ? 6 : 0) + (up ? 0 : 60 + (g.kind ? 30 : 0)) - (up && bare(b, i) ? 12 : 0);
        if (there && up && !told && far > (along ? ALONG.far : 38)) continue;
        if (far < near) { near = far; best.id = i; best.score = up ? (there ? (along ? ALONG.score : 72) : 56) : 30; }
      }
      return best.id < 0 ? undefined : best;
    }
    if (onFoe(p.frame)) {
      let near = Infinity;
      const f = b.world.battle.foes[foeOf(p.frame)];
      f.crew!.fencers.men.forEach((o, i) => { if (!(f.men >> i & 1)) return; const far = flat(o.p, p); if (far < near) { near = far; best.id = numberOf(f, i); best.score = along ? ALONG.score : 74; } });
      return best.id < 0 ? undefined : best;
    }
    // The wheel is Bo's when he is to lay us alongside: he leaves the muskets to the others.
    // Somebody has come over our rail: everyone lays into him, whatever else there was to do.
    if (onShip(p.frame) && b.world.sim.flood < 1) {
      // Told to man the guns or not, they come first.
      const guns = m.order === ORDER.GUNS ? TOLD : 0;
      // One of us cuts her line, whoever is nearest to it.
      for (const f of b.world.battle.foes) if (f.tricks.hooked && !p.load && nearest(b, m, f.tricks.holds)) { best.id = LINE - f.id; best.score = HOOKED + guns; return best; }
      // Bo is her guardian: from wherever he is, and before the wheel itself, if there is sea room.
      const bo = p.slot === BO; let near = bo ? 60 : 14;
      for (const f of b.world.battle.foes) if (f.sailing) f.crew!.fencers.men.forEach((o, i) => { if (!o.over || o.leap || !(f.men >> i & 1)) return; const far = flat(o.p, p); if (far < near) { near = far; best.id = numberOf(f, i); best.score = (bo ? GUARDIAN : 82) + guns; } });
      if (best.id >= 0) return best;
    }
    if (onShip(p.frame) && b.foe && !(p.slot === BO && b.world.helm.war.board && !b.spoken(STATION.HELM)) && b.world.sim.flood < 1) {
      b.at(p, w);
      let near = RIFLE.range * 0.45;
      // Told to fight, they clear her muskets and leave her captain, the first of them, to whoever goes across.
      for (const f of b.world.battle.about()) for (let i = told ? 1 : 0; i < FOE_MEN; i++) if (mark(b, numberOf(f, i))) { const far = Math.hypot(t.x - w.x, t.z - w.z); if (far < near) { near = far; best.id = numberOf(f, i); best.score = 47 + (p.hero === HERO.ROOK ? 3 : 0); } }
    }
    return best.id < 0 ? undefined : best;
  },
  act(b: Brains, m: Mind, dt: number): number {
    if (m.at <= LINE && m.at > LINE - FOES) return hack(b, m, dt);
    if (m.at >= MEN && (onFoe(m.p.frame) || onShip(m.p.frame) && shipOf(b, m.at).crew!.fencers.men[manOf(m.at)].over)) return fence(b, m, dt);
    if (!mark(b, m.at)) return DONE;
    return m.at >= MEN ? musket(b, m, dt) : monster(b, m, dt);
  },
};

/** Point and pull. `ready` is false while he should hold his fire. */
function shoot(b: Brains, m: Mind, item: number, ready: boolean, dt: number): void {
  const { p, body } = m, i = body.input, me = b.at(p, w), heading = b.heading(p);
  const dx = t.x - me.x, dz = t.z - me.z, far = Math.hypot(dx, dz);
  body.aim(Math.atan2(dx, dz) + m.shakeX, Math.atan2(t.y - me.y - EYE, Math.max(far, 0.5)) + m.shakeY, heading);
  if (p.item !== item || p.wait > 0 || !body.facing(Math.atan2(dx, dz) - heading, 0.3)) { m.timer = 0; i.item = item; return; }
  m.timer += dt;
  if (ready && m.timer > (item === ITEM.RIFLE ? SETTLE.rifle : SETTLE.pistol) && body.press(BTN.FIRE)) { const wild = m.at >= MEN ? veiled(shipOf(b, m.at)) : 1; m.shakeX = shake(b) * wild; m.shakeY = shake(b) * wild; m.timer = 0; }
}

/** How near and how far off a raider on the same deck is worth a pistol ball, and from how far there is time to load. */
const PISTOLS = { near: 2.7, far: 14, load: 7 } as const;
/** Is anybody of ours in the way of a shot at the one at `at`? */
const masked = (b: Brains, m: Mind, at: Vec3): boolean => {
  const { p } = m, dx = at.x - p.x, dz = at.z - p.z, far = Math.hypot(dx, dz) || 1;
  return b.folk.some((o) => { if (o === p || o.frame !== p.frame) return false; const ox = o.x - p.x, oz = o.z - p.z, along = (ox * dx + oz * dz) / far; return along > 0 && along < far + 1 && Math.abs(ox * dz - oz * dx) / far < 0.8; });
};
/** With a raider on the same deck: a pistol ball while he is still coming, then steel to steel: close in, cut, and get the blade up when one comes the other way. */
function fence(b: Brains, m: Mind, dt: number): number {
  const { p, body } = m, i = manOf(m.at), f = shipOf(b, m.at), o = f.crew!.fencers.men[i];
  if (!(f.men >> i & 1) || (o.over ? !onShip(p.frame) : foeOf(p.frame) !== f.id)) return DONE;
  const dx = o.p.x - p.x, dz = o.p.z - p.z, far = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), k = strokeOf(o.cut, HAND.RAIDER);
  if (far > PISTOLS.near && far < PISTOLS.far && Math.abs(o.p.y - p.y) < 1.5 && !p.load) {
    if (p.pistol > 0 && !masked(b, m, o.p) && mark(b, m.at)) { shoot(b, m, ITEM.PISTOL, true, dt); return GOING; }
    if (!p.pistol && far > PISTOLS.load) { body.face(yaw); body.input.item = ITEM.PISTOL; if (!p.charge && p.wait === 0 && p.item === ITEM.PISTOL) body.press(BTN.LOAD); return GOING; }
  }
  body.input.item = ITEM.SWORD;
  if (far > 2.4) { body.walk(o.over ? b.world.def : RAIDER, b.ways, o.p.x, o.p.y, o.p.z, 1.6, 1, dt); return GOING; }
  body.aim(yaw + b.heading(p), Math.atan2(o.p.y - p.y - 0.5, Math.max(far, 0.6)), b.heading(p));
  if (far > 1.6) body.drift(dx, dz, 0.6);
  // He sees most of them coming.
  if (o.act > k.wind - 14 && o.act < k.wind + k.sweep && far < 2.6 && (m.step = m.step || (b.random() < 0.7 ? 1 : 2)) === 1) { body.input.hands = HANDS.GUARD; return GOING; }
  if (!o.act) m.step = 0;
  if (p.item === ITEM.SWORD && far < REACH && !p.wait) body.hold(BTN.FIRE);
  return GOING;
}

/** Is he the one of the mates nearest to it? Whoever has the wheel goes only when nobody else can. */
function nearest(b: Brains, m: Mind, at: Vec3): boolean {
  const far = (o: Mind): number => Math.hypot(o.p.x - at.x, o.p.z - at.z) + (o.p.station === STATION.HELM ? 20 : 0) - (o === m ? 0.01 : 0), mine = far(m);
  return b.minds.every((o) => o === m || o.down || !onShip(o.p.frame) || o.p.load > 0 || far(o) >= mine);
}
/** At our own rail, at the line she hauls on. */
function hack(b: Brains, m: Mind, dt: number): number {
  const { p, body } = m, { tricks } = b.world.battle.foes[LINE - m.at], { holds: at } = tricks;
  if (!tricks.hooked || !onShip(p.frame)) return DONE;
  body.input.item = ITEM.SWORD;
  const dx = at.x - p.x, dz = at.z - p.z, far = Math.hypot(dx, dz);
  if (far > 1.5) { body.walk(b.world.def, b.ways, at.x - Math.sign(at.x) * 0.8, b.world.def.deck, at.z, 0.4, 1, dt); return GOING; }
  body.aim(Math.atan2(dx, dz) + b.heading(p), Math.atan2(at.y - p.y - EYE, Math.max(far, 0.6)), b.heading(p));
  if (p.item === ITEM.SWORD && !p.wait) body.hold(BTN.FIRE);
  return GOING;
}

/** At the rail with a rifle, at the men on her deck. */
function musket(b: Brains, m: Mind, dt: number): number {
  const { p, body } = m, { def } = b.world;
  if (!onShip(p.frame) || p.load) return FAIL;
  b.toShip(t.x, 0, t.z, l);
  const r = railBy(def, l.x, Math.max(def.stern + 3, Math.min(def.bow - 4, l.z * 0.4)));
  const there = go(b, m, FRAME.SHIP, r.x, r.y, r.z, 0.8, dt);
  body.input.item = ITEM.RIFLE;
  if (!there) return GOING;
  if (p.rifle > 0) shoot(b, m, ITEM.RIFLE, true, dt);
  else { body.face(body.toward(l.x, l.z), -0.2); if (!p.charge && p.wait === 0 && p.item === ITEM.RIFLE) body.press(BTN.LOAD); }
  return GOING;
}

/** Against a guardian: keep off, shoot, strike while it stands open after a blow, load when there is room. Stepping out of a blow is a reflex, and comes before this. */
function monster(b: Brains, m: Mind, dt: number): number {
  const { p, body } = m, { st, def } = b.world, g = st.guards[m.at], k = GUARDS[g.kind], i = body.input;
  if (p.frame !== FRAME.LAND) { go(b, m, FRAME.LAND, g.x, groundHeight(g.x, g.z), g.z, 13, dt); return b.prowling() ? GOING : DONE; }
  const up = g.act >= ACT.WAKING, dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz) || 0.01, reach = far - k.r, balls = p.rifle + p.pistol, yaw = Math.atan2(dx, dz);
  const s = blowOf(g.act, g.part), down = bare(b, m.at), rest = down || (!!s && b.now - b.began[m.at] > s.wind + g.hold / 100 + s.strike + 0.1), weak = st.hp[p.slot] < 35;
  // Somebody else has its eye: his chance is its back.
  const behind = up && b.folk.length > 1 && Math.abs(bearing(g, p.x, p.z)) > 1.3 && st.hp[p.slot] > 50, open = rest || behind;
  if (!m.step) m.step = b.random() < 0.5 ? 1 : -1;
  if (b.random() < dt * 0.35) m.step = -m.step;
  body.face(yaw);
  if (!up) {
    // Everything loaded before he starts on a sleeper, and from as far as he can.
    if (p.rifle < RIFLE.holds || p.pistol < PISTOL.holds) { i.item = p.rifle < RIFLE.holds ? ITEM.RIFLE : ITEM.PISTOL; if (!p.charge && p.wait === 0 && p.item === i.item) body.press(BTN.LOAD); return GOING; }
    if (far > 14) { body.walk(def, b.ways, g.x, groundHeight(g.x, g.z), g.z, 13, 1, dt); return GOING; }
    shoot(b, m, ITEM.RIFLE, true, dt);
    return GOING;
  }
  // A chance: in, and hack at it.
  if (open && reach < (down ? 9 : behind ? 5 : 3.8) && !weak && !(down && p.rifle && reach > 2.5)) {
    i.item = ITEM.SWORD;
    if (reach > 1.1) body.drift(dx, dz);
    body.aim(yaw, Math.atan2(t.y - p.y - EYE, far), 0);
    if (p.item === ITEM.SWORD && reach < REACH - 0.1 && p.wait === 0) body.hold(BTN.FIRE);
    return GOING;
  }
  // A long way off: by the path, and not straight at the rocks between.
  if (far > 20 && !p.charge && !(p.rifle && far < 30)) { body.walk(def, b.ways, g.x, groundHeight(g.x, g.z), g.z, 14, 1, dt); return GOING; }
  const like = weak ? 13 : balls ? 8 : 10.5;
  let gx = 0, gz = 0;
  if (far < like) { gx = -dx / far + dz / far * m.step * 0.6; gz = -dz / far - dx / far * m.step * 0.6; }
  else if ((far > like + 6 || hidden(g.x, g.z, p.x, p.z)) && !p.charge) { gx = dx / far; gz = dz / far; }
  if (gx || gz) {
    // Never back into the sea or a corner.
    const n = Math.hypot(gx, gz);
    if (groundHeight(p.x + gx / n * 2.5, p.z + gz / n * 2.5) < 0.6 || LAIR.posts.some((o) => Math.hypot(o.x - p.x - gx / n * 1.4, o.z - p.z - gz / n * 1.4) < o.r + 0.4)) {
      const c = Math.atan2(LAIR.x - p.x, LAIR.z - p.z) + m.step * 0.9; gx = Math.sin(c); gz = Math.cos(c);
    }
    body.drift(gx, gz, 1);
  }
  if (p.charge > 0) return GOING;
  // Down on his knees, his head is the place for a ball.
  if (down) { const h = headAt(g.kind, g.act, b.now - b.began[m.at], g.part, g.hold / 100, crown); t.x += Math.sin(g.yaw) * h.out; t.z += Math.cos(g.yaw) * h.out; t.y = footing(g.kind, g.x, g.z) + h.y; }
  if (balls && far < 34) shoot(b, m, p.rifle > 0 && far > 4 ? ITEM.RIFLE : p.pistol > 0 ? ITEM.PISTOL : ITEM.RIFLE, true, dt);
  else if (!balls && far > 4) { i.item = p.item === ITEM.RIFLE || far > 7 || behind ? ITEM.RIFLE : ITEM.PISTOL; if (p.item === i.item && p.wait === 0) body.press(BTN.LOAD); }
  return GOING;
}
