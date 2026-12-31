import { STATION, BTN, FRAME, LOAD, bucketHook, deckHeight, hullHalfWidth, foeOf, isBucket, islandAt, landFloor, onDeck, onFoe, onShip, RAIDER, shipToWorld, stationById, worldToShip, type Pose, type ShipDef } from '@dreadmates/shared';
import { VAULT, dash, vault } from './quick.ts';
import type { Brains } from './brains.ts';
import { flat, vec, type Mind } from './mind.ts';
import { deckOf, shoreAt } from './way.ts';

const w = vec(), l = vec();
/** Places along the rail where you can stand close to the side, on each deck. */
interface Rail { x: number; y: number; z: number; side: 1 | -1 }
const rails = new Map<number, Rail[]>();
export function railOf(d: ShipDef): Rail[] {
  let list = rails.get(d.level);
  if (list) return list;
  const net = deckOf(d), best = new Map<string, Rail>();
  for (let i = 0; i < net.size; i++) {
    const x = net.x(i), y = net.y[i], z = net.z(i), side = x < 0 ? -1 : 1;
    // On the open deck, and not in a cabin under it.
    if (!(y > deckHeight(d, z) - 0.1) || z > d.bow - 1.8 || z < d.stern + 1 || Math.abs(x) < hullHalfWidth(d, z) - 1.05) continue;
    const key = `${side} ${z}`, was = best.get(key);
    if (!was || Math.abs(x) > Math.abs(was.x)) best.set(key, { x, y, z, side });
  }
  rails.set(d.level, (list = [...best.values()]));
  return list;
}
/** The best place at the rail to reach something at `x`, `z` in the ship's space. */
export function railBy(d: ShipDef, x: number, z: number, side: number = x < 0 ? -1 : 1): Rail {
  const all = railOf(d);
  let best = all[0], least = Infinity;
  for (const r of all) { if (r.side !== side) continue; const s = Math.abs(r.z - z) + (r.y > d.deck + 0.5 ? 0.6 : 0); if (s < least) { least = s; best = r; } }
  return best;
}

/** Walk, climb, jump and swim to a place in any frame. True once within `near` of it. */
export function go(b: Brains, m: Mind, frame: number, x: number, y: number, z: number, near: number, dt: number, pace = 1): boolean {
  const { p, body } = m, d = b.world.def;
  if (onShip(p.frame) && onShip(frame)) return body.walk(d, b.ways, x, y, z, near, pace, dt);
  if (onFoe(p.frame) && p.frame === frame) return body.walk(RAIDER, b.ways, x, y, z, near, pace, dt);
  if (onDeck(p.frame)) { const to = onShip(frame) ? b.world.pose : onFoe(frame) ? b.world.battle.foes[foeOf(frame)].pose : undefined; overboard(b, m, to ? to.x : x, to ? to.z : z, dt); return false; }
  if (onShip(frame)) { board(b, m, dt); return false; }
  if (onFoe(frame)) { scale(b, m, b.world.battle.foes[foeOf(frame)].pose); return false; }
  const far = Math.hypot(x - p.x, z - p.z);
  if (far < near) return true;
  if (p.frame === FRAME.LAND) {
    const net = shoreAt(p.x, p.z), to = net ? net.near(x, landFloor(x, z, 9, 9), z, 2.4) : -1;
    if (net && to >= 0) return body.walk(d, b.ways, x, net.y[to], z, near, pace, dt);
    // Out on the water: down to the beach nearest to it, and in.
    const s = net && beach(m, net, x, z);
    if (s && flat(s, p) > 1.2) { body.walk(d, b.ways, s.x, s.y, s.z, 0.6, pace, dt); return false; }
  }
  body.drift(x - p.x, z - p.z, pace);
  return false;
}
const spot = { x: 0, y: 0, z: 0 };
/** The dry spot nearest to a point off the shore. Looked for only when the point has moved. */
function beach(m: Mind, net: NonNullable<ReturnType<typeof shoreAt>>, x: number, z: number): typeof spot | undefined {
  const c = m.beach;
  if (c.net !== net || Math.hypot(c.x - x, c.z - z) > 2) {
    let least = Infinity; c.at = -1;
    for (let i = 0; i < net.size; i++) { if (Number.isNaN(net.y[i])) continue; const far = Math.hypot(net.x(i) - x, net.z(i) - z); if (far < least) { least = far; c.at = i; } }
    c.net = net; c.x = x; c.z = z;
  }
  if (c.at < 0) return undefined;
  spot.x = net.x(c.at); spot.y = net.y[c.at]; spot.z = net.z(c.at);
  return spot;
}

/** Off the ship toward a point in the world: across to a pier if there is one, or over the rail. */
function overboard(b: Brains, m: Mind, x: number, z: number, dt: number): void {
  const { p, body } = m, hers = onFoe(p.frame), d = hers ? RAIDER : b.world.def, pose = hers ? b.world.battle.foes[foeOf(p.frame)].pose : b.world.pose;
  worldToShip(pose, x, 0, z, l);
  const side = Math.abs(l.x) < d.beam && Math.abs(l.z) < d.bow ? 1 : l.x < 0 ? -1 : 1;
  const r = railBy(d, l.x, Math.max(d.stern + 1.5, Math.min(d.bow - 2.5, l.z)), side);
  if (p.y > d.deck + d.rail - 0.3 && Math.abs(p.x) > hullHalfWidth(d, p.z) - 0.6 && p.z > d.quarterZ) { body.drift(side, 0); if (p.grounded) body.hold(BTN.JUMP); return; }
  if (!p.grounded) { body.drift(side, 0); return; }
  if (!body.walk(d, b.ways, r.x, r.y, r.z, 0.35, 1, dt)) return;
  const out = side * Math.PI / 2;
  body.face(out);
  if (!body.facing(out, 0.35)) return;
  if (m.handy(b).act === 'ashore') { body.press(BTN.USE); return; }
  shipToWorld(pose, side * (hullHalfWidth(d, p.z) + 1.5), 0, p.z, w);
  body.drift(side, 0); body.hold(BTN.JUMP);
}

/** Up a raider's side from the water, wherever he comes to it. */
function scale(b: Brains, m: Mind, pose: Pose): void {
  const { p, body } = m;
  worldToShip(pose, p.x, 0, p.z, l);
  const z = Math.max(RAIDER.stern + 1.5, Math.min(RAIDER.bow - 3, l.z)), side = l.x < 0 ? -1 : 1;
  shipToWorld(pose, side * hullHalfWidth(RAIDER, z), 0, z, w);
  if (Math.hypot(w.x - p.x, w.z - p.z) < 3) body.hold(BTN.JUMP);
  body.drift(w.x - p.x, w.z - p.z);
}

/** Back aboard from the shore or the water, by the nearest ladder or straight up the side. */
function board(b: Brains, m: Mind, dt: number): void {
  const { p, body } = m, { def: d, pose, sim } = b.world;
  b.toShip(p.x, 0, p.z, l);
  const side = l.x < 0 ? -1 : 1, far = Math.hypot(l.x, l.z);
  // A ship under way comes to him, or he waits where she will find him.
  const at = d.ladders.find((o) => o.side === side)!;
  shipToWorld(pose, at.x + side * 0.7, 0, at.z, w);
  const act = far < 40 || m.timer > 6 ? m.handy(b).act : '';
  if (act === 'climb') { body.face(body.toward(pose.x, pose.z)); body.press(BTN.USE); return; }
  // Too far to swim or walk after her: the crew pull him in, as they do for anybody.
  if (far > 30 && (p.frame === FRAME.WATER || sim.speed > 1.5)) { if ((m.timer += dt) > 9 && act === 'rescue') { body.press(BTN.USE); return; } }
  if (p.frame === FRAME.LAND) {
    const net = shoreAt(p.x, p.z), s = net && beach(m, net, w.x, w.z);
    if (s && flat(s, p) > 0.9) { body.walk(d, b.ways, s.x, s.y, s.z, 0.7, 1, dt); return; }
    // At the edge with a ladder that will not answer: jump for the rail.
    if ((m.timer += dt) > 2.5 && far < 7) body.hold(BTN.JUMP);
  }
  // Round her end rather than through her.
  if (p.frame === FRAME.WATER && far < 12) body.hold(BTN.JUMP);
  body.drift(w.x - p.x, w.z - p.z);
  dash(m, w.x, w.z, VAULT.home); vault(b, m, w.x, w.z);
}

/** Walk to a station and take hold of it. True once his hands are on it. */
export function take(b: Brains, m: Mind, id: number, dt: number): boolean {
  // The anchor is not held: one press, and then he waits a little for it to answer.
  if (id === STATION.CAPSTAN && b.now < m.tugged) return true;
  const { p, body } = m, { def: d } = b.world;
  if (p.station === id) return true;
  const s = stationById(d, id)!;
  if (!go(b, m, FRAME.SHIP, s.x, s.y, s.z, 0.3, dt)) return false;
  m.timer += dt;
  // Something lying about may be what F would pick up instead: look past it.
  const askew = m.timer > 0.8 ? [0.7, -0.7, 1.2, -1.2][Math.floor(m.timer * 1.6) % 4] : 0, yaw = body.toward(s.prop.x, s.prop.z) + askew;
  body.face(yaw);
  if (body.facing(yaw)) { const h = m.handy(b); if (h.act === 'station' && h.station?.id === id) { body.press(BTN.USE); if (id === STATION.CAPSTAN) m.tugged = b.now + 0.7; } }
  return false;
}
/** Get rid of the bucket before other work: back on its hook, unless it goes there by itself. True while he is at it. */
export function hang(b: Brains, m: Mind, dt: number): boolean {
  const { p, body } = m;
  if (!isBucket(p.load) || !onShip(p.frame)) return false;
  const act = m.handy(b).act;
  if (act === 'hang' || act === 'throw') { body.press(BTN.USE); return true; }
  const d = b.world.def, h = bucketHook(d);
  if (p.load === LOAD.BUCKET_FULL) { body.face((p.x < 0 ? -1 : 1) * Math.PI / 2); if (p.y > d.deck - 0.2) return true; }
  if (go(b, m, FRAME.SHIP, h.x, d.deck, h.z + 0.65, 0.35, dt)) body.face(body.toward(h.x, h.z));
  return true;
}
/** Is there land under a point, dry enough to stand on? */
export const dry = (x: number, z: number): boolean => !!islandAt(x, z) && landFloor(x, z, 9, 9) > -1;
