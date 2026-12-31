import { HOLES, HULL, holeFor, leakage, patchTime, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { HoleSchema, type VoyageState } from './schema.ts';

/** Our own ship's side: the holes in it, how sound it is, and the mending of both. The water itself is the battle's. */
export class Timbers {
  /** Water let in at once by blows with no sound timber left to hole. The battle takes it from here. */
  gush = 0;
  private st: VoyageState;
  private def: ShipDef;
  private random: () => number;
  private l: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(st: VoyageState, def: ShipDef, random: () => number) {
    this.st = st; this.def = def; this.random = random;
    for (let i = 0; i < HOLES; i++) { const h = new HoleSchema(); h.open = false; h.x = h.y = h.z = h.mend = h.size = 0; st.holes.push(h); }
    st.hull = 1; st.repair = 0;
    // Two to be going on with, until whoever fits her out says otherwise.
    st.planks ??= 2;
  }

  get open(): number { let n = 0; for (const h of this.st.holes) if (h.open) n++; return n; }
  /** What is coming in, for `stepFlood`. */
  get leaking(): number { return this.held ? 0 : leakage(this.st.holes, this.st.hull, this.shut); }
  /** Which side is covered, 1 or -1, or 0 for neither, and whether the whole ship is held up by something better than timber. */
  shut = 0; held = false;
  /** Holes she was spared while she was held up. */
  owed = 0;

  /** Hole her here, in her own space. Without a size, it is one that a cannonball might make. */
  breach(x: number, z: number, size = HULL.least + this.random() * (HULL.most - HULL.least)): void {
    if (this.held) { this.owed++; return; }
    const st = this.st;
    size /= this.def.stout;
    st.hull = Math.max(0, st.hull - HULL.hole * size);
    // Sound timber first, then old patches.
    // A small ship has room for fewer than a great one.
    const hole = this.open >= this.def.holes ? undefined : st.holes.find((h) => !h.open && h.x === 0) ?? st.holes.find((h) => !h.open);
    // Nowhere left to hit: it just lets more sea in, by its size.
    if (!hole) { this.gush += 0.06 * size / this.def.roomy; return; }
    holeFor(this.def, x, z, this.random(), this.l);
    hole.x = this.l.x; hole.y = this.l.y; hole.z = this.l.z; hole.mend = 0; hole.size = size; hole.open = true;
  }

  /** One step of somebody's work on a hole. True when that has closed it. */
  patch(h: HoleSchema, dt: number): boolean {
    h.mend += dt * (1 / patchTime(this.st.planks) + EBB);
    if (h.mend < 1) return false;
    this.seal(h);
    return true;
  }
  /** A patch is on, however it got there. */
  seal(h: HoleSchema): void {
    h.open = false; h.mend = 0;
    if (this.st.planks > 0) this.gain(HULL.hole * h.size * HULL.patched);
  }

  /** One step of nailing on a new plank, by someone standing at `x`, `z`. True when it is on. The nearest old patch goes. */
  plank(x: number, z: number, dt: number): boolean {
    const st = this.st;
    st.repair += dt * (1 / HULL.set + EBB);
    if (st.repair < 1) return false;
    st.repair = 0; st.planks--;
    this.gain(HULL.plank);
    let near: HoleSchema | undefined, far = Infinity;
    for (const h of st.holes) {
      if (h.open || h.x === 0) continue;
      const off = Math.hypot(h.x - x, h.z - z);
      if (off < far) { far = off; near = h; }
    }
    if (near) near.x = near.y = near.z = 0;
    return true;
  }
  private gain(by: number): void {
    const st = this.st;
    st.hull = Math.min(1, st.hull + by);
    if (st.hull < 0.999) return;
    st.hull = 1;
    for (const h of st.holes) if (!h.open) h.x = h.y = h.z = 0;
  }

  /** Once a step: half-finished work comes loose once nobody is at it. */
  step(dt: number): void {
    const st = this.st;
    for (const h of st.holes) if (h.open && h.mend > 0) h.mend = Math.max(0, h.mend - dt * EBB);
    if (st.repair > 0) st.repair = Math.max(0, st.repair - dt * EBB);
  }

  /** The crew has changed ships, and `was` is the hold of the one they left. Her hurts are theirs to mend still: each goes to the same place in the new one's side. */
  carry(was: ShipDef['hold']): void {
    const now = this.def.hold;
    for (const h of this.st.holes) {
      if (h.x === 0) continue;
      holeFor(this.def, h.x, now.z0 + ((h.z - was.z0) / (was.z1 - was.z0)) * (now.z1 - now.z0), (h.y - was.floor - 0.45) / 0.45, this.l);
      h.x = this.l.x; h.y = this.l.y; h.z = this.l.z;
    }
    this.st.repair = 0;
  }

  /** As sound as the day she was launched. */
  renew(): void {
    for (const h of this.st.holes) { h.open = false; h.mend = h.x = h.y = h.z = h.size = 0; }
    this.st.hull = 1; this.st.repair = 0; this.gush = 0;
  }
}
/** Share of a job lost each second it is left. */
const EBB = 0.25;
