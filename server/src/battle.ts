import {
  GUN, HAVEN, MEN, ISLANDS, RAIDER, ROCKS, SKIP, VERB, WORLD_RADIUS, ballAt, clamp, heelOver, inRock, launch, reloadOf, shipPose, shipToWorld, shipsApart, stepFlood, stepShip, sweepShip,
  FOES, type Pose, type Sea, type ShipDef, type Shot, type Vec3,
} from '@dreadmates/shared';
import { FOE, Foe, berthFoes, freshShip, type Sim } from './foe.ts';
import { solve, type Lay } from './mate.ts';
import { alongside, safeHeading, steer } from './pilot.ts';
import type { VoyageState } from './schema.ts';
import { Ruses } from './ruses.ts';
import type { Targets } from './targets.ts';
import { Timbers } from './timbers.ts';

export { FOE, Foe, freshShip, type Sim };

/** How the enemy fights: seconds between shots from one gun, how unsteady her gunners are sideways and up and down, in radians, once they have the range (the first shots go wide), and how far off she likes to lie. */
const RAID = { reload: 9, side: 0.15, up: 0.06, range: 38, reach: 85, traverse: 0.5, damage: 0.026, leak: 0.0022, wait: 75, again: 75, /** chests sold before they come in pairs, and how often they then do */ pair: 3, two: 0.45, lost: 230, /** and seconds she may take over it */ linger: 90 };

/** A click this many seconds before a gun is loaded still counts, and the wait is added to the next. The crew's own clocks run a little apart from ours. */
const EARLY = 0.12;

/** A ship that has struck: seconds before the water in her begins to gain, and how fast it does. */
const PRIZE = { rest: 20, fill: 0.025 } as const;

/** What a cannonball does to anything in `targets`, and how near it must pass. */
const BALL = { harm: 100, radius: 0.3 } as const;

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** A ball in the air, how long it has been there, how many more times it can skip off the sea, whether it has, the crew slot who fired it, or -1, and how hard it sets fire to a raider: 0 for cold iron. */
export type Flying = Shot & { age: number; skips: number; hopped: boolean; by: number; heat: number };
const shotOf = ({ id, ship, gun, t, x, y, z, vx, vy, vz }: Flying): Shot => ({ id, ship, gun, t, x, y, z, vx, vy, vz });

/** Shots, holes, flooding and the raiders. The room owns the crew and their ship, and calls in here once a step. */
export class Battle {
  /** The raiders there can be. Ask `about` for those that are fighting us now. */
  readonly foes: readonly Foe[];
  /** Seconds until the next raid, or Infinity for none. */
  next = RAID.wait;
  /** Tests hold the enemy's fire. */
  holdFire = false;
  /** Our ship is close to an island. Raiders neither turn up nor stay. */
  haven = false;
  /** What else our balls can strike, besides ships. The room fills it. */
  targets: Targets[] = [];
  /** Something stands between our side and this ball: it has been stopped, and has hurt nothing. */
  shield: (s: Shot, at: Vec3) => boolean = () => false;
  /** Somebody may have this raider on a line. Called once a step, before she is laid on the waves. */
  tug: (f: Foe, dt: number) => void = () => {};
  /** A ball that `slot` fired has gone home in a raider. */
  home(slot: number, f: Foe): void { for (const fn of this.homes) fn(slot, f); }
  /** Who wants to know of that, and who wants to know that one of our own guns has gone off, whoever touched it off (-1 for nobody). */
  readonly homes: ((slot: number, f: Foe) => void)[] = [];
  readonly fired: ((slot: number) => void)[] = [];
  /** Asked about every ball in the air, each step, before anything it might strike. `spent` ends it there. One that is `bent` goes on from there as `turned` has left it. */
  readonly wards: ((s: Flying, from: Vec3, to: Vec3) => 'spent' | 'bent' | undefined)[] = [];
  /** What the raiders are being fooled by. */
  readonly ruses: Ruses;
  private shots: Flying[] = [];
  private ids = 0;
  /** Tests pass a seeded one, so a fight is the same every time. */
  private random: () => number;
  private loaded: number[];
  private p = vec(); private q = vec(); private o = vec();
  private aim: Lay = { traverse: 0, lift: 0, range: 0 };
  private st: VoyageState;
  private def: ShipDef;
  private send: (type: string, m: unknown) => void;
  /** Someone near a blast, in our ship's own space. */
  private onBlast: (at: Vec3) => void;

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, onBlast: (at: Vec3) => void, random: () => number = Math.random) {
    this.random = random;
    this.st = st; this.def = def; this.send = send; this.onBlast = onBlast;
    this.loaded = def.cannons.map(() => 0);
    this.timbers = new Timbers(st, def, random);
    berthFoes(st);
    this.ruses = new Ruses(st);
    this.foes = Array.from({ length: FOES }, (_, i) => new Foe(st, i, this.ruses));
  }
  /** Is any raider there at all, in whatever state? */
  get any(): boolean { return this.foes.some((f) => f.is !== FOE.NONE); }
  private fighting: Foe[] = [];
  /** The raiders fighting us now. The list is used again at the next call. */
  about(): readonly Foe[] { this.fighting.length = 0; if (!this.spared) for (const f of this.foes) if (f.sailing) this.fighting.push(f); return this.fighting; }
  /** The raider nearest to a point, of those `fit` to be asked about. */
  nearest(at: { x: number; z: number }, fit: (f: Foe) => boolean = (f) => f.is !== FOE.NONE): Foe | undefined {
    let best: Foe | undefined, near = Infinity;
    for (const f of this.foes) { if (!fit(f)) continue; const far = Math.hypot(f.x - at.x, f.z - at.z); if (far < near) { near = far; best = f; } }
    return best;
  }

  /** Is this gun loaded, or as good as? */
  ready(gun: number): boolean { return this.loaded[gun] <= EARLY; }
  /** Our own ship's side, and what is wrong with it. */
  readonly timbers: Timbers;
  get openHoles(): number { return this.timbers.open; }

  /** Fire one of the crew's guns, if it is loaded and the ship still floats. `lay` is as `layOf` gives it. True if it went off. */
  fire(gun: number, traverse: number, lay: number, pose: Pose, ship: Sim, skips = 0, by = -1): boolean {
    if (this.loaded[gun] > EARLY || ship.flood >= 1) return false;
    this.loaded[gun] += reloadOf(this.def.cannons[gun]);
    const s = this.shot(0, gun);
    s.skips = skips; s.by = by;
    launch(this.def, pose, gun, traverse, lay, ship.speed, s);
    this.loose(s);
    for (const fn of this.fired) fn(by);
    return true;
  }
  /** A gun of ours goes off by itself, loaded or not, with a red-hot ball. Gives the ball's number. */
  sing(gun: number, traverse: number, lift: number, pose: Pose, ship: Sim, skips: number, by: number, heat: number): number {
    const s = this.shot(0, gun);
    s.skips = skips; s.by = by; s.heat = heat;
    launch(this.def, pose, gun, traverse, lift, ship.speed, s);
    this.loose(s);
    return s.id;
  }
  private shot(ship: number, gun: number): Flying { return { id: ++this.ids, ship, gun, t: this.st.t, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, skips: 0, hopped: false, by: -1, heat: 0 }; }
  private loose(s: Flying): void {
    this.shots.push(s);
    this.send('fire', shotOf(s));
  }

  /** So much more water in her, 1 being all she can take. */
  flooding(f: Foe, by: number): void { if (f.flood < 1) f.flood = Math.min(1, f.flood + by); }
  /** What has been laid on her, before she moves: how fast she still gathers way, and where she is dragged. */
  private suffer(f: Foe, dt: number): void {
    const k = f.plights, hold = k.on(0, VERB.HOLD), burn = k.on(0, VERB.BURN), a = this.st.foes[f.id].ship;
    k.step(dt);
    if (hold) { f.pace = 0; f.wheel -= f.wheel * hold; f.speed *= Math.exp(-12 * hold * dt); }
    if (burn) this.flooding(f, burn / 1000 * dt);
    if (k.drift(0, f.x, f.z, this.drag, 6)) { f.x += this.drag.x * dt; f.z += this.drag.z * dt; }
    const bits = k.bits(0);
    if (a.plight !== bits) a.plight = bits;
  }
  private drag = { x: 0, z: 0 };

  /** Gunpowder has gone up against a raider's side: a whole keg, or a share of one. */
  batter(f: Foe, share = 1): void { if (f.flood >= 1) return; f.holes += Math.round(4 * share); f.flood = Math.min(1, f.flood + 0.4 * share); }

  /** Open a hole in our own ship. */
  breach(x: number, z: number, size?: number): void { this.timbers.breach(x, z, size); }
  patchAll(): void { this.timbers.renew(); }
  /** Another ship for the crew, with the old one's hurts. */
  carry(was: ShipDef['hold']): void { this.timbers.carry(was); }

  step(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(0, this.loaded[i] - dt);
    ours.flood = stepFlood(ours.flood + (ours.flood < 1 ? this.timbers.gush : 0), this.timbers.leaking, dt);
    this.timbers.gush = 0;

    if (!this.any) {
      // They only come for a ship that is out sailing.
      if (ours.anchor < 0.6 && ours.flood < 1 && !this.haven) this.next -= dt;
      if (this.next <= 0 && !this.haven) this.raid(ours);
    } else {
      this.mood(ours);
      for (const f of this.foes) if (f.is !== FOE.NONE) this.sail(f, ours, pose, sea, dt);
      const [a, b] = this.foes;
      if (a.is && b.is && a.flood < 1 && b.flood < 1) shipsApart(RAIDER, a, RAIDER, b);
    }
    this.fly(ours, pose, sea, dt);
  }

  /** One step of one raider. */
  private sail(f: Foe, ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    const { st } = this;
    this.command(f, ours, pose, dt);
    this.withdraw(f, ours, dt);
    this.suffer(f, dt);
    f.flood = f.flood < 1 ? Math.min(1, f.flood + f.holes * RAID.leak * dt) : stepFlood(f.flood, 1, dt);
    stepShip(RAIDER, f, st.t, st.storm, dt);
    if (f.flood < 1 && ours.flood < 1) shipsApart(this.def, ours, RAIDER, f);
    this.tug(f, dt);
    shipPose(RAIDER, f, f.turn, sea, f.pose);
    f.list = heelOver(f.pose, f.list, f.flood < 1 ? f.heel : 0, dt);
    if (f.is === FOE.TAKEN && (f.held += dt) > PRIZE.rest) f.flood = Math.min(1, f.flood + PRIZE.fill * dt);
    if (f.flood >= 1 && f.is !== FOE.SINKING) { if (f.is === FOE.SAILING) this.send('news', 'foe-sunk'); f.is = FOE.SINKING; }
    if (f.flood >= 2) this.gone(f, RAID.again);
  }

  /** They give up on a ship in harbour, and are done with one they have sunk. */
  private mood(ours: Sim): void {
    if (!this.foes.some((f) => f.sailing)) return;
    if (this.haven && !this.leaving) this.send('news', 'foe-leaves');
    this.leaving = this.haven;
    if (ours.flood >= 1) this.done = true;
  }
  /** One that has given us up sails off, and is forgotten once she is well away. */
  private withdraw(f: Foe, ours: Sim, dt: number): void {
    if (!f.sailing) return;
    f.away = this.spared ? f.away + dt : 0;
    // Not with some of us still aboard.
    if (this.spared && !f.boarded && (Math.hypot(f.x - ours.x, f.z - ours.z) > RAID.lost || f.away > RAID.linger)) this.gone(f, RAID.again);
  }
  private leaving = false;
  /** Our ship is lost, and their work is done. */
  private done = false;
  /** They leave us alone, and we them: near an island, or once they have sunk a ship. */
  get spared(): boolean { return this.haven || this.done; }

  strike(f: Foe): void { f.is = FOE.TAKEN; f.held = 0; this.send('news', 'foe-taken'); }
  /** She is out of it. The next raid is counted from when the last of them is. */
  gone(f: Foe, wait: number): void { f.is = FOE.NONE; if (!this.any) this.next = wait; }

  /** Whether they hunt in a pair: only after a crew that has sold a few chests, or sails something bigger. */
  get pairs(): boolean { return (this.st.voyage ?? 0) >= RAID.pair || this.def.level > 1; }
  /** A raid begins: one of them, or two from either side. */
  private raid(ours: Sim): void {
    const two = this.pairs && this.random() < RAID.two, bearing = ours.heading + (this.random() - 0.5) * 2.4;
    this.arrive(ours, 210, bearing, 0, two);
    if (two) this.arrive(ours, 230, bearing + 0.7, 1);
  }

  /** Turn up over the horizon, clear of the rocks. */
  arrive(ours: Sim, far = 210, bearing = ours.heading + (this.random() - 0.5) * 2.4, id = 0, quiet = false): void {
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      x = ours.x + Math.sin(bearing + i * 0.5) * far; z = ours.z + Math.cos(bearing + i * 0.5) * far;
      if (Math.hypot(x, z) < WORLD_RADIUS - 40 && !ROCKS.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 25) && !ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + HAVEN + 25)) break;
    }
    const f = this.foes[id];
    if (!this.any) this.leaving = this.done = false;
    f.fit({ x, z, heading: Math.atan2(ours.x - x, ours.z - z), anchor: 0, sail: 1, speed: 6, pace: 1 });
    f.is = FOE.SAILING; f.men = MEN.all;
    f.crew?.muster();
    this.next = Infinity;
    if (!quiet) this.send('news', 'foe-sighted');
  }

  /** The enemy captain: close in, lie alongside at gun range, keep off the rocks, and fire when it bears. */
  private command(f: Foe, ours: Sim, pose: Pose, dt: number): void {
    const dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    f.gag = Math.max(0, f.gag - dt);
    if (!f.sailing || f.boarded || f.adrift) { f.pace = 0; f.sail = Math.max(f.sailing ? 0.15 : 0, f.sail - dt * 0.3); f.wheel -= f.wheel * Math.min(1, dt * 2); return; }
    let want = to + Math.PI; // Her work is done.
    f.pace = 1;
    if (ours.flood < 1 && !this.spared) {
      ({ want, side: f.side } = alongside(f, ours, RAID.range, f.side));
      // Match our speed, so she stays with us instead of shooting past.
      if (far < 72) f.pace = clamp(ours.speed / 9 + (far - RAID.range) * 0.02, 0, 1);
    }
    steer(f, safeHeading(RAIDER, f, want, HAVEN), dt);

    for (let g = 0; g < f.guns.length; g++) {
      f.guns[g] -= dt;
      if (f.guns[g] <= 0 && far < RAID.reach && ours.flood < 1 && !f.gag && !this.holdFire && !this.spared && this.lay(f, g, ours, pose)) f.guns[g] = RAID.reload * (0.8 + this.random() * 0.5);
    }
  }

  /** Aim where we will be when the ball gets there, with a gunner's unsteady hand. */
  private lay(f: Foe, gun: number, ours: Sim, pose: Pose): boolean {
    // Held over, the guns on her low side look into the sea.
    if (f.heel && RAIDER.cannons[gun].side === -Math.sign(f.heel)) return false;
    // Or where he thinks we will be.
    const at = this.ruses.seeming?.(f, pose) ?? ours;
    const a = solve(RAIDER, f.pose, gun, f.speed, at.x, at.z, pose.y + 1.1, Math.sin(at.heading) * at.speed, Math.cos(at.heading) * at.speed, this.aim);
    if (Math.abs(a.traverse) > RAID.traverse || a.range > RAID.reach) return false;
    const wild = 1 + 1.4 * Math.exp(-f.volleys++ / 5) + 5 * f.plights.on(0, VERB.BLIND);
    const shake = () => (this.random() + this.random() + this.random() - 1.5) * wild;
    const s = this.shot(f.id + 1, gun);
    launch(RAIDER, f.pose, gun, a.traverse + shake() * RAID.side, clamp(a.lift + shake() * RAID.up, GUN.low, GUN.high), f.speed, s);
    this.loose(s);
    return true;
  }

  /** Begin a ball's flight again from here, at the speed it has now, so that whatever turns it aside has only to change that. */
  turned(s: Flying, at: Vec3): void { s.vy -= GUN.gravity * s.age; s.t += s.age; s.age = 0; s.x = at.x; s.y = at.y; s.z = at.z; }
  /** Wet powder: none of our guns can go off for so long. */
  drown(seconds: number): void { for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(this.loaded[i], seconds); }

  /** Off the water and on. From here it is a new shot with the old one's number. */
  private skip(s: Flying, p: Vec3, sea: Sea): void {
    const vy = s.vy - GUN.gravity * s.age;
    s.t = s.t + s.age; s.age = 0; s.skips--; s.hopped = true;
    s.x = p.x; s.z = p.z; s.y = sea.height(p.x, p.z) + 0.05;
    s.vx *= SKIP.keep; s.vz *= SKIP.keep; s.vy = clamp(-vy * SKIP.bounce, SKIP.low, SKIP.high);
    this.send('skip', shotOf(s));
  }
  /** Has the sea stopped this ball? The age at which it went in, or -1. */
  private sunk(s: Flying, p: Vec3, sea: Sea, from: number, to: number): number {
    if (p.y >= sea.height(p.x, p.z)) return -1;
    let lo = from, hi = to;
    for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2, q = ballAt(s, mid, this.o); if (q.y < sea.height(q.x, q.z)) hi = mid; else lo = mid; }
    return hi;
  }

  private fly(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], from = s.age, to = (s.age += dt), p = ballAt(s, to, this.p);
      let k = '', t = to, at = p, ship = -1;
      if (this.wards.length) { ballAt(s, from, this.o); let bent = false; for (const ward of this.wards) if (!k && !bent) { const how = ward(s, this.o, p); if (how === 'spent') k = 'smoke'; bent = how === 'bent'; } if (bent) { this.send('skip', { ...shotOf(s), bent }); continue; } }
      if (!k && s.ship && ours.flood < 1.3) { const h = sweepShip(this.def, pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 0; t = h; at = this.q; if (this.shield(s, at)) { k = 'wall'; ship = -1; shipToWorld(pose, at.x, at.y, at.z, at); } } }
      // A raider in the way of another's guns is hit like anybody.
      if (!k) for (const f of this.foes) if (f.is !== FOE.NONE && s.ship !== f.id + 1) { const h = sweepShip(RAIDER, f.pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = f.id + 1; t = h; at = this.q; break; } }
      if (!k) {
        ballAt(s, from, this.o);
        for (const g of this.targets) { const h = g.sweep(this.o, p, BALL.radius); if (h) { k = 'flesh'; g.strike(h.id, BALL.harm, s.vx * 0.05, s.vz * 0.05, -1); break; } }
      }
      if (!k && inRock(p)) k = 'rock';
      if (!k) { const w = this.sunk(s, p, sea, from, to); if (w >= 0) { ballAt(s, w, p); if (s.skips > 0) { s.age = w; this.skip(s, p, sea); continue; } k = 'sea'; t = w; } }
      if (!k && to < 9) continue;
      this.shots.splice(i, 1);
      this.send('hit', { id: s.id, t: s.t + t, k: k || 'sea', ship, x: at.x, y: at.y, z: at.z });
      if (ship === 0) { this.breach(at.x, at.z); this.onBlast(at); }
      // A ball that came skipping strikes at the waterline, where it hurts.
      const n = s.hopped ? 2 : 1;
      const f = this.foes[ship - 1];
      if (f && f.flood < 1) { f.holes += n; f.flood = Math.min(1, f.flood + RAID.damage * n); if (s.by >= 0) this.home(s.by, f); if (s.heat) f.plights.lay(0, VERB.BURN, s.heat, 4, at); }
    }
  }
}
