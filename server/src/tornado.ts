import { HAVEN, ISLANDS, LIFT, ROCKS, TORNADO, WORLD_RADIUS, approach, clamp, draught, holdAt, inHaven, inRock, noTornado, tornadoAt, tornadoForce, wrapAngle } from '@dreadmates/shared';
import type { Battle } from './battle.ts';
import { FOE, type Foe, type Sim } from './foe.ts';
import type { VoyageState } from './schema.ts';

export interface Kit {
  st: VoyageState; sim: Sim; battle: Battle; random: () => number;
  send: (type: string, m: unknown) => void;
  /** She is in pieces: throw her people clear and her cargo about. `foe` is undefined for our own ship. */
  wreck: (foe: Foe | undefined, x: number, z: number) => void;
}
/** Seconds between two looks at where to go next, metres it keeps from a ship at anchor, and how near it is before we are warned. */
const LEG = 4, BERTHED = 150, NEAR = 170;
/** Metres it keeps from the side of a rock: as far as a ship swings in its hold, and a body flies from there. */
const CLEAR = 52;
/** Metres ahead at which it feels its way: close together for as far as it goes before it looks again. */
const AHEAD = [3, 7, 11, 15, 35, 60];

/** Where the tornado goes and what it does to ships. The rules are in `shared/src/tornado.ts`. */
export class Whirler {
  private k: Kit;
  /** Tornadoes come by themselves. */
  natural = false;
  /** The storm it was last thought about for, and when it comes in that one. */
  private storm = 0; private when = Infinity;
  /** Called by a test: it needs no storm. */
  private called = false;
  private heading = 0; private faced = 0; private warned = false;
  private at = { x: 0, z: 0 }; private flow = { x: 0, z: 0 }; private hold = { x: 0, z: 0, up: 0, yaw: 0 };
  constructor(k: Kit) { this.k = k; }

  /** Water it may stand on: clear of land and of every haven, so far from any rock that nobody is thrown against one, and inside the world with all it scatters. */
  static open(x: number, z: number, more = 0): boolean {
    if (Math.hypot(x, z) > WORLD_RADIUS - TORNADO.ring.to - 20 - more) return false;
    for (const r of ROCKS) if (Math.hypot(r.x - x, r.z - z) < r.r + CLEAR + more) return false;
    for (const i of ISLANDS) if (Math.hypot(i.x - x, i.z - z) < i.r * 1.2 + HAVEN + TORNADO.shy + more) return false;
    return true;
  }
  /** One comes down here. */
  set(x: number, z: number, lasts = TORNADO.least + this.k.random() * TORNADO.more): void {
    const { st, sim } = this.k;
    this.heading = Math.atan2(sim.x - x, sim.z - z); this.warned = false;
    Object.assign(st.tornado, noTornado(), { from: st.t, until: st.t + lasts, x: Math.fround(x), z: Math.fround(z), at: st.t });
    this.leg();
    this.k.send('news', 'tornado-seen');
  }
  /** Tests: one so many metres off our bow, whatever the weather. */
  call(metres: number): void { const { sim } = this.k; this.set(sim.x + Math.sin(sim.heading) * metres, sim.z + Math.cos(sim.heading) * metres, 600); this.called = true; this.k.st.tornado.from = Math.max(0.01, this.k.st.t - TORNADO.falls); }

  /** Before the ships are stepped: when it comes, where it wanders, and how it draws whatever floats. */
  step(dt: number): void {
    const { st, sim, battle } = this.k, w = st.tornado;
    if (!w.from) { this.brew(); return; }
    if (st.t >= w.until) { w.from = 0; w.held = 0; this.called = false; return; }
    // It does not outlast the storm it came with.
    if (!this.called && st.storm < 0.5 && !w.held) w.until = Math.min(w.until, st.t + TORNADO.fades);
    if (st.t - w.at >= LEG) this.leg();
    if (w.held) return;
    const force = tornadoForce(w, st.t), { x, z } = tornadoAt(w, st.t, this.at);
    for (const s of [sim, ...battle.foes]) {
      const f = s === sim ? undefined : s as Foe;
      if ((f ? !f.boardable : sim.flood >= 1) || inHaven(s.x, s.z)) continue;
      const r = Math.hypot(s.x - x, s.z - z);
      if (!f && !this.warned && r < NEAR && s.anchor <= 0.6) { this.warned = true; this.k.send('news', 'tornado-near'); }
      if (!draught(x, z, force, s.x, s.z, this.flow)) continue;
      const holds = s.anchor > 0.6 ? 0.35 : 1;
      s.x += this.flow.x * holds * dt; s.z += this.flow.z * holds * dt;
      if (r > TORNADO.takes || force < 0.75) continue;
      Object.assign(w, { held: f ? f.id + 2 : 1, since: st.t, out: r, turn: Math.atan2(s.x - x, s.z - z) });
      // It stays until it is done with her.
      w.until = Math.max(w.until, st.t + LIFT.breaks + TORNADO.fades + 3);
      this.faced = s.heading;
      this.k.send('news', f ? 'tornado-foe' : 'tornado-has');
      return;
    }
  }
  /** After a ship has been stepped, and before she is drawn: if it has hold of her, she goes where it goes. */
  carry(s: Sim): void {
    const { st, sim, battle } = this.k, w = st.tornado;
    if (!w.held || s !== (w.held === 1 ? sim : battle.foes[w.held - 2])) return;
    const h = holdAt(w, st.t, this.hold);
    s.x = h.x; s.z = h.z; s.heading = wrapAngle(this.faced + h.yaw); s.speed = approach(s.speed, 0, 0.1); s.turn = 0;
  }
  /** At the end of a step: has it broken her? */
  breaks(): void {
    const { st, sim, battle } = this.k, w = st.tornado;
    if (!w.held || st.t - w.since < LIFT.breaks) return;
    const f = w.held > 1 ? battle.foes[w.held - 2] : undefined, s = f ?? sim;
    w.held = 0;
    // Full of water or not, she cannot stay up there.
    if (f && f.is === FOE.NONE) return;
    // With our ship it has had its fill, and thins away. Otherwise Bo could not bring the next one to whoever swims there.
    if (!f) w.until = Math.min(w.until, st.t + TORNADO.fades + 1);
    this.k.wreck(f, s.x, s.z);
  }
  holds(f?: Foe): boolean { return this.k.st.tornado.held === (f ? f.id + 2 : 1); }

  /** Now and then a storm brings one. */
  private brew(): void {
    const { st, sim, random } = this.k, g = st.front;
    if (!this.natural || !g.from) return;
    if (g.from !== this.storm) { this.storm = g.from; this.when = random() < TORNADO.share ? g.from + 95 + random() * Math.max(5, g.holds - 60) : Infinity; }
    if (st.t < this.when || st.storm < 0.7) return;
    // Only for a ship that is out sailing, and where there is open water for it.
    if (sim.anchor > 0.6 || sim.flood >= 1 || inHaven(sim.x, sim.z)) { this.when = st.t + 6; return; }
    for (let i = 0; i < 10; i++) {
      const a = sim.heading + (random() - 0.5) * 2.6, r = TORNADO.near + random() * (TORNADO.far - TORNADO.near), x = sim.x + Math.sin(a) * r, z = sim.z + Math.cos(a) * r;
      if (Whirler.open(x, z)) { this.when = Infinity; return this.set(x, z); }
    }
    this.when = st.t + 5;
  }
  /** Which way next: an unsteady way, leaning towards where our ship is sailing, and never on to land or a ship at anchor. */
  private leg(): void {
    const { st, sim, random } = this.k, w = st.tornado, { x, z } = tornadoAt(w, st.t, this.at), at = { x, z };
    const lead = 20, sx = sim.x + Math.sin(sim.heading) * sim.speed * lead, sz = sim.z + Math.cos(sim.heading) * sim.speed * lead, want = wrapAngle(Math.atan2(sx - x, sz - z) - this.heading);
    const rides = sim.anchor > 0.6;
    const next = this.heading + clamp(want, -0.5, 0.5) * (rides ? 0 : 0.6) + (random() - 0.5) * 0.9;
    let best = next, most = -1;
    for (let i = 0; i < 13; i++) {
      const g = next + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 0.5;
      let n = 0;
      for (const far of AHEAD) {
        const px = at.x + Math.sin(g) * far, pz = at.z + Math.cos(g) * far;
        if (!Whirler.open(px, pz, 1.5) || (rides && Math.hypot(px - sim.x, pz - sim.z) < BERTHED && Math.hypot(px - sim.x, pz - sim.z) < Math.hypot(at.x - sim.x, at.z - sim.z))) break;
        n++;
      }
      if (n > most) { most = n; best = g; }
      if (n === AHEAD.length) break;
    }
    this.heading = wrapAngle(best);
    // Hemmed in altogether, it stands where it is.
    const v = most > 3 ? TORNADO.drift : 0;
    Object.assign(w, { x: at.x, z: at.z, at: st.t, vx: Math.sin(best) * v, vz: Math.cos(best) * v });
  }
}
/** Where the pieces of a ship come down: the angle is anybody's, the ring is the rule's, and none of it on a rock. */
export function ringSpot(x: number, z: number, random: () => number, out: { x: number; z: number }): { x: number; z: number } {
  for (let i = 0; i < 12; i++) { const g = random() * 6.283, r = Math.sqrt(random() * (TORNADO.ring.to ** 2 - TORNADO.ring.from ** 2) + TORNADO.ring.from ** 2); out.x = x + Math.sin(g) * r; out.z = z + Math.cos(g) * r; if (!inRock({ x: out.x, y: 0, z: out.z })) break; }
  return out;
}
