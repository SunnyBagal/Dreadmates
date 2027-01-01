import {
  EYE, FRAME, ITEM, MEN, VERB, RAIDER, manSlot, foeOf, RAIDERS, RAIDER_POSTS, sidestep, MAN_HEAD, approach, flyBall, gunOf, hitsHead, passes, shipToWorld, wields, worldToShip, worldY, wrapAngle,
  type Pose, type Sea, type ShipDef, type Timber, type Vec3,
} from '@dreadmates/shared';
import { Past, type ShotNews } from './arsenal.ts';
import type { Blow } from './blows.ts';
import { BOARD, Boarders } from './boarders.ts';
import { Charms } from './charm.ts';
import { Menders } from './menders.ts';
import type { Foe } from './foe.ts';
import { Fencers } from './fencers.ts';
import { Plights } from './plights.ts';
import type { Doll, Mark } from './ruses.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';
import { KIND, type Hit, type Targets } from './targets.ts';

const POSTS = RAIDER_POSTS(RAIDER);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** How much of what the heroes do to them each feels: her captain stands firmer than his men. */
const FEELS = [0.6, 1, 1, 1];
interface Moment { on: boolean; pose: Pose; at: Vec3[]; /** Which of them were on our deck, and how it lay. */ over: boolean[]; ours: Pose; low: boolean[] }

/** One raider's crew: a captain at the wheel and three with muskets, who cross to our side of her, take aim, and fire now and then. */
export class Raiders implements Targets {
  readonly kind = KIND.MEN;
  /** What the heroes are doing to each of them. */
  readonly plights = new Plights(POSTS.length);
  private hp = POSTS.map(() => 0);
  /** Where each of them is, and what he does once there is steel to be used. */
  readonly fencers: Fencers;
  private menders: Menders; private boarders: Boarders;
  /** Whom Juno has turned against the others. */
  readonly charms: Charms;
  /** Seconds each still keeps his head down behind the rail, before he will think of it again, and how long a rifle has been on him. */
  private low = POSTS.map(() => 0); private bold = POSTS.map(() => 0); private felt = POSTS.map(() => 0);
  /** Her captain has picked up a fallen man's musket, or is on his way to it. */
  private armed = false; private fetching = 0;
  /** Are any of them on our deck? */
  get aboard(): boolean { return this.fencers.men.some((m, i) => m.over && this.hp[i] > 0); }
  /** Is nobody left who could sail her? One who is swimming back to her still counts. */
  get deserted(): boolean { return this.hp.every((n, i) => n <= 0 && !(this.swims[i] > 0)); }
  /** Is there a hand on her wheel? */
  get steered(): boolean { return this.hp[0] > 0 ? !this.fetching && !this.charms.on(0) : this.helm > 0 && this.hp[this.helm] > 0 && this.reached; }
  /** Which gunner has taken a fallen captain's wheel, or 0, whether he is at it yet, and how long nobody has had it. */
  private helm = 0; private reached = false; private vacant = 0;
  /** Does this one still stand? */
  readonly up = (i: number): boolean => this.hp[i] > 0;
  private wait = POSTS.map(() => 9);
  private past = new Past<Moment>(() => ({ on: false, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, at: POSTS.map(vec), over: POSTS.map(() => false), low: POSTS.map(() => false), ours: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 } }));
  private sea?: Sea;
  /** Their ship, and all there are. */
  readonly foe: Foe; private foes: readonly Foe[];
  private st: VoyageState;
  private wood: Timber[];
  private send: (type: string, m: unknown) => void;
  private hurt: (p: PlayerSchema, by: number) => void;
  private random: () => number;
  private a = vec(); private b = vec(); private c = vec(); private d = vec();

  constructor(st: VoyageState, def: ShipDef, foe: Foe, foes: readonly Foe[], send: (type: string, m: unknown) => void, hurt: (p: PlayerSchema, by: number) => void, random: () => number = Math.random, cut: (p: PlayerSchema, b: Blow) => void = () => {}) {
    this.st = st; this.foe = foe; this.foes = foes; this.send = send; this.hurt = hurt; this.random = random;
    this.wood = [{ def, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 } }];
    this.charms = new Charms(this, POSTS.length, foes, send, random);
    this.fencers = new Fencers({ st, foe, send, random, plights: this.plights, charms: this.charms, beset: (i) => { for (const f of foes) { const by = f.crew?.charms.against(this, i); if (by) return by; } return undefined; }, hit: cut, ours: this.wood[0], feet: (p, out) => this.feet(p, this.wood[0].pose, out) });
    this.menders = new Menders(foe, this.fencers);
    this.boarders = new Boarders(foe, this.fencers, send, (i) => { this.wound(i, 1e4); });
  }
  /** A new raider, with a full crew. */
  muster(): void {
    this.hp.fill(RAIDERS.health); this.hp[0] = RAIDERS.captain;
    this.wait = POSTS.map((_, i) => 3 + i * 1.7 + this.random() * 2);
    this.sore = 0; this.past.clear(); this.plights.clear(); this.swims.fill(0);
    this.low.fill(0); this.bold.fill(0); this.felt.fill(0); this.armed = false; this.fetching = 0; this.helm = this.vacant = 0; this.reached = false; this.fencers.gun(0);
    this.fencers.muster(); this.menders.reset(); this.boarders.reset(); this.charms.reset();
    this.foe.men = MEN.all;
  }
  /** Seconds for which a gunner of hers who has just been hit spoils the aim of her guns. */
  sore = 0;
  /** Gunners at their places, 0 to 3: her guns are only as quick as the hands that serve them. */
  get hands(): number { let n = 0; for (let i = 1; i < POSTS.length; i++) if (this.hp[i] > 0 && this.fencers.posted(i)) n++; return n; }
  /** Something stands between their muskets and us: how far along the way a ball meets it, or 2. */
  cover: (a: Vec3, b: Vec3) => number = () => 2;
  /** Has Juno every one of them who still stands? */
  get besotted(): boolean { return this.hp.some((n, i) => n > 0 && this.charms.on(i)) && this.hp.every((n, i) => n <= 0 || this.charms.on(i)); }
  /** How much of this one is left, 0 to 1. */
  health(i: number): number { return Math.max(0, this.hp[i]) / (i ? RAIDERS.health : RAIDERS.captain); }
  /** And in points. */
  left(i: number): number { return this.hp[i]; }
  /** Is he fit to come over to us? */
  game(i: number): boolean { return !this.charms.on(i) && this.fencers.keeper !== i && !this.boarders.beaten(i) && this.health(i) >= BOARD.enough; }
  /** What everyone may see of it, in hundredths. A man on his feet has at least one. */
  private tell(): void { const all = this.st.foes[this.foe.id].fencers; for (let i = 0; i < POSTS.length; i++) { const n = Math.ceil(this.health(i) * 100); if (all[i].hp !== n) all[i].hp = n; } }
  /** So much back for each who still stands. */
  feed(by: number): void { for (let i = 0; i < POSTS.length; i++) if (this.hp[i] > 0) this.hp[i] = Math.min(i ? RAIDERS.health : RAIDERS.captain, this.hp[i] + by); }
  /** Everybody fed, and whoever has been felled on his feet again with this share of himself. Not those who went over the side of ours. */
  rouse(share: number): void {
    this.feed(1e3);
    for (let i = 0; i < POSTS.length; i++) if (this.hp[i] <= 0 && !this.fencers.men[i].over) { this.hp[i] = share * (i ? RAIDERS.health : RAIDERS.captain); this.wait[i] = RAIDERS.every; this.bit(1 << i, true); }
  }
  private bit(b: number, on: boolean): void { const { foe } = this, m = on ? foe.men | b : foe.men & ~b; if (m !== foe.men) foe.men = m; }

  /** Once a step. `there` is false when she is not about, and `quiet` holds their fire. */
  step(there: boolean, quiet: boolean, ours: Pose, sea: Sea, dt: number): void {
    const foe = this.foe.pose; this.sore = Math.max(0, this.sore - dt);
    this.sea = sea; this.wood[0].pose = ours;
    if (there) {
      worldToShip(foe, ours.x, ours.y, ours.z, this.a);
      // Only change sides when we are clearly round there, so they do not dither while she crosses our bow.
      if (Math.abs(this.a.x) > 4) this.bit(MEN.port, this.a.x > 0);
      const side = this.foe.men & MEN.port ? 1 : -1;
      this.plights.step(dt); this.climb(side, dt);
      for (let i = 0; i < POSTS.length; i++) { const burn = this.plights.on(i, VERB.BURN); if (burn && this.hp[i] > 0) this.wound(i, burn * dt); }
      this.relieve(dt);
      this.menders.step(this.spare, side);
      this.boarders.step(this.up, this.wood[0], (n) => this.health(n), this.st.tornado?.held === this.foe.id + 2);
      this.charms.step(this.wood[0], sea, dt);
      this.fencers.step(this.up, side); this.tell();
      this.fetch(dt);
      POSTS.forEach((post, i) => {
        if (!(post.crosses || this.armed) || this.hp[i] <= 0) return;
        const to = post.crosses ? post.x * side : post.x, p = this.fencers.men[i].p, here = this.fencers.posted(i), low = this.ducks(i, here, dt);
        if (here) { p.x = approach(p.x, to, RAIDERS.walk * dt); if (i && !low && !quiet) p.z = approach(p.z, post.z + sidestep(this.foe.id, i, this.st.t), RAIDERS.walk * 0.6 * dt); }
        const mark = quiet || this.foe.adrift || !here || p.x !== to || this.plights.on(i, VERB.BLIND) || low || this.foe.tricks.at(i) || this.foe.aces.at(i) ? undefined : this.mark(ours, i);
        // Nobody to shoot at: he waits with his musket down, ready to take aim.
        this.wait[i] = mark ? this.wait[i] - dt : Math.max(this.wait[i], RAIDERS.aim + 0.5);
        const levels = mark !== undefined && this.wait[i] < RAIDERS.aim || this.charms.levels(i);
        if (i) this.bit(MEN.aim << (i - 1), levels); else this.fencers.gun(levels ? 4 : 3);
        if (!mark || this.wait[i] > 0) return;
        this.wait[i] = RAIDERS.every + this.random() * RAIDERS.vary;
        this.fire(i, mark, ours, sea);
      });
    }
    const m = this.past.next();
    m.on = there; Object.assign(m.pose, foe); Object.assign(m.ours, ours);
    m.at.forEach((at, i) => { const { p: { x, y, z }, over } = this.fencers.men[i]; m.over[i] = over; m.low[i] = this.low[i] > 0; at.x = x; at.y = y; at.z = z; });
  }

  /** Somebody has a rifle on him: as often as not he sees it, and gets his head down for a moment. Then he cannot shoot either. */
  private ducks(i: number, here: boolean, dt: number): boolean {
    if (!i) return false;
    this.low[i] = here ? Math.max(0, this.low[i] - dt) : 0; this.bold[i] = Math.max(0, this.bold[i] - dt);
    if (!this.low[i] && here && !this.bold[i]) {
      this.felt[i] = this.aimedAt(i) ? this.felt[i] + dt : 0;
      if (this.felt[i] > RAIDERS.sees) { this.felt[i] = 0; this.bold[i] = RAIDERS.bold; if (this.random() < RAIDERS.wary) { this.low[i] = RAIDERS.low; this.bold[i] += RAIDERS.low; } }
    }
    this.bit(MEN.duck << (i - 1), this.low[i] > 0);
    return this.low[i] > 0;
  }
  /** Is one of us looking at him along a loaded rifle? */
  aimedAt(i: number): boolean {
    this.where(i, this.b, 1.1);
    for (const p of this.st.players.values()) {
      if (p.item !== ITEM.RIFLE || !(p.rifle! > 0) || p.charge || this.st.hp[p.slot] <= 0 || p.frame === this.foe.frame) continue;
      const at = this.feet(p, this.wood[0].pose, this.c), dx = this.b.x - at.x, dz = this.b.z - at.z, dy = this.b.y - at.y - EYE, far = Math.hypot(dx, dz), deck = p.frame === FRAME.SHIP ? this.wood[0].pose.heading : 0;
      if (far < RAIDERS.range + 20 && Math.abs(wrapAngle(Math.atan2(dx, dz) - deck - p.yaw)) * far < 1.1 && Math.abs(Math.atan2(dy, far) - p.pitch) * far < 1.6) return true;
    }
    return false;
  }
  /** Both her gunners are down: her captain leaves the wheel, takes up the nearer man's musket, and goes back to his place with it. */
  private fetch(dt: number): void {
    const { men } = this.fencers, m = men[0], alone = this.hp[0] > 0 && POSTS.every((_, i) => !i || this.hp[i] <= 0);
    if (!alone || this.armed || !this.foe.sailing || m.armed > 0) { if (this.fetching) { this.fetching = 0; this.fencers.recall(0); } return; }
    let near = 99, at = men[1].p;
    for (let i = 1; i < men.length; i++) if (!men[i].over) { const far = Math.hypot(men[i].p.x - m.p.x, men[i].p.z - m.p.z); if (far < near) { near = far; at = men[i].p; } }
    if (near === 99) return;
    this.fetching += dt;
    this.fencers.send(0, at.x, at.z, m.p.yaw, 0);
    if (near > 0.9 && this.fetching < 9) return;
    this.armed = true; this.fetching = 0; this.wait[0] = RAIDERS.every; this.fencers.recall(0); this.fencers.gun(3);
  }

  /** On his feet, and not minding the wheel. */
  private readonly spare = (i: number): boolean => i !== this.helm && this.hp[i] > 0 && !this.charms.on(i);
  /** Her captain is down. For a while she drifts, and that is what shooting him is worth. Then one of the gunners takes the wheel, and his gun is the slower for it. */
  private relieve(dt: number): void {
    const { men } = this.fencers, { helm } = this, fit = (i: number): boolean => { const m = men[i]; return this.hp[i] > 0 && !m.over && !m.leap && !m.reel && !m.armed && !this.charms.on(i); };
    if (helm && (this.hp[0] > 0 || !fit(helm) || !this.foe.sailing)) { if (this.hp[helm] > 0) this.fencers.recall(helm); this.helm = 0; this.reached = false; this.vacant = 0; return; }
    if (this.hp[0] > 0 || !this.foe.sailing) { this.vacant = 0; return; }
    const wheel = POSTS[0];
    if (!helm) {
      if ((this.vacant += dt) < RAIDERS.relief) return;
      let near = Infinity;
      for (let i = 1; i < men.length; i++) { const far = Math.hypot(men[i].p.x - wheel.x, men[i].p.z - wheel.z); if (fit(i) && !men[i].errand && far < near) { near = far; this.helm = i; } }
      if (!this.helm) return;
      this.vacant = 0;
    }
    this.vacant += dt;
    const { p } = men[this.helm];
    this.reached ||= Math.hypot(p.x - wheel.x, p.z - wheel.z) < 1 || this.vacant > 9;
    this.fencers.send(this.helm, wheel.x, wheel.z, 0, 0);
  }

  private feet(p: Mark, ours: Pose, out: Vec3): Vec3 {
    const hers = this.foes[foeOf(p.frame)];
    if (hers) return shipToWorld(hers.pose, p.x, p.y, p.z, out);
    if (p.frame === FRAME.SHIP) return shipToWorld(ours, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER && this.sea ? worldY(p.y, this.sea.height(p.x, p.z)) : p.y;
    return out;
  }
  /** Out of a musket's care: swimmers, unless they are up with a gun of their own. */
  private harmless(p: PlayerSchema): boolean { return p.frame === FRAME.WATER && gunOf(wields(p)) === undefined; }
  /** The nearest of the crew he can see and reach. Nobody shoots at someone below or knocked out, nor at a swimmer who offers no harm. */
  private mark(ours: Pose, i: number): Mark | undefined {
    let best: Mark | undefined, near: number = RAIDERS.range;
    const lost = this.foe.ruses.lost?.(this.foe) ?? false;
    this.where(i, this.b);
    for (const p of this.st.players.values()) {
      if (this.harmless(p) || (p.frame === FRAME.SHIP && p.y < this.wood[0].def.deck - 0.5) || this.st.hp[p.slot] <= 0 || this.foe.ruses.unseen(p.slot) || lost && p.frame !== this.foe.frame) continue;
      const at = this.feet(p, ours, this.c), far = Math.hypot(at.x - this.b.x, at.z - this.b.z);
      if (far < near) { near = far; best = p; }
    }
    // And whoever he takes for one of us.
    for (const d of this.foe.ruses.dolls) {
      if (d.frame === FRAME.SHIP && d.y < this.wood[0].def.deck - 0.5) continue;
      const at = this.feet(d, ours, this.c), far = Math.hypot(at.x - this.b.x, at.z - this.b.z) * d.draws;
      if (far < near) { near = far; best = d; }
    }
    return best;
  }
  private fire(i: number, mark: Mark, ours: Pose, sea: Sea): void {
    const { a, b, c, d } = this, bell = () => (this.random() + this.random() + this.random() - 1.5) * 2 * RAIDERS.spread * (this.plights.on(i, VERB.DAZE) ? 4 : 1);
    this.where(i, a, 1.35);
    this.feet(mark, ours, c);
    d.x = c.x - a.x; d.y = c.y + 1.1 - a.y; d.z = c.z - a.z;
    const far = Math.hypot(d.x, d.y, d.z), wide = bell() * far, high = bell() * far * 0.6, flat = Math.hypot(d.x, d.z) || 1;
    const dx = d.x + (d.z / flat) * wide, dy = d.y + high, dz = d.z - (d.x / flat) * wide, n = Math.hypot(dx, dy, dz);
    d.x = dx / n; d.y = dy / n; d.z = dz / n;
    let k: ShotNews['k'] = flyBall(a, d, RAIDERS.range + 25, (x, z) => sea.height(x, z), this.wood, b), along = 2, struck: PlayerSchema | undefined, felt: Doll | undefined;
    for (const p of this.st.players.values()) {
      if (this.st.hp[p.slot] <= 0) continue;
      const at = this.feet(p, ours, c), s = this.harmless(p) ? -1 : passes(a, b, at.x, at.z, at.y, at.y + 1.7, 0.32);
      if (s >= 0 && s < along) { along = s; struck = p; }
    }
    for (const p of this.foe.ruses.dolls) { const at = this.feet(p, ours, c), s = passes(a, b, at.x, at.z, at.y, at.y + p.tall, p.girth); if (s >= 0 && s < along) { along = s; struck = undefined; felt = p; } }
    const wall = this.cover(a, b);
    if (wall < Math.min(1, along)) { struck = felt = undefined; b.x = a.x + (b.x - a.x) * wall; b.y = a.y + (b.y - a.y) * wall; b.z = a.z + (b.z - a.z) * wall; k = 'wood'; }
    if (struck || felt) { b.x = a.x + (b.x - a.x) * along; b.y = a.y + (b.y - a.y) * along; b.z = a.z + (b.z - a.z) * along; k = felt ? 'wood' : 'flesh'; }
    this.send('shot', { t: this.st.t, slot: manSlot(this.foe.id, i), item: ITEM.RIFLE, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], k } satisfies ShotNews);
    if (struck) this.hurt(struck, RAIDERS.damage); else felt?.hit();
  }

  /** Where one of them stands in the world, if he still does. */
  stands(i: number, out: Vec3): boolean { if (!(this.hp[i] > 0)) return false; this.where(i, out); return true; }
  private where(i: number, out: Vec3, up = 0): Vec3 { const { p, over } = this.fencers.men[i]; return shipToWorld(over ? this.wood[0].pose : this.foe.pose, p.x, p.y + up, p.z, out); }
  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): Hit | undefined {
    const m = this.past.at(ago);
    if (!m.on) return undefined;
    let id = -1, along = 2, head = false;
    for (let i = 0; i < POSTS.length; i++) {
      if (this.hp[i] <= 0) continue;
      const at = shipToWorld(m.over[i] ? m.ours : m.pose, m.at[i].x, m.at[i].y, m.at[i].z, this.c), low = m.low[i] ? RAIDERS.crouch : 0, s = passes(from, to, at.x, at.z, at.y + 0.1, at.y + RAIDERS.tall - low, RAIDERS.girth + radius), h = hitsHead(from, to, at.x, at.y - low, at.z, 0, MAN_HEAD, radius * 0.25), first = s < 0 ? h : s;
      if (first >= 0 && first < along) { along = first; id = i; head = h >= 0; }
    }
    return id < 0 ? undefined : { id, along, head };
  }
  strike(id: number, damage: number, x = 0, z = 0, _slot = -1, shot = true, head?: boolean): void {
    // Only a ball from a pistol or a rifle, which knows whether it met a head, counts for just what it is.
    this.foe.tricks.struck(id, this.send); this.foe.aces.struck(id, this.send);
    const was = damage;
    if (head === undefined) damage *= RAIDERS.blow;
    if (this.hp[id] <= 0) return;
    if (id > 0) this.sore = RAIDERS.sore;
    if (this.wound(id, was >= RAIDERS.felled ? 1e4 : damage * this.fencers.struck(id, x, z, shot, was))) {
      // Any wound spoils his aim, and he must begin it again.
      this.wait[id] = Math.max(this.wait[id], RAIDERS.aim + RAIDERS.flinch);
      if (id > 0) this.bit(MEN.aim << (id - 1), false);
    }
  }
  /** Seconds until each who went over the side is back at her rail, and how much there was of him. */
  private swims = new Float32Array(POSTS.length); private kept = new Float32Array(POSTS.length);
  /** Over the side with him: not hurt, but out of it until he has swum round and climbed back. */
  overboard(id: number, seconds: number): boolean {
    if (!(this.hp[id] > 0)) return false;
    this.kept[id] = this.hp[id]; this.swims[id] = seconds;
    this.foe.tricks.struck(id, this.send); this.foe.aces.struck(id, this.send);
    this.wound(id, 1e4);
    return true;
  }
  private climb(side: number, dt: number): void {
    for (let i = 0; i < POSTS.length; i++) {
      if (!(this.swims[i] > 0) || (this.swims[i] -= dt) > 0) continue;
      // Nobody climbs aboard a ship that is lost.
      if (!this.foe.sailing || this.foe.boarded) continue;
      this.hp[i] = this.kept[i]; this.wait[i] = RAIDERS.every; this.fencers.back(i, side); this.bit(1 << i, true);
    }
  }
  /** So much less of him. False once that has felled him. */
  private wound(id: number, by: number): boolean {
    if ((this.hp[id] -= by) > 0) return true;
    this.bit(1 << id, false);
    if (id > 0) { this.bit(MEN.aim << (id - 1), false); this.bit(MEN.duck << (id - 1), false); } else this.fencers.gun(0);
    this.plights.clear(id);
    return false;
  }

  each(fn: (id: number, at: Vec3, radius: number) => void, ago = 0): void {
    const m = ago > 0 ? this.past.at(ago) : undefined;
    if (this.sea && this.foe.boardable) for (let i = 0; i < POSTS.length; i++) if (this.hp[i] > 0) fn(i, m?.on ? shipToWorld(m.over[i] ? m.ours : m.pose, m.at[i].x, m.at[i].y + 0.9, m.at[i].z, this.d) : this.where(i, this.d, 0.9), 0.6);
  }
  feel(id: number, verb: number, force: number, seconds: number, slot: number, from: Vec3): number {
    if (!(this.hp[id] > 0)) return 0;
    if (verb === VERB.CHARM) this.charms.by[id] = slot;
    const share = FEELS[id] ?? 1, moves = verb === VERB.PULL || verb === VERB.PUSH;
    this.plights.lay(id, verb, moves ? force * share : force, moves ? seconds : seconds * share, from);
    if (verb !== VERB.BURN) { this.wait[id] = Math.max(this.wait[id], RAIDERS.aim + seconds * share); if (id > 0) this.bit(MEN.aim << (id - 1), false); }
    if (verb !== VERB.BURN) { this.foe.tricks.struck(id, this.send); this.foe.aces.struck(id, this.send); }
    if (verb !== VERB.BURN && verb !== VERB.DAZE) this.fencers.shaken(id, verb, force * share);
    return share;
  }
}
