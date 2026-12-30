import {
  CUT, DT, EYE, FENCE, FRAME, manSlot, ITEM, MET, RAIDER, RAIDER_POSTS, STATION, WARD, approach, meets, shipToWorld, stepPlayer, strokeOf, worldToShip, wrapAngle, HAND,
  type PlayerState, type Vec3,
} from '@dreadmates/shared';
import type { Blow } from './blows.ts';
import { Body } from './brain/body.ts';
import { Ways } from './brain/way.ts';
import { type Foe, manFoe } from './foe.ts';
import type { ManSchema, PlayerSchema, VoyageState } from './schema.ts';

const POSTS = RAIDER_POSTS(RAIDER);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Seconds they stay on their guard after the last of us is gone. */
const WARY = 4;

/** One of them: a body like a player's, in her own space, and what his sword arm is at. */
interface Man {
  p: PlayerState; body: Body; loose: boolean; armed: number;
  /** Steps into the present stroke, 0 for none, and whether it has landed yet. */
  act: number; cut: number; struck: boolean;
  /** Steps left of standing open, of breath to be drawn, of his guard, and of not being stopped by a cut. */
  reel: number; rest: number; guard: number; firm: number;
  mark: PlayerSchema | undefined; side: number;
  /** Which of our strokes he has already made up his mind about. */
  saw: number;
  /** Where he has been sent to work, and what he is seen at there. */
  errand: { x: number; z: number; yaw: number } | undefined; work: number;
}
interface Outside { st: VoyageState; foe: Foe; hit: (p: PlayerSchema, b: Blow) => void; feet: (p: PlayerSchema, out: Vec3) => Vec3; random: () => number; send: (type: string, m: unknown) => void }

/**
 * The raider's crew with steel in their hands. They leave their posts when one of us comes aboard, close in, and take turns: two at most
 * strike at a time while the others wait their chance. Every blow is shown long before it falls, so a raised guard is worth something.
 */
export class Fencers {
  readonly men: Man[] = POSTS.map(() => ({
    p: { frame: FRAME.SHIP, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, station: STATION.NONE, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 },
    body: new Body(), loose: false, armed: 0, act: 0, cut: 0, struck: false, reel: 0, rest: 0, guard: 0, firm: 0, mark: undefined, side: 1, saw: -1, errand: undefined, work: 0,
  }));
  /** Somebody of ours is on her deck. */
  boarded = false;
  /** And has feet there: not still on Rook's rope, or on the way over. */
  landed = false;
  private o: Outside;
  private ways = new Ways();
  private aboard: PlayerSchema[] = [];
  private a = vec(); private b = vec();

  constructor(o: Outside) {
    this.o = o;
    manFoe(o.st.foes[o.foe.id], POSTS.length);
    this.muster();
  }
  muster(): void {
    this.boarded = this.landed = false;
    this.men.forEach((m, i) => {
      const post = POSTS[i];
      Object.assign(m.p, { x: post.x, y: post.y, z: post.z, vx: 0, vy: 0, vz: 0, grounded: true, yaw: 0 });
      Object.assign(m, { loose: false, armed: 0, act: 0, reel: 0, rest: 0, guard: 0, firm: 0, mark: undefined, side: i % 2 ? 1 : -1, saw: -1, errand: undefined, work: 0 });
      this.show(m, i);
    });
  }

  /** Once a step. `up` says who still stands, and `side` which way their posts lie. */
  step(up: (i: number) => boolean, side: number): void {
    const { st, foe } = this.o;
    this.ways.begin();
    this.aboard.length = 0;
    let near = false;
    for (const p of st.players.values()) {
      if (st.hp[p.slot] <= 0) continue;
      if (p.frame === foe.frame) { if (p.station === STATION.NONE || p.y > RAIDER.deck - 0.2) this.aboard.push(p); continue; }
      const l = this.in(p);
      near ||= Math.abs(l.x) < RAIDER.beam + FENCE.near && l.z > RAIDER.stern - FENCE.near && l.z < RAIDER.bow + FENCE.near && l.y > -2.5 && l.y < 6;
    }
    this.boarded = this.aboard.length > 0; this.landed = this.aboard.some((p) => p.station !== STATION.ROPE);
    this.turns(up);
    this.men.forEach((m, i) => {
      if (!up(i)) { if (m.armed || m.act || m.guard) { m.armed = m.act = m.guard = 0; this.show(m, i); } return; }
      m.armed = this.boarded || near ? WARY : Math.max(0, m.armed - DT);
      m.rest = Math.max(0, m.rest - 1); m.firm = Math.max(0, m.firm - 1); m.reel = Math.max(0, m.reel - 1); m.guard = Math.max(0, m.guard - 1);
      if (m.armed || m.errand) m.loose = true;
      if (m.loose) this.live(m, i, side);
      this.show(m, i);
    });
  }
  /** A player's feet, in her space. */
  private in(p: PlayerSchema): Vec3 { const w = this.o.feet(p, this.a); return worldToShip(this.o.foe.pose, w.x, w.y, w.z, this.b); }

  private attack = new Set<Man>();
  /** Whom each goes for, and whose turn it is. The nearest go first, and whoever has begun is let finish. */
  private turns(up: (i: number) => boolean): void {
    const far = (m: Man) => (m.mark ? Math.hypot(m.mark.x - m.p.x, m.mark.z - m.p.z) : 99);
    this.attack.clear();
    this.men.forEach((m, i) => {
      if (!up(i)) return;
      if (!m.mark || !this.aboard.includes(m.mark)) m.mark = undefined;
      for (const p of this.aboard) if (!m.mark || Math.hypot(p.x - m.p.x, p.z - m.p.z) + 1.2 < far(m)) m.mark = p;
      if (m.act) this.attack.add(m);
    });
    const waiting = this.men.filter((m, i) => up(i) && m.mark && !m.act && !m.reel).sort((a, b) => far(a) + a.rest * 0.03 - far(b) - b.rest * 0.03);
    for (const m of waiting) if (this.attack.size < FENCE.most) this.attack.add(m);
  }

  private live(m: Man, i: number, side: number): void {
    const { p, body } = m, post = POSTS[i];
    body.begin(p as PlayerSchema, 0);
    if (m.mark && m.armed) this.fight(m, m.mark);
    else if (m.armed) { m.act = 0; const q = this.nearest(); if (q) body.face(body.toward(q.x, q.z)); }
    else if (m.errand) { const { x, z, yaw } = m.errand; if (m.work || body.walk(RAIDER, this.ways, x, RAIDER.deck, z, 0.4, 0.7, DT)) body.face(yaw); }
    else {
      const x = post.crosses ? post.x * side : post.x;
      if (body.walk(RAIDER, this.ways, x, post.y, post.z, 0.12, 0.5, DT)) { p.x = approach(p.x, x, 0.02); p.z = approach(p.z, post.z, 0.02); p.vx = p.vz = 0; body.face(0); if (p.x === x && p.z === post.z) m.loose = false; }
    }
    const [input] = body.finish(0, 0, DT);
    stepPlayer(RAIDER, p, input, DT);
  }
  private spot = vec();
  /** The nearest of us who is not aboard, in her space. */
  private nearest(): Vec3 | undefined {
    let best = 12, any = false;
    for (const p of this.o.st.players.values()) {
      if (this.o.st.hp[p.slot] <= 0 || p.frame === this.o.foe.frame) continue;
      const l = this.in(p), far = Math.max(0, Math.abs(l.x) - RAIDER.beam);
      if (far < best) { best = far; any = true; Object.assign(this.spot, l); }
    }
    return any ? this.spot : undefined;
  }

  private fight(m: Man, q: PlayerSchema): void {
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
    if (!level || far > like + 0.9) body.walk(RAIDER, this.ways, q.x, q.y, q.z, like, FENCE.pace, DT);
    else if (far > like) body.drift(dx, dz, FENCE.pace * 0.8);
    else if (far < like - 0.35) body.drift(-dx, -dz, FENCE.pace * 0.7);
    // Waiting his turn he works his way round to your side.
    if (!hers || m.rest) { if (random() < DT * 0.4) m.side = -m.side; body.drift(dz * m.side, -dx * m.side, 0.3); }
  }
  private begin(m: Man, cut: number): void { m.act = 1; m.cut = cut; m.struck = false; m.guard = 0; }
  private stroke(m: Man, q: PlayerSchema, far: number, yaw: number, level: boolean): void {
    const { p, body } = m, { random } = this.o, k = strokeOf(m.cut, HAND.RAIDER), heavy = m.cut === CUT.CLEAVE;
    m.act++;
    // He follows you while he draws back. For the last part of it he has made up his mind, and you may step aside.
    body.face(m.act < k.wind - 7 ? yaw : p.yaw);
    if (m.act < k.wind && far > 1.3) body.drift(Math.sin(p.yaw), Math.cos(p.yaw), 0.42);
    if (!m.struck && m.act >= k.wind + k.sweep * 0.5) {
      m.struck = true;
      if (far < FENCE.reach && level && Math.abs(wrapAngle(yaw - p.yaw)) < FENCE.arc) {
        const me = shipToWorld(this.o.foe.pose, p.x, p.y, p.z, this.a), x = me.x, z = me.z, you = this.o.feet(q, this.b);
        this.o.hit(q, {
          by: k.damage, dx: x - you.x, dz: z - you.z, out: heavy ? 5 : 2.6, up: heavy ? 2 : 0, heavy,
          met: (how) => { if (how === MET.CLEAN) { m.reel = FENCE.reel; m.act = 0; } },
          still: () => q.frame === this.o.foe.frame && Math.hypot(q.x - p.x, q.z - p.z) < FENCE.reach + 0.5,
        });
      }
    }
    if (m.act < k.next) return;
    if (!heavy && far < FENCE.at + 0.3 && level && random() < 0.55) return this.begin(m, m.cut === CUT.FALL ? CUT.BACK : CUT.CLEAVE);
    m.act = 0; m.rest = 14 + Math.floor(random() * 38);
  }

  /** Our steel, or a ball, has found him. `x` and `z` point the way it was going, in the world. Gives how much of it went home. */
  struck(i: number, x: number, z: number, shot: boolean, damage: number): number {
    const m = this.men[i], s = Math.sin(this.o.foe.heading), c = Math.cos(this.o.foe.heading), lx = c * x - s * z, lz = s * x + c * z;
    if (m.guard && !shot && meets({ guard: 99, yaw: m.p.yaw }, -lx, -lz) !== MET.NOT) {
      // Turned, and he comes straight back at you. A heavy cut beats his blade down.
      const heavy = damage >= strokeOf(CUT.CLEAVE, false).damage;
      this.o.send('met', { t: this.o.st.t, slot: manSlot(this.o.foe.id, i), how: MET.TURNED, heavy });
      m.guard = 0; m.rest = 0;
      if (heavy) m.reel = FENCE.flinch * 2;
      return heavy ? WARD.heavy : WARD.through;
    }
    if (!m.loose) return 1;
    m.p.vx += lx; m.p.vz += lz;
    const v = Math.hypot(m.p.vx, m.p.vz); if (v > 6) { m.p.vx *= 6 / v; m.p.vz *= 6 / v; }
    if (!m.firm) { m.firm = FENCE.firm; m.reel = Math.max(m.reel, FENCE.flinch); m.act = 0; }
    // On his guard and moving with it, he takes less from an edge than a man caught standing.
    return shot || m.reel > FENCE.flinch * 2 ? 1 : FENCE.gives;
  }
  /** His eyes, in the world: for whoever aims at him. */
  eyes(i: number, out: Vec3): Vec3 { const { p } = this.men[i]; return shipToWorld(this.o.foe.pose, p.x, p.y + EYE, p.z, out); }
  /** Who is at his post, with his musket or his wheel. */
  posted(i: number): boolean { return !this.men[i].loose; }

  /** Off to work, away from his post, until he is called back. */
  send(i: number, x: number, z: number, yaw: number, work: number): void {
    const m = this.men[i];
    if (m.errand) { m.errand.x = x; m.errand.z = z; m.errand.yaw = yaw; } else m.errand = { x, z, yaw };
    m.work = work;
  }
  recall(i: number): void { const m = this.men[i]; m.errand = undefined; m.work = 0; this.show(m, i); }

  private show(m: Man, i: number): void {
    const s = this.o.st.foes[this.o.foe.id].fencers[i], put = <K extends keyof ManSchema>(k: K, v: ManSchema[K]): void => { if (s[k] !== v) s[k] = v; };
    put('loose', m.loose); put('armed', m.armed > 0); put('work', m.armed > 0 ? 0 : m.work);
    if (!m.loose) return;
    put('x', m.p.x); put('y', m.p.y); put('z', m.p.z); put('yaw', m.p.yaw); put('guard', m.guard > 0);
    if (m.act === 1) { put('cut', m.cut); s.blows = (s.blows + 1) & 255; }
  }
}
