import { PLIGHT, VERB, type Vec3 } from '@dreadmates/shared';

const VERBS = 7;
/** What is being done to a number of enemies, and for how much longer. Each enemy asks here, and decides for itself what it means. */
export class Plights {
  private left: Float32Array; private force: Float32Array; private src: Float32Array;
  constructor(many: number) { this.left = new Float32Array(many * VERBS); this.force = new Float32Array(many * VERBS); this.src = new Float32Array(many * VERBS * 2); }
  /** Lay it on for so long. What is already there and stronger, or longer, stays. */
  lay(i: number, verb: number, force: number, seconds: number, from: Vec3): void {
    const k = i * VERBS + verb;
    if (!(force > 0) || !(seconds > 0)) return;
    this.force[k] = this.left[k] > 0 ? Math.max(this.force[k], force) : force;
    this.left[k] = Math.max(this.left[k], seconds);
    this.src[k * 2] = from.x; this.src[k * 2 + 1] = from.z;
  }
  /** Once a step. */
  step(dt: number): void { for (let k = 0; k < this.left.length; k++) if (this.left[k] > 0) this.left[k] -= dt; }
  /** How strongly this is on it now, or 0. */
  on(i: number, verb: number): number { const k = i * VERBS + verb; return this.left[k] > 0 ? this.force[k] : 0; }
  /** Metres a second something at `x`, `z` is moved by pulling and pushing together. A pull lets go within `near` of where it comes from. */
  drift(i: number, x: number, z: number, out: { x: number; z: number }, near = 0.8): boolean {
    out.x = out.z = 0;
    for (const verb of [VERB.PULL, VERB.PUSH]) {
      const v = this.on(i, verb), k = i * VERBS + verb;
      if (!v) continue;
      const dx = this.src[k * 2] - x, dz = this.src[k * 2 + 1] - z, far = Math.hypot(dx, dz);
      if (verb === VERB.PULL && far < near) { this.left[k] = 0; continue; }
      const by = (verb === VERB.PULL ? v : -v) / Math.max(far, 1e-3);
      out.x += dx * by; out.z += dz * by;
    }
    return out.x !== 0 || out.z !== 0;
  }
  /** Bits of PLIGHT, for all to see. */
  bits(i: number): number { return (this.on(i, VERB.HOLD) ? PLIGHT.HELD : 0) | (this.on(i, VERB.BLIND) ? PLIGHT.BLIND : 0) | (this.on(i, VERB.BURN) ? PLIGHT.BURNING : 0) | (this.on(i, VERB.DAZE) ? PLIGHT.DAZED : 0) | (this.on(i, VERB.CHARM) ? PLIGHT.CHARMED : 0); }
  lift(i: number, verb: number): void { this.left[i * VERBS + verb] = 0; }
  clear(i?: number): void { if (i === undefined) this.left.fill(0); else this.left.fill(0, i * VERBS, (i + 1) * VERBS); }
}
