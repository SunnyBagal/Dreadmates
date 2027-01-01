import {
  CUT, DAZE, DT, EYE, FENCE, FRAME, manSlot, ITEM, MET, RAIDER, RAIDER_POSTS, STATION, STRAW, VERB, WARD, approach, deckHeight, hullHalfWidth, meets, smoothstep, shipToWorld, stepPlayer, strokeOf, worldToShip, wrapAngle, HAND,
  type PlayerState, type Pose, type ShipDef, type Timber, type Vec3,
} from '@dreadmates/shared';
import type { Blow } from './blows.ts';
import type { Charms } from './charm.ts';
import { Body } from './brain/body.ts';
import { Ways } from './brain/way.ts';
import type { Chore } from './chores.ts';
import type { Plights } from './plights.ts';
import { type Foe, manFoe } from './foe.ts';
import { isDoll, type Mark } from './ruses.ts';
import type { ManSchema, PlayerSchema, VoyageState } from './schema.ts';

const POSTS = RAIDER_POSTS(RAIDER);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Seconds they stay on their guard after the last of us is gone. */
const WARY = 4;
/** And in the air between two ships. */
const LEAP = 0.8;
/** Seconds between one blow at nothing and the next, while he is blind. */
const FLAILS = 1.3;
const hump = (k: number): number => (k < 1 ? Math.sin(Math.PI * k) : 0);
/** Metres a second at which one crosses a wider gap on a rope. */
const SWING = 20;

/** One of them: a body like a player's, in her own space, and what his sword arm is at. */
interface Man {
  p: PlayerState; body: Body; loose: boolean; armed: number;
  /** Steps into the present stroke, 0 for none, and whether it has landed yet. */
  act: number; cut: number; struck: boolean;
  /** Steps left of standing open, of breath to be drawn, of his guard, and of not being stopped by a cut. */
  reel: number; rest: number; guard: number; firm: number;
  mark: Mark | undefined; side: number;
  /** Which of our strokes he has already made up his mind about. */
  saw: number;
  /** Where he has been sent to work, and what he is seen at there. */
  errand: { x: number; z: number; yaw: number } | undefined; work: number;
  /** He is on our deck, and `p` is in our ship's space. While `leap` runs, from 0 to 1, he is in the air on the way from `from` to `to`. */
  over: boolean; leap: number; /** seconds he is in the air */ air: number; /** or under the water */ dives: boolean; from: Vec3; to: Vec3;
}
interface Outside { st: VoyageState; foe: Foe; hit: (p: PlayerSchema, b: Blow) => void; feet: (p: PlayerSchema, out: Vec3) => Vec3; ours: Timber; random: () => number; send: (type: string, m: unknown) => void; plights: Plights; /** Whom each of Juno's has his blade out for, */ charms: Charms; /** and which of their own is after this one. */ beset: (i: number) => { x: number; z: number; act: number } | undefined }

/**
 * The raider's crew with steel in their hands. They leave their posts when one of us comes aboard, close in, and take turns: two at most
 * strike at a time while the others wait their chance. Every blow is shown long before it falls, so a raised guard is worth something.
 */
export class Fencers {
  readonly men: Man[] = POSTS.map(() => ({
    p: { frame: FRAME.SHIP, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, station: STATION.NONE, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 },
    body: new Body(), loose: false, armed: 0, act: 0, cut: 0, struck: false, reel: 0, rest: 0, guard: 0, firm: 0, mark: undefined, side: 1, saw: -1, errand: undefined, work: 0, over: false, leap: 0, air: LEAP, dives: false, from: vec(), to: vec(),
  }));
  /** Somebody of ours is on her deck. */
  boarded = false;
  /** And has feet there: not still on Rook's rope, or on the way over. */
  landed = false;
  /** What the abilities have given them to see to. Whoever sets one out takes it away again. */
  readonly chores: Chore[] = [];
  private hews = 0;
  private o: Outside;
  private ways = new Ways();
  private aboard: Mark[] = [];
  /** Those of us on our own deck, whom men who have come over go for. */
  readonly here: Mark[] = [];
  private a = vec(); private b = vec();

  constructor(o: Outside) {
    this.o = o;
    manFoe(o.st.foes[o.foe.id], POSTS.length);
    this.muster();
  }
  muster(): void {
    this.chores.length = 0;
    this.boarded = this.landed = false;
    this.men.forEach((m, i) => {
      const post = POSTS[i];
      Object.assign(m.p, { x: post.x, y: post.y, z: post.z, vx: 0, vy: 0, vz: 0, grounded: true, yaw: 0 });
      Object.assign(m, { loose: false, armed: 0, act: 0, reel: 0, rest: 0, guard: 0, firm: 0, mark: undefined, side: i % 2 ? 1 : -1, saw: -1, errand: undefined, work: 0, over: false, leap: 0 });
      this.show(m, i);
    });
  }

  /** Once a step. `up` says who still stands, and `side` which way their posts lie. */
  step(up: (i: number) => boolean, side: number): void {
    const { st, foe } = this.o;
    this.ways.begin();
    this.aboard.length = this.here.length = 0;
    let near = false, ours = 0;
    this.landed = false;
    for (const p of st.players.values()) {
      if (st.hp[p.slot] <= 0) continue;
      if (p.frame === foe.frame) { if (p.station === STATION.NONE || p.y > RAIDER.deck - 0.2) { ours++; if (p.station !== STATION.ROPE) this.landed = true; if (!foe.ruses.unseen(p.slot)) this.aboard.push(p); } continue; }
      if (p.frame === FRAME.SHIP && p.station !== STATION.ROPE && !foe.ruses.unseen(p.slot)) this.here.push(p);
      const l = this.in(p);
      near ||= Math.abs(l.x) < RAIDER.beam + FENCE.near && l.z > RAIDER.stern - FENCE.near && l.z < RAIDER.bow + FENCE.near && l.y > -2.5 && l.y < 6;
    }
    for (const d of foe.ruses.dolls) if (d.frame === foe.frame) this.aboard.push(d); else if (d.frame === FRAME.SHIP) this.here.push(d);
    this.boarded = ours > 0 || this.aboard.length > 0;
    this.keeper = -1; if (!foe.raw && !foe.last) for (let i = 1; i < this.men.length; i++) if (up(i) && !this.men[i].over && !this.men[i].leap && (this.keeper < 0 || !foe.aces.crosser(i))) this.keeper = i;
    this.turns(up);
    if (this.chores.length) this.share(up);
    this.men.forEach((m, i) => {
      if (!up(i)) { if (m.armed || m.act || m.guard) { m.armed = m.act = m.guard = 0; this.show(m, i); } return; }
      if (this.charmed(i)) m.armed = this.o.charms.mark(i) ? WARY : 0;
      else m.armed = this.boarded || near && i !== this.keeper || m.over || this.o.beset(i) ? WARY : Math.max(0, m.armed - DT);
      m.rest = Math.max(0, m.rest - 1); m.firm = Math.max(0, m.firm - 1); m.reel = Math.max(0, m.reel - 1); m.guard = Math.max(0, m.guard - 1);
      if (m.armed || m.errand) m.loose = true;
      if (m.leap) this.fly(m); else if (m.loose) this.live(m, i, side);
      this.show(m, i);
    });
  }
  /** A player's feet, in her space. */
  private in(p: PlayerSchema): Vec3 { const w = this.o.feet(p, this.a); return worldToShip(this.o.foe.pose, w.x, w.y, w.z, this.b); }

  /** Who stays at the guns while others come over: the last of her gunners on his feet aboard her, and Rook or Nix only where there is no other, for it is their trade to come over. Nobody does once she has thrown everything in, nor where the hands are new to it. */
  keeper = -1;
  private attack = new Set<Man>();
  /** Whom each goes for, and whose turn it is. The nearest go first, and whoever has begun is let finish. */
  private turns(up: (i: number) => boolean): void {
    const off = (m: Man, q: Mark) => Math.hypot(q.x - m.p.x, q.z - m.p.z) * (isDoll(q) ? q.draws : 1), far = (m: Man) => (m.mark ? off(m, m.mark) : 99);
    // Her captain is not taken in by a pot he stands beside.
    const wise = (q: Mark, i: number, m: Man) => !i && isDoll(q) && !!q.thing && Math.hypot(q.x - m.p.x, q.z - m.p.z) < STRAW.captain;
    this.attack.clear();
    this.men.forEach((m, i) => {
      if (!up(i)) return;
      // His mates are all the enemies he knows, and he waits for nobody's leave.
      if (this.charmed(i)) { m.mark = this.o.charms.mark(i); return; }
      const about = m.over ? this.here : this.aboard;
      if (!m.mark || !about.includes(m.mark) || wise(m.mark, i, m)) m.mark = undefined;
      for (const p of about) if (!wise(p, i, m) && (!m.mark || off(m, p) + 1.2 < far(m))) m.mark = p;
      if (m.act) this.attack.add(m);
    });
    const waiting = this.men.filter((m, i) => up(i) && m.mark && !m.act && !m.reel && !m.leap && !this.charmed(i) && !this.o.beset(i)).sort((a, b) => far(a) + a.rest * 0.03 - far(b) - b.rest * 0.03);
    for (const m of waiting) if (this.attack.size < FENCE.most) this.attack.add(m);
    this.men.forEach((m, i) => { if (m.mark && this.charmed(i)) this.attack.add(m); });
  }
  /** Has one of Juno's hearts found him? */
  charmed(i: number): boolean { return this.o.charms.on(i); }
  /** The room's clock. */
  get now(): number { return this.o.st.t; }

  private live(m: Man, i: number, side: number): void {
    const { p, body } = m, post = POSTS[i];
    body.begin(p as PlayerSchema, 0);
    const by = this.o.beset(i);
    if (this.helpless(m, i)) { /* somebody else has the moving of him */ }
    else if (this.charmed(i)) { if (m.mark) this.fight(m, m.mark); else { m.act = m.guard = 0; const q = this.o.charms.look(i); if (q) body.face(body.toward(q.x, q.z)); } }
    else if (by) this.ward(m, by);
    else if (this.o.foe.tricks.at(i) || this.o.foe.aces.at(i)) { m.act = m.guard = 0; }
    else if (this.chores.length && this.duty(m, i)) { m.act = m.guard = 0; }
    else if (m.mark && m.armed) this.fight(m, m.mark);
    else if (m.armed) { m.act = 0; const q = this.nearest(); if (q) body.face(body.toward(q.x, q.z)); }
    else if (m.errand) { const { x, z, yaw } = m.errand; if (m.work === 1 || m.work === 2 || body.walk(RAIDER, this.ways, x, RAIDER.deck, z, 0.4, 0.7, DT)) body.face(yaw); }
    else {
      const x = post.crosses ? post.x * side : post.x;
      if (body.walk(RAIDER, this.ways, x, post.y, post.z, 0.12, 0.5, DT)) { p.x = approach(p.x, x, 0.02); p.z = approach(p.z, post.z, 0.02); p.vx = p.vz = 0; body.face(0); if (p.x === x && p.z === post.z) m.loose = false; }
    }
    const [input] = body.finish(0, 0, DT);
    // His head rings: half his pace, and never quite where he meant to go.
    if (this.o.plights.on(i, VERB.DAZE)) { input.mx = input.mx * DAZE.pace + DAZE.reel * Math.sin(this.o.st.t * 4.5 + i * 2); input.mz *= DAZE.pace; }
    stepPlayer(this.def(m), p, input, DT);
  }
  /** Out of the sea again, over the rail beside his place, and not yet fit to fight. */
  back(i: number, side: number): void {
    const m = this.men[i], z = POSTS[i].z;
    Object.assign(m.p, { x: side * (hullHalfWidth(RAIDER, z) - 0.7), y: deckHeight(RAIDER, z), z, vx: 0, vy: 0, vz: 0, grounded: true, yaw: -side * Math.PI / 2 });
    Object.assign(m, { loose: true, armed: 0, act: 0, reel: 50, rest: 60, guard: 0, mark: undefined, errand: undefined, work: 0, over: false, leap: 0 });
    this.show(m, i);
  }
  /** Whose planks are under him. */
  private def(m: Man): ShipDef { return m.over ? this.o.ours.def : RAIDER; }
  pose(i: number): Pose { return this.posed(this.men[i]); }
  private posed(m: Man): Pose { return m.over ? this.o.ours.pose : this.o.foe.pose; }
  /** Off one deck and on to the other: `at` is where he is now in the space he is bound for. */
  launch(i: number, over: boolean, at: Vec3, x: number, y: number, z: number, /** seconds, for one who swims it */ under = 0): void {
    const m = this.men[i];
    Object.assign(m.from, at); m.to.x = x; m.to.y = y; m.to.z = z;
    Object.assign(m, { over, leap: DT, dives: under > 0, air: under || Math.max(LEAP, Math.hypot(x - at.x, z - at.z) / SWING), loose: true, armed: WARY, act: 0, guard: 0, mark: undefined, rest: 30 });
    Object.assign(m.p, at, { yaw: Math.atan2(x - at.x, z - at.z), vx: 0, vy: 0, vz: 0, grounded: false });
  }
  private fly(m: Man): void {
    const { p, from, to } = m, k = Math.min(1, m.leap);
    p.x = from.x + (to.x - from.x) * k; p.z = from.z + (to.z - from.z) * k; p.y = from.y + (to.y - from.y) * k + 5.6 * k * (1 - k);
    // Over the rail, down, along under the waves, and up over ours.
    if (m.dives) { const deep = smoothstep(0.12, 0.3, k) * (1 - smoothstep(0.78, 0.92, k)); p.y = (from.y + (to.y - from.y) * k) * (1 - deep) - 2.2 * deep + 1.5 * (hump(k / 0.2) + hump((1 - k) / 0.16)); }
    p.grounded = k >= 1; m.leap = k >= 1 ? 0 : m.leap + DT / m.air;
  }
  /** Held, blinded, or dragged about by one of ours: then his own will counts for nothing. */
  private helpless(m: Man, i: number): boolean {
    const { plights } = this.o, foe = this.posed(m), { p } = m, held = plights.on(i, VERB.HOLD) > 0, blind = plights.on(i, VERB.BLIND) > 0, w = shipToWorld(foe, p.x, p.y, p.z, this.a);
    if (plights.drift(i, w.x, w.z, this.drag, 1)) {
      const s = Math.sin(foe.heading), c = Math.cos(foe.heading);
      p.vx = c * this.drag.x - s * this.drag.z; p.vz = s * this.drag.x + c * this.drag.z;
    } else if (!held && !blind) return false;
    m.act = m.guard = 0; m.reel = Math.max(m.reel, 6);
    // He gropes about, this way and that.
    if (!blind || held) return true;
    m.body.drift(Math.sin(i * 2 + this.o.st.t * 1.7), Math.cos(i + this.o.st.t * 1.3), 0.3);
    // With one of us about he strikes at where he thinks he heard somebody, and hits nothing.
    if (m.armed && Math.floor((this.o.st.t + i * 0.6) / FLAILS) !== Math.floor((this.o.st.t - DT + i * 0.6) / FLAILS)) { p.yaw = wrapAngle(p.yaw + (this.o.random() - 0.5) * 4); this.hew(i); }
    return true;
  }
  /** Who sees to what: the nearest man who has his hands free, and the captain only when there is nobody else. */
  private share(up: (i: number) => boolean): void {
    const free = (i: number): boolean => up(i) && !this.men[i].over && !this.charmed(i) && !this.o.plights.on(i, VERB.HOLD) && !this.o.plights.on(i, VERB.BLIND);
    for (const c of this.chores) {
      if (c.man >= 0 && free(c.man)) continue;
      let best = 99; c.man = -1;
      // Whatever may go up in their faces they shrink from, until one of them finds the heart for it. He begins from the beginning.
      if (c.shun) c.left = c.need;
      if ((c.nerve -= DT) > 0) continue;
      this.men.forEach((m, i) => {
        if (!free(i) || this.chores.some((o) => o.man === i)) return;
        const far = Math.hypot(m.p.x - c.x, m.p.z - c.z) + (i ? 0 : 40);
        if (far < best) { best = far; c.man = i; }
      });
      if (c.man >= 0) { const m = this.men[c.man]; m.loose = true; m.armed = Math.max(m.armed, 1); }
    }
    for (const c of this.chores) if (c.shun) this.men.forEach((m, i) => { if (up(i) && i && !m.over && Math.hypot(m.p.x - c.x, m.p.z - c.z) < c.shun) { m.loose = true; m.armed = Math.max(m.armed, 1); } });
  }
  /** Is he about something more pressing than the fight? */
  private duty(m: Man, i: number): boolean {
    // On our deck he can do nothing about hers.
    if (m.over) return false;
    const { p, body } = m;
    // Somebody's sword is nearer than any rope.
    if (m.mark && !m.reel && Math.hypot(m.mark.x - p.x, m.mark.z - p.z) < 1.9) return false;
    const own = this.chores.findIndex((c) => c.man === i);
    if (own >= 0) {
      const c = this.chores[own];
      // Hit with his arms round a keg, he lets go of it and must take hold again.
      if (m.reel) { if (c.shun) c.left = c.need; return false; }
      m.armed = Math.max(m.armed, 0.5);
      if (!body.walk(RAIDER, this.ways, c.x, c.y, c.z, 1, 1, DT) && Math.hypot(c.x - p.x, c.z - p.z) > 1.4) return true;
      body.face(Math.atan2(c.x - p.x, c.z - p.z));
      if (this.hews++ % 34 === 0) this.hew(i);
      if ((c.left -= DT) <= 0) { this.chores.splice(own, 1); c.done(i); }
      return true;
    }
    for (const c of this.chores) if (c.shun && Math.hypot(c.x - p.x, c.z - p.z) < c.shun) { body.face(Math.atan2(p.x - c.x, p.z - c.z)); body.drift(p.x - c.x || 0.1, p.z - c.z, 1); return true; }
    return false;
  }
  /** Has he a line to cut, or the like? */
  busy(i: number): boolean { return this.o.foe.tricks.at(i) || this.o.foe.aces.at(i) || this.chores.some((c) => c.man === i); }
  /** The nearest man within `reach` of a spot who has his hands and his wits about him, or -1. */
  beside(x: number, z: number, reach: number, up: (i: number) => boolean): number {
    let best = -1;
    this.men.forEach((m, i) => { const far = Math.hypot(m.p.x - x, m.p.z - z); if (far < reach && up(i) && !m.over && m.armed && !m.reel && !this.charmed(i)) { reach = far; best = i; } });
    return best;
  }
  /** One stroke of his blade at something that is not one of us. */
  hew(i: number): void { const s = this.o.st.foes[this.o.foe.id].fencers[i]; s.cut = CUT.CLEAVE; s.blows = (s.blows + 1) & 255; }
  private drag = { x: 0, z: 0 };
  /** Something has been laid on him. A hard shove takes him off his feet. */
  shaken(i: number, verb: number, force: number): void {
    const m = this.men[i];
    if (m.leap) return;
    m.loose = true; m.act = m.guard = 0;
    if (verb !== VERB.PUSH && verb !== VERB.PULL) return;
    m.reel = Math.max(m.reel, FENCE.reel);
    if (m.p.grounded && force >= 4) { m.p.vy = Math.min(4, force * 0.4); m.p.grounded = false; }
  }
  private spot = vec();
  /** The nearest of us who is not aboard, in her space. */
  private nearest(): Vec3 | undefined {
    let best = 12, any = false;
    for (const p of this.o.st.players.values()) {
      if (this.o.st.hp[p.slot] <= 0 || p.frame === this.o.foe.frame || this.o.foe.ruses.unseen(p.slot)) continue;
      const l = this.in(p), far = Math.max(0, Math.abs(l.x) - RAIDER.beam);
      if (far < best) { best = far; any = true; Object.assign(this.spot, l); }
    }
    return any ? this.spot : undefined;
  }

  private fight(m: Man, q: Mark): void {
    const { p, body } = m, { random } = this.o, dx = q.x - p.x, dz = q.z - p.z, far = Math.hypot(dx, dz) || 0.01, yaw = Math.atan2(dx, dz), level = Math.abs(q.y - p.y) < 1.1, hers = this.attack.has(m);
    // Nobody stands in another man's boots.
    for (const o of this.men) if (o !== m && o.mark) { const ox = p.x - o.p.x, oz = p.z - o.p.z, off = Math.hypot(ox, oz); if (off < 1.3) body.drift(ox || 0.1, oz, 0.45 * (1.3 - off)); }
    if (m.reel) { m.act = 0; if (m.reel > 40) body.drift(-dx, -dz, 0.3); return; }
    if (m.act) return this.stroke(m, q, far, yaw, level);
    body.face(yaw);
    // One of ours is on its way: sometimes he has his blade up in time.
    if (q.item === ITEM.SWORD && q.charge && q.blows !== m.saw && far < 3 && Math.abs(wrapAngle(q.yaw - yaw + Math.PI)) < 0.9) {
      m.saw = q.blows;
      if (!m.guard && random() < FENCE.guards) { m.guard = FENCE.up; m.rest = Math.max(m.rest, 8); }
    }
    if (hers && !m.rest && !m.guard && far < FENCE.at && level) { this.begin(m, random() < 0.22 ? CUT.CLEAVE : random() < 0.5 ? CUT.FALL : CUT.BACK); return; }
    const like = !hers ? FENCE.ring : m.rest > 25 ? 2.3 : 1.35;
    if (!level || far > like + 0.9) body.walk(this.def(m), this.ways, q.x, q.y, q.z, like, FENCE.pace, DT);
    else if (far > like) body.drift(dx, dz, FENCE.pace * 0.8);
    else if (far < like - 0.35) body.drift(-dx, -dz, FENCE.pace * 0.7);
    // Waiting his turn he works his way round to your side.
    if (!hers || m.rest) { if (random() < DT * 0.4) m.side = -m.side; body.drift(dz * m.side, -dx * m.side, 0.3); }
  }
  /** One of his own has gone for him. He will not strike back, but he gives ground and gets his blade up when he can. */
  private ward(m: Man, by: { x: number; z: number; act: number }): void {
    const { p, body } = m, dx = by.x - p.x, dz = by.z - p.z;
    m.act = 0;
    if (m.reel) return;
    body.face(Math.atan2(dx, dz));
    if (by.act === 1 && !m.guard && this.o.random() < FENCE.guards) m.guard = FENCE.up * 2;
    if (Math.hypot(dx, dz) < 1.6) body.drift(-dx, -dz, 0.3);
  }
  private begin(m: Man, cut: number): void { m.act = 1; m.cut = cut; m.struck = false; m.guard = 0; }
  private stroke(m: Man, q: Mark, far: number, yaw: number, level: boolean): void {
    const { p, body } = m, { random } = this.o, k = strokeOf(m.cut, HAND.RAIDER), heavy = m.cut === CUT.CLEAVE;
    m.act++;
    // He follows you while he draws back. For the last part of it he has made up his mind, and you may step aside.
    body.face(m.act < k.wind - 7 ? yaw : p.yaw);
    if (m.act < k.wind && far > 1.3) body.drift(Math.sin(p.yaw), Math.cos(p.yaw), 0.42);
    if (!m.struck && m.act >= k.wind + k.sweep * 0.5) {
      m.struck = true;
      const reaches = far < FENCE.reach && level && Math.abs(wrapAngle(yaw - p.yaw)) < FENCE.arc;
      if (reaches && isDoll(q)) { const way = p.yaw + this.posed(m).heading, out = heavy ? 5 : 2.6; q.hit(k.damage, Math.sin(way) * out, Math.cos(way) * out); }
      else if (reaches && !isDoll(q)) {
        const me = shipToWorld(this.posed(m), p.x, p.y, p.z, this.a), x = me.x, z = me.z, you = this.o.feet(q, this.b);
        this.o.hit(q, {
          by: k.damage, dx: x - you.x, dz: z - you.z, out: heavy ? 5 : 2.6, up: heavy ? 2 : 0, heavy,
          met: (how) => { if (how === MET.CLEAN) { m.reel = FENCE.reel; m.act = 0; } },
          still: () => q.frame === (m.over ? FRAME.SHIP : this.o.foe.frame) && Math.hypot(q.x - p.x, q.z - p.z) < FENCE.reach + 0.5,
        });
      }
    }
    if (m.act < k.next) return;
    if (!heavy && far < FENCE.at + 0.3 && level && random() < 0.55) return this.begin(m, m.cut === CUT.FALL ? CUT.BACK : CUT.CLEAVE);
    m.act = 0; m.rest = 14 + Math.floor(random() * 38);
  }

  /** Our steel, or a ball, has found him. `x` and `z` point the way it was going, in the world. Gives how much of it went home. */
  struck(i: number, x: number, z: number, shot: boolean, damage: number): number {
    const m = this.men[i], s = Math.sin(this.posed(m).heading), c = Math.cos(this.posed(m).heading), lx = c * x - s * z, lz = s * x + c * z;
    if (m.guard && !shot && meets({ guard: 99, yaw: m.p.yaw }, -lx, -lz) !== MET.NOT) {
      // Turned, and he comes straight back at you. A heavy cut beats his blade down.
      const heavy = damage >= strokeOf(CUT.CLEAVE, false).damage;
      this.o.send('met', { t: this.o.st.t, slot: manSlot(this.o.foe.id, i), how: MET.TURNED, heavy });
      m.guard = 0; m.rest = 0;
      if (heavy) m.reel = FENCE.flinch * 2;
      return heavy ? WARD.heavy : WARD.through;
    }
    if (!m.loose || m.leap) return 1;
    m.p.vx += lx; m.p.vz += lz;
    const v = Math.hypot(m.p.vx, m.p.vz); if (v > 6) { m.p.vx *= 6 / v; m.p.vz *= 6 / v; }
    if (!m.firm) { m.firm = FENCE.firm; m.reel = Math.max(m.reel, FENCE.flinch); m.act = 0; }
    // On his guard and moving with it, he takes less from an edge than a man caught standing.
    return shot || m.reel > FENCE.flinch * 2 ? 1 : FENCE.gives;
  }
  /** His eyes, in the world: for whoever aims at him. */
  eyes(i: number, out: Vec3): Vec3 { const m = this.men[i], { p } = m; return shipToWorld(this.posed(m), p.x, p.y + EYE, p.z, out); }
  /** Who is at his post, with his musket or his wheel. */
  posted(i: number): boolean { return !this.men[i].loose; }

  /** Off to work, away from his post, until he is called back. */
  send(i: number, x: number, z: number, yaw: number, work: number): void {
    const m = this.men[i];
    if (m.errand) { m.errand.x = x; m.errand.z = z; m.errand.yaw = yaw; } else m.errand = { x, z, yaw };
    m.work = work;
  }
  /** The captain has a musket: 3, or 4 while he levels it. */
  gun(work: number): void { if (this.men[0].work !== work) { this.men[0].work = work; this.show(this.men[0], 0); } }
  recall(i: number): void { const m = this.men[i]; m.errand = undefined; m.work = 0; this.show(m, i); }

  private show(m: Man, i: number): void {
    const s = this.o.st.foes[this.o.foe.id].fencers[i], put = <K extends keyof ManSchema>(k: K, v: ManSchema[K]): void => { if (s[k] !== v) s[k] = v; };
    put('plight', this.o.plights.bits(i)); put('loose', m.loose); put('armed', m.armed > 0); put('work', m.armed > 0 && m.work < 3 ? 0 : m.work); put('over', m.over);
    if (!m.loose) return;
    put('x', m.p.x); put('y', m.p.y); put('z', m.p.z); put('yaw', m.p.yaw); put('guard', m.guard > 0);
    if (m.act === 1) { put('cut', m.cut); s.blows = (s.blows + 1) & 255; }
  }
}
