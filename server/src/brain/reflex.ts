import { BTN, EYE, FIRE, FRAME, groundHeight, inFire, ITEM, KEG, LOOT, SHARK, SHARKS, STATION, STICKY, WORK, blowOf, onDeck, wrapAngle } from '@dreadmates/shared';
import type { Brains } from './brains.ts';
import { dodge, reachOf, type Threat } from './dodge.ts';
import { flat, vec, type Mind } from './mind.ts';

/** How quick a mate is, how often he sees a blow coming, and how often when it is behind him. He is good, not perfect. */
const WITS = { react: 0.3, sees: 0.88, blind: 0.45 } as const;
const o = vec(), me = vec();

/** What nobody stops to think about: powder about to go up, a blow on its way, and somebody who wants to come past. True if it took over his feet this step. */
export function reflex(b: Brains, m: Mind, dt: number): boolean {
  return keg(b, m) || rock(b, m) || blow(b, m) || shark(b, m) || aside(b, m, dt);
}

/** Glowing rock on its way down. The mark on the ground is there for him as it is for anybody: he steps off it, by the shortest way that is not under another. */
function rock(b: Brains, m: Mind): boolean {
  const { p, body } = m, { st, rocks } = b.world, safe = FIRE.reach + 0.5;
  if (p.frame !== FRAME.LAND || !rocks.length) return false;
  let under = false, best = Infinity, bx = 0, bz = 0;
  for (const r of rocks) { const left = r.t + FIRE.flight - st.t; if (left < FIRE.flight - WITS.react * 2 && Math.hypot(p.x - r.x, p.z - r.z) < safe) under = true; }
  if (!under) return false;
  for (let k = 0; k < 16; k++) for (const far of [1.5, 3, 4.5, 6]) {
    const g = k * Math.PI / 8, x = p.x + Math.sin(g) * far, z = p.z + Math.cos(g) * far;
    let cost = far + (groundHeight(x, z) < 0.3 || inFire(x, z) || Math.abs(groundHeight(x, z) - p.y) > far * 1.1 ? 20 : 0);
    for (const r of rocks) cost += Math.max(0, safe - Math.hypot(x - r.x, z - r.z)) * 6;
    if (cost < best) { best = cost; bx = x - p.x; bz = z - p.z; }
  }
  body.face(body.input.yaw, 0); body.drift(bx, bz, 1);
  return true;
}

function keg(b: Brains, m: Mind): boolean {
  const { p, body } = m, { st } = b.world;
  for (const a of st.loot) {
    if (a.kind !== LOOT.POWDER || a.deep || !(a.work > 0)) continue;
    // In his own arms: get rid of it, and then run.
    if (a.by === p.slot + 1) { body.press(BTN.USE); b.say(m, 'keg', 6); return true; }
    const who = a.by ? b.person(a.by - 1) : undefined, at = b.at(who ?? a, o), x = at.x, z = at.z, mine = b.at(p, me);
    if (Math.hypot(mine.x - x, mine.z - z) > KEG.reach + 1.5) continue;
    return flee(b, m, x, z);
  }
  // Ember's, which stick to things. Whoever they stick to, it is no friend for six seconds.
  for (const w of st.works) {
    if (w.kind !== WORK.KEG) continue;
    const at = b.at(w, o), x = at.x, z = at.z, mine = b.at(p, me);
    if (Math.hypot(mine.x - x, mine.z - z) < STICKY.reach + 1) return flee(b, m, x, z);
  }
  return false;
}
/** Away from this spot in the world, by the way that leads furthest. */
function flee(b: Brains, m: Mind, x: number, z: number): true {
  const { p, body } = m, { def } = b.world;
  b.say(m, 'keg', 6);
  if (p.frame === FRAME.SHIP) {
    // To the other end of the deck he is on.
    b.toShip(x, 0, z, o);
    const aft = p.z < o.z, to = p.y < def.deck - 0.5 ? (aft ? def.cabin.z + 1 : def.hold.open.z1 - 0.3) : aft ? def.stern + 2.5 : def.bow - 3;
    body.walk(def, b.ways, p.x * 0.6, p.y, to, 0.4, 1);
  } else body.drift(p.x - x || 0.1, p.z - z, 1);
  return true;
}

/** Seconds a way out of a blow is good for before he looks again. */
const GLANCE = 0.07;
const threats: Threat[] = [];
function blow(b: Brains, m: Mind): boolean {
  const { p, body } = m, { st } = b.world;
  if (p.frame !== FRAME.LAND) return false;
  threats.length = 0;
  for (let i = 0; i < st.guards.length; i++) {
    const g = st.guards[i], w = blowOf(g.act, g.part);
    if (!w) continue;
    const hx = p.x - g.x, hz = p.z - g.z, age = b.now - b.began[i];
    if (Math.hypot(hx, hz) > reachOf(w, g.act) || age > w.wind + g.hold / 100 + w.strike) continue;
    let e = m.wits[i];
    if (!e || e.id !== b.began[i]) {
      const facing = Math.abs(wrapAngle(Math.atan2(-hx, -hz) - p.yaw)) < 0.9;
      m.wits[i] = e = { id: b.began[i], at: b.began[i] + WITS.react * (0.8 + b.random() * 0.7), sees: b.random() < (facing ? WITS.sees : WITS.blind) };
    }
    // The long ones nobody misses for long.
    if ((e.sees || age > 1) && b.now >= e.at) threats.push({ g, age });
  }
  if (!threats.length) { m.way.until = 0; return false; }
  // In the air there is no changing his mind.
  if (b.now >= m.way.until && (p.grounded || !m.way.jump)) {
    const out = dodge(threats, p);
    m.way.until = b.now + GLANCE; m.way.any = !!out;
    if (out) { m.way.x = out.x; m.way.z = out.z; m.way.jump = out.jump; }
  }
  if (!m.way.any) return false;
  body.face(body.input.yaw, 0);
  if (m.way.x || m.way.z) body.drift(m.way.x, m.way.z, 1);
  if (m.way.jump) body.hold(BTN.JUMP);
  return true;
}

/** A shark that has stopped and faced him: sword out, eyes on it, off its line as it comes, and a cut at its nose if it passes near enough. Some of them still get their teeth in. */
function shark(b: Brains, m: Mind): boolean {
  const { p, body } = m, i = body.input;
  if (p.frame !== FRAME.WATER) return false;
  // Nobody drowns for want of thinking of it.
  if (p.y < -1.6) body.hold(BTN.JUMP);
  const list = b.world.st.sharks;
  for (let k = 0; k < list.length; k++) {
    const s = list[k];
    if (s.act !== SHARK.TURN && s.act !== SHARK.RUSH) { if (m.shark === k) m.shark = -1; continue; }
    const dx = s.x - p.x, dz = s.z - p.z, far = Math.hypot(dx, dz) || 0.01;
    if (far > 18 || Math.abs(wrapAngle(Math.atan2(-dx, -dz) - s.yaw)) > 0.6) continue;
    // Seen it or not, he makes up his mind once for each rush.
    if (m.shark !== k) { m.shark = k; m.brave = b.random() < WITS.sees ? 1 : 0; m.yx = b.random() < 0.5 ? 1 : -1; }
    if (!m.brave) return false;
    body.aim(Math.atan2(dx, dz), Math.atan2(s.y - p.y - EYE, far), 0);
    i.item = ITEM.SWORD;
    if (s.act === SHARK.RUSH) {
      body.drift(-dz / far * m.yx, dx / far * m.yx);
      if (far < SHARKS.long + 0.4 && p.item === ITEM.SWORD && p.wait === 0) body.hold(BTN.FIRE);
    }
    return true;
  }
  return false;
}

/** People come first on stairs and in doorways. He takes a step to the side when somebody walks at him and his hands are free. */
function aside(b: Brains, m: Mind, dt: number): boolean {
  const { p, body } = m;
  if (p.station !== STATION.NONE || p.frame === FRAME.WATER) return false;
  if (m.yield > 0) { m.yield -= dt; body.face(body.input.yaw, 0); body.drift(m.yx, m.yz, 0.8); return true; }
  if (m.yield > -1.2) { m.yield -= dt; return false; }
  for (const q of b.folk) {
    if (q.bot || q.frame !== p.frame || q.station !== STATION.NONE || Math.abs(q.y - p.y) > 1.2) continue;
    const dx = p.x - q.x, dz = p.z - q.z, far = flat(p, q), pace = Math.hypot(q.vx, q.vz);
    if (far > 1.5 || pace < 1.5 || q.vx * dx + q.vz * dz < 0.75 * far * pace) continue;
    // Whichever side he is already on, or inboard.
    const s = Math.sign(q.vz * dx - q.vx * dz) || (onDeck(p.frame) && p.x * q.vz > 0 ? -1 : 1);
    m.yx = q.vz / pace * s; m.yz = -q.vx / pace * s; m.yield = 0.35;
    return true;
  }
  return false;
}
