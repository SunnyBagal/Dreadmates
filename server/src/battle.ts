import {
  GUN, HAVEN, ISLANDS, RAIDER, ROCKS, SKIP, VERB, WORLD_RADIUS, ballAt, clamp, inRock, launch, reloadOf, shipPose, shipsApart, stepFlood, stepShip, sweepShip,
  type Pose, type Sea, type ShipDef, type ShipState, type Shot, type Vec3,
} from '@dreadmates/shared';
import { solve, type Lay } from './mate.ts';
import { alongside, safeHeading, steer } from './pilot.ts';
import { Plights } from './plights.ts';
import type { VoyageState } from './schema.ts';
import type { Targets } from './targets.ts';
import { Timbers } from './timbers.ts';

export type Sim = ShipState & { turn: number };
export const freshShip = (): Sim => ({ x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 0, trim: 0, anchor: 1, pace: 0, turn: 0 });
export const FOE = { NONE: 0, SAILING: 1, SINKING: 2, /** Her crew are down and her colours are struck. She is ours, and will not float for long. */ TAKEN: 3 } as const;

/** How the enemy fights: seconds between shots from one gun, how unsteady her gunners are sideways and up and down, in radians, once they have the range (the first shots go wide), and how far off she likes to lie. */
const RAID = { reload: 9, side: 0.15, up: 0.06, range: 38, reach: 85, traverse: 0.5, damage: 0.026, leak: 0.0022, wait: 75, again: 75, lost: 230, /** and seconds she may take over it */ linger: 90 };

/** A click this many seconds before a gun is loaded still counts, and the wait is added to the next. The crew's own clocks run a little apart from ours. */
const EARLY = 0.12;

/** A ship that has struck: seconds before the water in her begins to gain, and how fast it does. */
const PRIZE = { rest: 20, fill: 0.025 } as const;

/** What a cannonball does to anything in `targets`, and how near it must pass. */
const BALL = { harm: 100, radius: 0.3 } as const;

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const pose0 = (): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });

/** A ball in the air, how long it has been there, how many more times it can skip off the sea, whether it has, and the crew slot who fired it, or -1. */
type Flying = Shot & { age: number; skips: number; hopped: boolean; by: number };
const shotOf = ({ id, ship, gun, t, x, y, z, vx, vy, vz }: Flying): Shot => ({ id, ship, gun, t, x, y, z, vx, vy, vz });

/** Shots, holes, flooding and the enemy ship. The room owns the crew and their ship, and calls in here once a step. */
export class Battle {
  readonly foe: Sim = freshShip();
  readonly foePose: Pose = pose0();
  /** Seconds until the next enemy, or Infinity for none. */
  next = RAID.wait;
  /** Tests hold the enemy's fire. */
  holdFire = false;
  /** Some of ours are fighting on her deck. Her captain has let go of the wheel, and nobody minds her guns. */
  boarded = false;
  /** Our ship is close to an island. Raiders neither turn up nor stay. */
  haven = false;
  /** What else our balls can strike, besides ships. The room fills it. */
  targets: Targets[] = [];
  /** What the heroes are doing to her. */
  readonly plights = new Plights(1);
  /** A ball that `slot` fired has gone home in her. */
  home: (slot: number) => void = () => {};
  private shots: Flying[] = [];
  private ids = 0;
  private foeHoles = 0;
  private foeGuns = [0, 0, 0, 0];
  private side = 1;
  /** Tests pass a seeded one, so a fight is the same every time. */
  private random: () => number;
  private volleys = 0;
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
    return true;
  }
  private shot(ship: number, gun: number): Flying { return { id: ++this.ids, ship, gun, t: this.st.t, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, skips: 0, hopped: false, by: -1 }; }
  private loose(s: Flying): void {
    this.shots.push(s);
    this.send('fire', shotOf(s));
  }

  /** Is there a raider, still fit to fight or already struck? */
  get fighting(): boolean { return (this.st.foe === FOE.SAILING || this.st.foe === FOE.TAKEN) && this.foe.flood < 1; }
  /** So much more water in her, 1 being all she can take. */
  flooding(by: number): void { if (this.foe.flood < 1) this.foe.flood = Math.min(1, this.foe.flood + by); }
  /** What has been laid on her, before she moves: how fast she still gathers way, and where she is dragged. */
  private suffer(dt: number): void {
    const f = this.foe, k = this.plights, hold = k.on(0, VERB.HOLD), burn = k.on(0, VERB.BURN);
    k.step(dt);
    if (hold) { f.pace = 0; f.wheel -= f.wheel * hold; f.speed *= Math.exp(-12 * hold * dt); }
    if (burn) this.flooding(burn / 1000 * dt);
    if (k.drift(0, f.x, f.z, this.drag, 6)) { f.x += this.drag.x * dt; f.z += this.drag.z * dt; }
    const bits = k.bits(0);
    if (this.st.enemy.plight !== bits) this.st.enemy.plight = bits;
  }
  private drag = { x: 0, z: 0 };

  /** Gunpowder has gone up against her side. */
  batter(): void { if (this.foe.flood >= 1) return; this.foeHoles += 4; this.foe.flood = Math.min(1, this.foe.flood + 0.4); }

  /** Open a hole in our own ship. */
  breach(x: number, z: number, size?: number): void { this.timbers.breach(x, z, size); }
  patchAll(): void { this.timbers.renew(); }
  /** Another ship for the crew, with the old one's hurts. */
  carry(was: ShipDef['hold']): void { this.timbers.carry(was); }

  step(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    const st = this.st, foe = this.foe;
    for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(0, this.loaded[i] - dt);
    ours.flood = stepFlood(ours.flood + (ours.flood < 1 ? this.timbers.gush : 0), this.timbers.leaking, dt);
    this.timbers.gush = 0;

    if (st.foe === FOE.NONE) {
      // She only comes for a ship that is out sailing.
      if (ours.anchor < 0.6 && ours.flood < 1 && !this.haven) this.next -= dt;
      if (this.next <= 0 && !this.haven) this.arrive(ours);
    } else {
      this.command(ours, pose, dt);
      this.withdraw(ours, dt);
      this.suffer(dt);
      foe.flood = foe.flood < 1 ? Math.min(1, foe.flood + this.foeHoles * RAID.leak * dt) : stepFlood(foe.flood, 1, dt);
      stepShip(RAIDER, foe, st.t, st.storm, dt);
      if (foe.flood < 1 && ours.flood < 1) shipsApart(this.def, ours, RAIDER, foe);
      shipPose(RAIDER, foe, foe.turn, sea, this.foePose);
      if (st.foe === FOE.TAKEN && (this.held += dt) > PRIZE.rest) foe.flood = Math.min(1, foe.flood + PRIZE.fill * dt);
      if (foe.flood >= 1 && st.foe !== FOE.SINKING) { if (st.foe === FOE.SAILING) this.send('news', 'foe-sunk'); st.foe = FOE.SINKING; }
      if (foe.flood >= 2) this.gone(RAID.again);
    }
    this.fly(ours, pose, sea, dt);
  }

  /** She gives up on a ship in harbour, sails off from one she has sunk, and is forgotten once she is well away. */
  private withdraw(ours: Sim, dt: number): void {
    if (this.st.foe !== FOE.SAILING) return;
    if (this.haven && !this.leaving) this.send('news', 'foe-leaves');
    this.leaving = this.haven;
    if (ours.flood >= 1) this.done = true;
    this.away = this.spared ? this.away + dt : 0;
    // Not with some of us still aboard.
    if (this.spared && !this.boarded && (Math.hypot(this.foe.x - ours.x, this.foe.z - ours.z) > RAID.lost || this.away > RAID.linger)) this.gone(RAID.again);
  }
  private leaving = false;
  /** Our ship is lost, and her work is done. */
  private done = false;
  private away = 0;
  /** She leaves us alone, and we her: near an island, or once she has sunk a ship. */
  get spared(): boolean { return this.haven || this.done; }

  /** Seconds since she struck. */
  private held = 0;
  strike(): void { this.st.foe = FOE.TAKEN; this.held = 0; this.send('news', 'foe-taken'); }
  gone(wait: number): void { this.st.foe = FOE.NONE; this.next = wait; }

  /** Turn up over the horizon, clear of the rocks. */
  arrive(ours: Sim, far = 210, bearing = ours.heading + (this.random() - 0.5) * 2.4): void {
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      x = ours.x + Math.sin(bearing + i * 0.5) * far; z = ours.z + Math.cos(bearing + i * 0.5) * far;
      if (Math.hypot(x, z) < WORLD_RADIUS - 40 && !ROCKS.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 25) && !ISLANDS.some((i) => Math.hypot(i.x - x, i.z - z) < i.r + HAVEN + 25)) break;
    }
    Object.assign(this.foe, freshShip(), { x, z, heading: Math.atan2(ours.x - x, ours.z - z), anchor: 0, sail: 1, speed: 6, pace: 1 });
    this.leaving = this.done = this.boarded = false; this.away = 0;
    this.foeHoles = this.volleys = 0; this.plights.clear();
    this.foeGuns = [3, 5, 4, 6];
    this.st.foe = FOE.SAILING;
    this.next = Infinity;
    this.send('news', 'foe-sighted');
  }

  /** The enemy captain: close in, lie alongside at gun range, keep off the rocks, and fire when it bears. */
  private command(ours: Sim, pose: Pose, dt: number): void {
    const f = this.foe, dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    if (this.st.foe !== FOE.SAILING || this.boarded) { f.pace = 0; f.sail = Math.max(this.st.foe === FOE.SAILING ? 0.15 : 0, f.sail - dt * 0.3); f.wheel -= f.wheel * Math.min(1, dt * 2); return; }
    let want = to + Math.PI; // Her work is done.
    f.pace = 1;
    if (ours.flood < 1 && !this.spared) {
      ({ want, side: this.side } = alongside(f, ours, RAID.range, this.side));
      // Match our speed, so she stays with us instead of shooting past.
      if (far < 72) f.pace = clamp(ours.speed / 9 + (far - RAID.range) * 0.02, 0, 1);
    }
    steer(f, safeHeading(RAIDER, f, want, HAVEN), dt);

    for (let g = 0; g < this.foeGuns.length; g++) {
      this.foeGuns[g] -= dt;
      if (this.foeGuns[g] <= 0 && far < RAID.reach && ours.flood < 1 && !this.holdFire && !this.spared && this.lay(g, ours, pose)) this.foeGuns[g] = RAID.reload * (0.8 + this.random() * 0.5);
    }
  }

  /** Aim where we will be when the ball gets there, with a gunner's unsteady hand. */
  private lay(gun: number, ours: Sim, pose: Pose): boolean {
    const f = this.foe, a = solve(RAIDER, this.foePose, gun, f.speed, pose.x, pose.z, pose.y + 1.1, Math.sin(ours.heading) * ours.speed, Math.cos(ours.heading) * ours.speed, this.aim);
    if (Math.abs(a.traverse) > RAID.traverse || a.range > RAID.reach) return false;
    const wild = 1 + 1.4 * Math.exp(-this.volleys++ / 5) + 5 * this.plights.on(0, VERB.BLIND);
    const shake = () => (this.random() + this.random() + this.random() - 1.5) * wild;
    const s = this.shot(1, gun);
    launch(RAIDER, this.foePose, gun, a.traverse + shake() * RAID.side, clamp(a.lift + shake() * RAID.up, GUN.low, GUN.high), f.speed, s);
    this.loose(s);
    return true;
  }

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
      if (s.ship === 1 && ours.flood < 1.3) { const h = sweepShip(this.def, pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 0; t = h; at = this.q; } }
      if (s.ship === 0 && this.st.foe !== FOE.NONE) { const h = sweepShip(RAIDER, this.foePose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 1; t = h; at = this.q; } }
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
      if (ship === 1 && this.foe.flood < 1) { this.foeHoles += n; this.foe.flood = Math.min(1, this.foe.flood + RAID.damage * n); if (s.by >= 0) this.home(s.by); }
    }
  }
}
