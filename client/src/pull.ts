import { GUARD_POSTS, type Drawing } from '@dreadmates/shared';

/** Moments kept, two steps apart: well over half a second. */
const KEPT = 32, MANY = GUARD_POSTS.length;

/**
 * Where the guardians stood and whom they drew, by the shared clock. We are dragged by what we saw at the moment of each input, and the server
 * does the same with the same moment. So the two agree from the first step of it, however long the line, and nothing has to be put right afterwards.
 */
export class Pull {
  private times = new Float64Array(KEPT).fill(-1);
  private ring = new Float64Array(KEPT * MANY * 3);
  private n = 0;
  private out: Drawing[] = GUARD_POSTS.map(() => ({ x: 0, z: 0, wind: 0 }));

  /** Word from the server, for the moment `t`. `guards` is missing while we are too far off to be told of them. */
  record(t: number, guards: ArrayLike<Drawing> | undefined): void {
    const step = Math.round(t * 60);
    if (this.n && this.times[(this.n - 1) % KEPT] === step) this.n--;
    const k = this.n++ % KEPT; this.times[k] = step;
    for (let i = 0; i < MANY; i++) { const at = (k * MANY + i) * 3, g = guards?.[i]; this.ring[at] = g?.x ?? 0; this.ring[at + 1] = g?.z ?? 0; this.ring[at + 2] = g?.wind ?? 0; }
  }
  /** As it was at `seen`, in steps, wrapped as an input has it. */
  at(seen: number): Drawing[] | undefined {
    if (!this.n) return undefined;
    // Back from the newest to the last one not after it.
    let k = this.n - 1; const first = Math.max(0, this.n - KEPT);
    while (k > first && ((seen - this.times[k % KEPT]) & 0xffff) > 0x7fff) k--;
    const a = k % KEPT, b = Math.min(k + 1, this.n - 1) % KEPT, span = this.times[b] - this.times[a], q = span > 0 ? Math.min(1, Math.max(0, ((seen - this.times[a]) << 16 >> 16) / span)) : 0;
    for (let i = 0; i < MANY; i++) {
      const o = this.out[i], x = (a * MANY + i) * 3, y = (b * MANY + i) * 3, R = this.ring;
      o.x = R[x] + (R[y] - R[x]) * q; o.z = R[x + 1] + (R[y + 1] - R[x + 1]) * q; o.wind = R[x + 2];
    }
    return this.out;
  }
}
