import {
  GUN, HOLES, RAIDER, ROCKS, WORLD_RADIUS, ballAt, clamp, holeFor, inRock, launch, liftFor, muzzle, shipPose, shipToWorld, shipsApart, stepFlood, stepShip, sweepShip, worldToShip, wrapAngle,
  type Pose, type Sea, type ShipDef, type ShipState, type Shot, type Vec3,
} from '@dreadmates/shared';
import { HoleSchema, type VoyageState } from './schema.ts';

export type Sim = ShipState & { turn: number };
export const freshShip = (): Sim => ({ x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 0, trim: 0, anchor: 1, pace: 0, turn: 0 });
export const FOE = { NONE: 0, SAILING: 1, SINKING: 2 } as const;

/** How the enemy fights: seconds between shots from one gun, her gunners' spread in radians once they have the range (the first shots go wide), and how far off she likes to lie. */
const RAID = { reload: 10, spread: 0.05, range: 38, reach: 85, damage: 0.075, leak: 0.0065, wait: 40, again: 75 };

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const pose0 = (): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });

/** Shots, holes, flooding and the enemy ship. The room owns the crew and their ship, and calls in here once a step. */
export class Battle {
  readonly foe: Sim = freshShip();
  readonly foePose: Pose = pose0();
  /** Seconds until the next enemy, or Infinity for none. */
  next = RAID.wait;
  /** Tests hold the enemy's fire. */
  holdFire = false;
  private shots: (Shot & { age: number })[] = [];
  private ids = 0;
  private foeHoles = 0;
  private foeGuns = [0, 0, 0, 0];
  private side = 1;
  /** Tests pass a seeded one, so a fight is the same every time. */
  private random: () => number;
  private volleys = 0;
  private loaded: number[];
  private p = vec(); private q = vec(); private l = vec();
  private st: VoyageState;
  private def: ShipDef;
  private send: (type: string, m: unknown) => void;
  /** Someone near a blast, in our ship's own space. */
  private onBlast: (at: Vec3) => void;

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, onBlast: (at: Vec3) => void, random: () => number = Math.random) {
    this.random = random;
    this.st = st; this.def = def; this.send = send; this.onBlast = onBlast;
    this.loaded = def.cannons.map(() => 0);
    for (let i = 0; i < HOLES; i++) st.holes.push(new HoleSchema());
  }

  get openHoles(): number { let n = 0; for (const h of this.st.holes) if (h.open) n++; return n; }

  /** Fire one of the crew's guns, if it is loaded and the ship still floats. */
  fire(gun: number, traverse: number, lift: number, pose: Pose, ship: Sim): void {
    if (this.loaded[gun] > 0 || ship.flood >= 1) return;
    this.loaded[gun] = GUN.reload;
    this.shoot(0, this.def, pose, ship.speed, gun, traverse, lift);
  }
  private shoot(ship: number, d: ShipDef, pose: Pose, speed: number, gun: number, traverse: number, lift: number): void {
    const s = { id: ++this.ids, ship, gun, t: this.st.t, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0 };
    launch(d, pose, speed, gun, traverse, lift, s);
    this.shots.push(s);
    const { age: _, ...m } = s;
    this.send('fire', m);
  }

  /** Open a hole in our own ship. */
  breach(x: number, z: number): void {
    const hole = this.st.holes.find((h) => !h.open);
    // Nowhere left to hit: it just lets more sea in.
    if (!hole) { this.extra += 0.06; return; }
    holeFor(this.def, x, z, this.random(), this.l);
    hole.x = this.l.x; hole.y = this.l.y; hole.z = this.l.z; hole.mend = 0; hole.open = true;
  }
  private extra = 0;

  patchAll(): void { for (const h of this.st.holes) { h.open = false; h.mend = h.x = h.y = h.z = 0; } this.extra = 0; }

  step(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    const st = this.st, foe = this.foe;
    for (let i = 0; i < this.loaded.length; i++) this.loaded[i] = Math.max(0, this.loaded[i] - dt);
    ours.flood = stepFlood(ours.flood + (ours.flood < 1 ? this.extra : 0), this.openHoles, dt);
    this.extra = 0;

    if (st.foe === FOE.NONE) {
      // She only comes for a ship that is out sailing.
      if (ours.anchor < 0.6 && ours.flood < 1) this.next -= dt;
      if (this.next <= 0) this.arrive(ours);
    } else {
      this.command(ours, pose, dt);
      foe.flood = foe.flood < 1 ? Math.min(1, foe.flood + this.foeHoles * RAID.leak * dt) : stepFlood(foe.flood, 1, dt);
      stepShip(RAIDER, foe, st.t, st.storm, dt);
      if (foe.flood < 1 && ours.flood < 1) shipsApart(this.def, ours, RAIDER, foe);
      shipPose(RAIDER, foe, foe.turn, sea, this.foePose);
      if (foe.flood >= 1 && st.foe === FOE.SAILING) { st.foe = FOE.SINKING; this.send('news', 'foe-sunk'); }
      if (foe.flood >= 2) this.gone(RAID.again);
    }
    this.fly(ours, pose, sea, dt);
  }

  gone(wait: number): void { this.st.foe = FOE.NONE; this.next = wait; }

  /** Turn up over the horizon, clear of the rocks. */
  arrive(ours: Sim, far = 210, bearing = ours.heading + (this.random() - 0.5) * 2.4): void {
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      x = ours.x + Math.sin(bearing + i * 0.5) * far; z = ours.z + Math.cos(bearing + i * 0.5) * far;
      if (Math.hypot(x, z) < WORLD_RADIUS - 40 && !ROCKS.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 25)) break;
    }
    Object.assign(this.foe, freshShip(), { x, z, heading: Math.atan2(ours.x - x, ours.z - z), anchor: 0, sail: 1, speed: 6, pace: 1 });
    this.foeHoles = this.volleys = 0;
    this.foeGuns = [3, 5, 4, 6];
    this.st.foe = FOE.SAILING;
    this.next = Infinity;
    this.send('news', 'foe-sighted');
  }

  /** The enemy captain: close in, lie alongside at gun range, keep off the rocks, and fire when it bears. */
  private command(ours: Sim, pose: Pose, dt: number): void {
    const f = this.foe, dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    if (this.st.foe === FOE.SINKING) { f.pace = 0; f.sail = Math.max(0, f.sail - dt * 0.3); return; }
    let want = to;
    f.pace = 1;
    if (ours.flood >= 1) want = to + Math.PI; // Her work is done.
    else if (far < 72) {
      if (Math.abs(wrapAngle(to + this.side * Math.PI / 2 - f.heading)) > 2) this.side = -this.side;
      want = to + this.side * (Math.PI / 2 - clamp((far - RAID.range) / 30, -1, 1) * 0.9);
      // Match our speed, so she stays alongside instead of shooting past.
      f.pace = clamp(ours.speed / 9 + (far - RAID.range) * 0.02, 0, 1);
    }
    if (Math.hypot(f.x, f.z) > WORLD_RADIUS - 90) want = Math.atan2(-f.x, -f.z);
    // Pass every rock with room to spare: never point closer to it than the angle its width fills.
    let worst = 60;
    for (const r of ROCKS) {
      const rx = r.x - f.x, rz = r.z - f.z, d = Math.hypot(rx, rz), gap = d - r.r;
      if (gap > worst) continue;
      const at = Math.atan2(rx, rz), clear = Math.asin(Math.min(1, (r.r + 9) / d)) + 0.12, off = wrapAngle(want - at);
      if (Math.abs(off) < clear) { want = at + (wrapAngle(f.heading - at) < 0 ? -1 : 1) * clear; worst = gap; }
    }
    const steer = clamp(-wrapAngle(want - f.heading) * 1.8, -1, 1);
    f.wheel += clamp(steer - f.wheel, -1.4 * dt, 1.4 * dt);

    for (let g = 0; g < this.foeGuns.length; g++) {
      this.foeGuns[g] -= dt;
      if (this.foeGuns[g] <= 0 && far < RAID.reach && ours.flood < 1 && !this.holdFire && this.lay(g, ours, pose)) this.foeGuns[g] = RAID.reload * (0.8 + this.random() * 0.5);
    }
  }

  /** Aim where we will be when the ball gets there, with a gunner's unsteady hand. */
  private lay(gun: number, ours: Sim, pose: Pose): boolean {
    const c = RAIDER.cannons[gun], f = this.foe, p = this.p, q = this.q;
    muzzle(RAIDER, c, 0, 0, p, q);
    shipToWorld(this.foePose, p.x, p.y, p.z, q);
    const vx = Math.sin(ours.heading) * ours.speed - Math.sin(f.heading) * f.speed, vz = Math.cos(ours.heading) * ours.speed - Math.cos(f.heading) * f.speed;
    const time = Math.hypot(pose.x - q.x, pose.z - q.z) / GUN.speed;
    const tx = pose.x + vx * time - q.x, tz = pose.z + vz * time - q.z, along = Math.hypot(tx, tz);
    const lift = liftFor(along, pose.y + 0.7 - q.y);
    if (!Number.isFinite(lift)) return false;
    // The same direction seen from her own tilting deck.
    worldToShip(this.foePose, this.foePose.x + (tx / along) * Math.cos(lift), this.foePose.y + Math.sin(lift), this.foePose.z + (tz / along) * Math.cos(lift), p);
    const turn = wrapAngle(Math.atan2(p.x, p.z) - c.side * Math.PI / 2), up = Math.asin(clamp(p.y, -1, 1));
    if (Math.abs(turn) > GUN.traverse || up > GUN.high || up < GUN.low - 0.06) return false;
    const wild = 1 + 1.4 * Math.exp(-this.volleys++ / 5);
    const shake = () => (this.random() + this.random() + this.random() - 1.5) * 1.6 * RAID.spread * wild;
    this.shoot(1, RAIDER, this.foePose, f.speed, gun, turn + shake(), up + shake() * 0.8);
    return true;
  }

  private fly(ours: Sim, pose: Pose, sea: Sea, dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], from = s.age, to = (s.age += dt), p = ballAt(s, to, this.p);
      let k = '', t = to, at = p, ship = -1;
      if (s.ship === 1 && ours.flood < 1.3) { const h = sweepShip(this.def, pose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 0; t = h; at = this.q; } }
      if (s.ship === 0 && this.st.foe !== FOE.NONE) { const h = sweepShip(RAIDER, this.foePose, s, from, to, this.q); if (h >= 0) { k = 'ship'; ship = 1; t = h; at = this.q; } }
      if (!k && inRock(p)) k = 'rock';
      if (!k && p.y < sea.height(p.x, p.z)) k = 'sea';
      if (!k && to < 9) continue;
      this.shots.splice(i, 1);
      this.send('hit', { id: s.id, t: s.t + t, k: k || 'sea', ship, x: at.x, y: at.y, z: at.z });
      if (ship === 0) { this.breach(at.x, at.z); this.onBlast(at); }
      if (ship === 1 && this.foe.flood < 1) { this.foeHoles++; this.foe.flood = Math.min(1, this.foe.flood + RAID.damage); }
    }
  }
}
