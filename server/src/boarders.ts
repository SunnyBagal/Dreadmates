import { DT, RAIDER, clamp, hullHalfWidth, shipToWorld, worldToShip, type Timber, type Vec3 } from '@dreadmates/shared';
import { MOOD } from './captain.ts';
import type { Fencers } from './fencers.ts';
import type { Foe } from './foe.ts';

/** How they come over: metres of water between the rails that they will leap, seconds lying there with steel drawn before the first of them does, seconds between one and the next, and how long with nobody to fight before they go home. */
export const BOARD = { /** Two come over. The third minds her guns, and her captain her wheel. */ most: 2, gap: 3.4, ready: 2.5, next: 1.1, bored: 9, /** what is left of a man, as a share, at which he has had enough of our deck and goes home, and stays there: over the rail, or in with a splash and `swim` seconds under water when she lies too far off */ enough: 0.5, swim: 3.2, /** seconds he stands open before that, getting clear of whoever is at him */ clear: 0.5, /** metres off at which those left behind are lost to her: well beyond where she lies to fight, for Rook crosses from there */ left: 70 } as const;

/** Her gunners coming over our rail, and going home again. The captain stays at his wheel. */
export class Boarders {
  /** Seconds until each who has had enough is clear to go, or -1. And who has been sent home: he does not come again in this fight. */
  private clear = [-1, -1, -1, -1]; private done = new Set<number>();
  private near = 0; private wait = 0; private idle = 0;
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private b: Vec3 = { x: 0, y: 0, z: 0 };
  private foe: Foe; private men: Fencers; private send: (type: string, m: unknown) => void; private lose: (i: number) => void;
  constructor(foe: Foe, men: Fencers, send: (type: string, m: unknown) => void, lose: (i: number) => void) { this.foe = foe; this.men = men; this.send = send; this.lose = lose; }

  reset(): void { this.near = this.wait = this.idle = 0; this.clear.fill(-1); this.done.clear(); }
  /** Has he had enough of our deck for good? */
  beaten(i: number): boolean { return this.done.has(i); }
  /** Once a step. `up` says who still stands, and `ours` is our ship, and `taken` that the tornado has theirs. */
  step(up: (i: number) => boolean, ours: Timber, health: (i: number) => number = () => 1, taken = false): void {
    const { foe } = this, { men } = this.men;
    this.wait = Math.max(0, this.wait - DT);
    let over = 0;
    for (let i = 1; i < men.length; i++) if (men[i].over && up(i)) over++;
    const far = Math.hypot(foe.x - ours.pose.x, foe.z - ours.pose.z), close = this.gap(ours) < BOARD.gap;
    if (over) {
      // Their own ship has gone, one way or another: over the side with them.
      if (!foe.sailing || foe.fled || taken || far > BOARD.left) { for (let i = 1; i < men.length; i++) if (men[i].over && up(i)) this.lose(i); return; }
      this.idle = this.men.here.length ? 0 : this.idle + DT;
    }
    const come = foe.sailing && !taken && !foe.boarded && /* Nobody leaps into a fog. */ !foe.ruses.lost && foe.captain.mood === MOOD.BOARD, home = this.idle > BOARD.bored || foe.captain.mood === MOOD.AWAY || foe.boarded;
    this.near = close && come ? this.near + DT : 0;
    // Nobody stays to be cut down, but for those who are new to it.
    const spent = (i: number): boolean => !foe.raw && (this.done.has(i) || health(i) < BOARD.enough);
    if (foe.sailing && !foe.boarded) for (let i = 1; i < men.length; i++) {
      const m = men[i];
      if (!m.over || m.leap || !up(i) || !spent(i)) { this.clear[i] = -1; continue; }
      // He cannot simply jump: first he has to get clear, and there he can be finished.
      if (this.clear[i] < 0) { this.clear[i] = BOARD.clear; m.act = m.guard = 0; m.reel = Math.max(m.reel, Math.round(BOARD.clear / DT)); continue; }
      if ((this.clear[i] -= DT) > 0 || m.reel) { this.clear[i] = Math.max(0, this.clear[i]); continue; }
      this.done.add(i); this.clear[i] = -1; this.leap(i, ours, close ? 0 : BOARD.swim);
    }
    if (this.wait > 0) return;
    if (!close) return;
    for (let i = 1; i < men.length; i++) {
      const m = men[i];
      if (!up(i) || m.leap || m.reel || m.errand || this.men.charmed(i) || !m.over && this.men.busy(i)) continue;
      if (m.over ? !home : spent(i) || over >= (foe.last ? men.length : BOARD.most) || this.men.keeper === i || !come || home || this.near < BOARD.ready || !this.men.here.length) continue;
      if (!over && !m.over) this.send('news', 'boarders');
      this.leap(i, ours);
      this.wait = BOARD.next;
      return;
    }
  }
  /** Water between the two rails amidships. */
  private gap(ours: Timber): number {
    const p = this.foe.pose, l = worldToShip(ours.pose, p.x, p.y, p.z, this.a), z = clamp(l.z, ours.def.stern + 3, ours.def.bow - 3);
    const turned = Math.abs(Math.cos(p.heading - ours.pose.heading));
    return turned < 0.85 || Math.abs(l.z) > 9 ? 99 : Math.abs(l.x) - hullHalfWidth(ours.def, z) - RAIDER.beam;
  }
  /** From one deck to the other, landing a step inside the rail. */
  private leap(i: number, ours: Timber, under = 0): void {
    const m = this.men.men[i], { p } = m, from = m.over ? ours : { def: RAIDER, pose: this.foe.pose }, to = m.over ? { def: RAIDER, pose: this.foe.pose } : ours;
    const w = shipToWorld(from.pose, p.x, p.y, p.z, this.a), l = worldToShip(to.pose, w.x, w.y, w.z, this.b), d = to.def, z = clamp(l.z, d.stern + 4, d.bow - 3.5);
    this.men.launch(i, !m.over, l, Math.sign(l.x) * (hullHalfWidth(d, z) - 1.1), d.deck, z, under);
    this.idle = 0;
  }
}
