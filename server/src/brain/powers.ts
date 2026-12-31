import { BTN, CHARGE, EYE, FRAME, HANDS, HERO, MOVES, ORDER, aimAt, mayAble, onShip, type Vec3 } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import type { Brains } from './brains.ts';
import { flat, vec, type Mind } from './mind.ts';
import { catches, figs, lays, sideOf, spears } from './quick.ts';
import { go } from './travel.ts';

/** How far ahead of whoever asks the spot is that they mean, if they look at nothing nearer, and seconds a mate goes on trying. */
const AHEAD = 45, TRIES = 9;
/** Saffron's pot and supper are for those beside her: how near she comes first. */
const BESIDE = 2.4;
const eye = vec(), dir = vec(), at = vec(), w = vec(), out = { yaw: 0, pitch: 0 };

/** Where somebody is looking: on the water or the ground if they look down at it, and otherwise a good way ahead. */
function spot(b: Brains, p: PlayerSchema, yaw: number, pitch: number, to: Vec3): Vec3 {
  Object.assign(eye, b.at(p, w)); eye.y += EYE; aimAt(yaw, pitch, dir);
  const far = dir.y < -0.02 ? Math.max(4, Math.min(AHEAD, eye.y / -dir.y)) : AHEAD;
  to.x = eye.x + dir.x * far; to.y = eye.y + dir.y * far; to.z = eye.z + dir.z * far;
  return to;
}
const name = (m: Mind, ult: boolean): string => { const o = MOVES[m.p.hero]!; return (ult ? o.ult : o.q).name; };

/** Somebody has called for a mate's ability or ultimate, by name or from any of them (-1). It happens now, or he says why not. Mates never call an ultimate of their own accord. */
export function calls(b: Brains, from: PlayerSchema, what: number, who: number, yaw: number, pitch: number): void {
  const { st } = b.world, ult = what === ORDER.ULTIMATE, heads = b.minds.filter((m) => !m.kept && (who < 0 || m.p.slot === who));
  const able = heads.filter((m) => MOVES[m.p.hero]), up = able.filter((m) => !m.down && st.hp[m.p.slot] > 0);
  if (!up.length) { if (heads[0]) b.tells(heads[0], able.length ? 'Give me a moment!' : 'No tricks up my sleeve. Only hands.'); return; }
  spot(b, from, yaw, pitch, at);
  const hook = !ult && up.some((m) => m.p.hero === HERO.ROOK) ? catches(b, from, eye, dir) : undefined;
  const ask = (m: Mind): void => {
    // Rook throws at the very thing they are looking at, though he stands elsewhere.
    const to = hook && m.p.hero === HERO.ROOK ? hook : at;
    Object.assign(m.call, { what, x: to.x, y: to.y, z: to.z, by: from.slot, until: b.now + TRIES });
  };
  if (ult) {
    // There is one at a time to a crew, so of all who could, the first whose ultimate would come to something.
    const full = up.filter((m) => st.ults[m.p.slot] >= CHARGE.full), can = full.find((m) => !b.world.why(m.p, m.body.input));
    if (can) return ask(can);
    if (full[0]) return b.tells(full[0], `${b.world.why(full[0].p, full[0].body.input)}.`);
    const most = up.reduce((x, m) => (st.ults[m.p.slot] > st.ults[x.p.slot] ? m : x));
    return b.tells(most, `${name(most, true)}? Not yet. ${st.ults[most.p.slot]} in the hundred.`);
  }
  // Asked of all, nobody swings off on a rope or dives over the side.
  const fit = who < 0 ? up.filter((m) => m.p.hero !== HERO.ROOK && m.p.hero !== HERO.NIX) : up, ready = (fit.length ? fit : up).filter((m) => mayAble(m.p));
  if (!ready.length) return b.tells(up[0], `${name(up[0], false)}? Give me a moment.`);
  for (const m of ready) { if (m.p.hero === HERO.NIX && m.p.frame !== FRAME.WATER) b.tells(m, 'Get me in the water first!'); else if (m.p.hero === HERO.ROOK && !hook) b.tells(m, 'Nothing there for the hook to bite.'); else ask(m); }
}

/** Which way this one should face for it. What they can judge better than the one who asks, they do: Ember's throw, and the side a broadside is coming from. */
function aim(b: Brains, m: Mind): typeof out {
  const { p, call: c } = m, { pose } = b.world, me = b.at(p, w);
  out.yaw = Math.atan2(c.x - me.x, c.z - me.z); out.pitch = Math.atan2(c.y - me.y - EYE, Math.max(1, Math.hypot(c.x - me.x, c.z - me.z)));
  const ult = c.what === ORDER.ULTIMATE;
  if (p.hero === HERO.EMBER && b.target) {
    if (ult) { out.yaw = Math.atan2(b.target.x - me.x, b.target.z - me.z); out.pitch = 0; }
    else { const d = lays(b, m, b.target); if (d) { out.yaw = Math.atan2(d.x, d.z); out.pitch = Math.asin(d.y); } }
  } else if (p.hero === HERO.MARLOW && b.target) {
    const d = ult ? undefined : spears(b, m, b.target);
    out.yaw = d ? Math.atan2(d.x, d.z) : Math.atan2(b.target.x - me.x, b.target.z - me.z); out.pitch = d ? Math.asin(d.y) : 0;
  } else if (!ult && onShip(p.frame) && (p.hero === HERO.TULLY || p.hero === HERO.GALE)) {
    const to = sideOf(b); if (to) { out.yaw = pose.heading + to * Math.PI / 2; out.pitch = 0; }
  }
  return out;
}
/** He has been asked for it: a look the right way, and the key. True while it has his hands. */
export function calling(b: Brains, m: Mind, dt: number): boolean {
  const { call: c, p, body } = m;
  if (!c.what) return false;
  const ult = c.what === ORDER.ULTIMATE, now = b.world.st.calling;
  if (ult && now.hero && now.slot === p.slot) {
    // It is out. Ember goes on pointing the guns while they sing. The others go back to what they were at.
    if (p.hero !== HERO.EMBER) { c.what = 0; return false; }
    const a = aim(b, m); body.aim(a.yaw, a.pitch, b.heading(p)); c.until = b.now + 0.1;
    return true;
  }
  if (b.now > c.until || (ult ? b.world.st.ults[p.slot] < CHARGE.full : !mayAble(p))) { c.what = 0; return false; }
  const by = b.person(c.by);
  if (p.hero === HERO.SAFFRON && by && by.frame === p.frame && flat(by, p) > BESIDE && flat(by, p) < 25 && b.now < c.until - 1) { go(b, m, p.frame, by.x, by.y, by.z, BESIDE - 0.5, dt); return true; }
  if (!ult && p.hero === HERO.JUNO && figs(b, m)) return true;
  const a = aim(b, m), heading = b.heading(p);
  body.aim(a.yaw, a.pitch, heading);
  if (!body.facing(a.yaw - heading, 0.2)) return true;
  if (ult) { const no = b.world.why(p, body.input); if (no) { b.tells(m, `${no}.`); c.what = 0; return false; } body.input.hands = HANDS.ULT; }
  else body.press(BTN.ABILITY);
  return true;
}
