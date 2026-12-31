import { HULL, leakage } from '@dreadmates/shared';

/**
 * What a raider's side takes, and how her men mend it. She has timbers as we do: a hole costs hull, a patch gives only a little of it back,
 * so what is shot out of her stays shot out and she leaks the faster for it. `planks` is all the good wood she carries; after that it is scrap.
 */
export const HURTS = {
  /** Hull a hole of size 1 costs her. */
  hole: 0.036,
  /** Seconds of one man's work on a hole, and good planks aboard. */
  patch: 2.8, planks: 12,
  /** Water one man at the pump throws out in a second. */
  pump: 0.05,
  /** How fast they still are at both, once half her crew are down. */
  few: 0.35,
  /** The same where the hands are new to it. */
  raw: { patch: 6, planks: 4, pump: 0.025 },
  /** Holes she can have at once. Past that a ball only lets more sea in. */
  most: 10, gush: 0.03,
} as const;

export interface Wound { x: number; z: number; size: number; mend: number; open: boolean }

export class Hurts {
  /** Mended by new hands. */
  raw = false;
  get trade(): { patch: number; planks: number; pump: number } { return this.raw ? HURTS.raw : HURTS; }
  hull = 1; planks: number = HURTS.planks;
  readonly holes: Wound[] = Array.from({ length: HURTS.most }, () => ({ x: 0, z: 0, size: 0, mend: 0, open: false }));

  renew(): void { this.hull = 1; this.planks = this.trade.planks; for (const h of this.holes) h.open = false; }
  get open(): number { let n = 0; for (const h of this.holes) if (h.open) n++; return n; }
  get leaking(): number { return leakage(this.holes, this.hull); }
  /** Hole her here, in her own space. Gives the water that comes in at once because there is nowhere left to hole. */
  strike(x: number, z: number, size: number): number {
    this.hull = Math.max(0, this.hull - HURTS.hole * size);
    const h = this.holes.find((o) => !o.open);
    if (!h) return HURTS.gush * size;
    h.x = x; h.z = z; h.size = size; h.mend = 0; h.open = true;
    return 0;
  }
  /** The hole that lets in most, for whoever is free to see to it. One already begun is finished first. */
  worst(): Wound | undefined {
    let best: Wound | undefined;
    for (const h of this.holes) if (h.open && (!best || h.size + h.mend * 9 > best.size + best.mend * 9)) best = h;
    return best;
  }
  /** One step of a man's work on it. True when that has closed it. */
  patch(h: Wound, dt: number): boolean {
    h.mend += dt / (this.trade.patch * (this.planks > 0 ? 1 : HULL.scrap));
    if (h.mend < 1) return false;
    h.open = false; h.mend = 0;
    if (this.planks > 0) { this.planks--; this.hull = Math.min(1, this.hull + HURTS.hole * h.size * HULL.patched); }
    return true;
  }
}
