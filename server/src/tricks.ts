import { FOE_MEN, GRAND, GRAPNEL, HOTSHOT, PLAY, RAIDER, SMOKE, TRICK, TRICKS, WORK, nearSpot, onFoe, packTrick, passes, railSpot, shipToWorld, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { MOOD } from './captain.ts';
import type { Stage } from './aces.ts';
import type { Foe, Sim } from './foe.ts';
import type { VoyageState } from './schema.ts';
import type { Hit, Targets } from './targets.ts';

/** When she thinks of it: hull below which she wants smoke, how near we must be for that and for hot shot, and the least time after she turns up before anything at all. */
const WHEN = { worn: 0.75, near: 80, first: 9 } as const;

/** One raider captain's trick: nothing for most, and at the most one for any. The man who does it can be stopped by hurting him while he is at it. */
export class Tricks {
  kind: number = TRICK.NONE; play: number = PLAY.READY;
  /** Who is at it. */
  man = 0;
  /** Seconds left of this part of it, and until she may try again. */
  /** The tests' way to have it at once, whether he would or not. */
  now = false;
  private left = 0; private rest: number = WHEN.first;
  /** Red-hot balls still to be fired. */
  hot = 0;
  /** What the line can still take, and where on our rail it holds, in our ship's space. */
  tough = 0; private spot = 0; readonly holds: Vec3 = { x: 0, y: 0, z: 0 };
  /** Shared with the heroes of both raiders: one big thing at a time. */
  stage: Stage = { free: 0 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  private foe: Foe; private st: VoyageState;
  constructor(st: VoyageState, foe: Foe) { this.st = st; this.foe = foe; }

  /** A new ship, with this captain. */
  deal(kind: number): void { this.kind = kind; this.play = PLAY.READY; this.left = this.hot = this.tough = 0; this.rest = WHEN.first; this.show(); }
  /** Hidden in her own smoke. */
  get hidden(): boolean { return this.kind === TRICK.SMOKE && this.play === PLAY.ON; }
  /** A line of hers holds our rail. */
  get hooked(): boolean { return this.kind === TRICK.HOOK && this.play === PLAY.ON; }
  /** Somebody is about to do it. */
  get warns(): boolean { return this.play === PLAY.WARNING; }
  /** Her guns wait for the brazier. */
  get heating(): boolean { return this.kind === TRICK.HOT && this.play === PLAY.WARNING; }
  /** Is this man at it now? Then he does nothing else. */
  at(i: number): boolean { return this.play === PLAY.WARNING && this.man === i; }
  /** This man has been hurt, or held, or blinded. */
  struck(i: number, send: (type: string, m: unknown) => void): void {
    if (!this.at(i)) return;
    this.end(); send('news', 'trick-spoilt');
  }
  /** The next ball she fires: is it hot? */
  ball(): boolean { if (!this.hot) return false; if (!--this.hot && this.play === PLAY.ON) this.end(); return true; }
  end(): void { this.play = PLAY.READY; this.left = this.hot = this.spot = 0; this.rest = this.kind ? TRICKS[this.kind as 1].again : 0; this.show(); }
  private show(): void { const f = this.st.foes[this.foe.id], n = this.kind ? packTrick(this.kind, this.play, this.man, this.spot) : 0; if (f.trick !== n) f.trick = n; }

  /** Once a step, while she is about. `quiet` when she has no business fighting us just now. */
  step(ours: Sim, def: ShipDef, pose: Pose, quiet: boolean, send: (type: string, m: unknown) => void, dt: number): void {
    if (!this.kind) return;
    const { foe } = this, far = Math.hypot(foe.x - ours.x, foe.z - ours.z), k = TRICKS[this.kind as 1], { crew } = foe;
    if (!foe.sailing || foe.boarded || !crew || foe.adrift || quiet) { if (this.play) this.end(); return; }
    if (this.play === PLAY.READY) {
      if (!this.now && ((this.rest -= dt) > 0 || this.st.t < this.stage.free || !this.wants(far))) return;
      this.now = false;
      this.man = this.hand();
      if (this.man < 0) return;
      this.play = PLAY.WARNING; this.left = k.warn; this.stage.free = this.st.t + k.warn + GRAND.apart; this.show();
      send('news', this.kind === TRICK.SMOKE ? 'trick-smoke' : this.kind === TRICK.HOT ? 'trick-hot' : 'trick-hook');
      return;
    }
    this.left -= dt;
    if (this.play === PLAY.WARNING) {
      if (!crew.up(this.man)) return this.end();
      if (this.left > 0) return;
      if (this.kind === TRICK.HOOK && !this.throws(def, pose, far)) return this.end();
      if (this.kind === TRICK.HOT) this.hot = HOTSHOT.balls;
      if (this.kind === TRICK.HOOK) send('news', 'trick-hooked');
      this.play = PLAY.ON; this.left = k.lasts; this.show();
      return;
    }
    if (this.left <= 0 || this.hooked && far > GRAPNEL.parts) return this.end();
    if (this.hooked) this.haul(ours, def, dt);
  }
  private wants(far: number): boolean {
    const { foe } = this, { mood } = foe.captain;
    if (this.kind === TRICK.SMOKE) return far < WHEN.near && (mood === MOOD.AWAY || foe.hurts.hull < WHEN.worn && foe.hurts.open > 0);
    if (this.kind === TRICK.HOT) return far < WHEN.near && mood !== MOOD.AWAY && mood !== MOOD.BOARD;
    return far < GRAPNEL.reach && mood === MOOD.BOARD && !this.st.works.some((w) => w.kind === WORK.LINES && onFoe(w.frame));
  }
  /** The captain lights the smoke himself. The rest is a gunner's work, at his place by the rail. */
  private hand(): number {
    const crew = this.foe.crew!;
    if (this.kind === TRICK.SMOKE) return crew.up(0) ? 0 : -1;
    for (let i = 1; i < FOE_MEN; i++) { const m = crew.fencers.men[i]; if (crew.up(i) && !m.over && !m.leap && !m.errand && !crew.fencers.busy(i)) return i; }
    return -1;
  }
  /** Over our rail, at the place nearest to him who throws. */
  private throws(def: ShipDef, pose: Pose, far: number): boolean {
    const w = this.w;
    if (far > GRAPNEL.reach || !this.foe.crew!.stands(this.man, w)) return false;
    worldToShip(pose, w.x, w.y, w.z, w);
    this.spot = nearSpot(def, w.x, w.z); railSpot(def, this.spot, this.holds); this.tough = GRAPNEL.tough;
    return true;
  }
  /** She comes in along the line, and we drag her with us. */
  private haul(ours: Sim, def: ShipDef, dt: number): void {
    const { foe } = this, sin = Math.sin(ours.heading), cos = Math.cos(ours.heading), off = Math.sign(this.holds.x) * (def.beam + RAIDER.beam + 0.7), dx = ours.x + cos * off - foe.x, dz = ours.z - sin * off - foe.z, far = Math.hypot(dx, dz), by = Math.min(far, GRAPNEL.haul * dt);
    if (far > 1e-3) { foe.x += dx / far * by; foe.z += dz / far * by; }
    if (ours.speed > GRAPNEL.tow) ours.speed += (GRAPNEL.tow - ours.speed) * (1 - Math.exp(-dt));
  }
}
/** How far off aim goes at this one. */
export const veiled = (f: Foe | undefined): number => (f?.tricks.hidden || f?.aces.hidden ? SMOKE.wild : 1);

/** The lines that hold our rail: anybody's blade parts one, and so does a ball from a gun in the hand. Numbered as the raiders are. */
export class Grapnels implements Targets {
  readonly kind = 0;
  private foes: readonly Foe[]; private pose: (ago: number) => Pose; private send: (type: string, m: unknown) => void; private a: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(foes: readonly Foe[], /** How our ship lay so many steps ago. */ pose: (ago: number) => Pose, send: (type: string, m: unknown) => void) { this.foes = foes; this.pose = pose; this.send = send; }
  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): Hit | undefined {
    let hit: Hit | undefined;
    for (const f of this.foes) {
      if (!f.tricks.hooked) continue;
      const { holds: at } = f.tricks, w = shipToWorld(this.pose(ago), at.x, at.y, at.z, this.a), along = passes(from, to, w.x, w.z, w.y - GRAPNEL.r, w.y + GRAPNEL.r, GRAPNEL.r + Math.min(radius, 0.25));
      if (along >= 0 && (!hit || along < hit.along)) hit = { id: f.id, along };
    }
    return hit;
  }
  strike(id: number, damage: number): void {
    const { tricks } = this.foes[id];
    if (!tricks.hooked || (tricks.tough -= damage) > 0) return;
    tricks.end(); this.send('news', 'trick-cut');
  }
}
