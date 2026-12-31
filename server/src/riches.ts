import { FRAME, ISLANDS, PLACES_OFF, PLACES_ON, RICHES, islandAt, rich, richly } from '@dreadmates/shared';
import type { Haul } from './haul.ts';
import type { VoyageState } from './schema.ts';

/** Metres from one of the crew at which something comes out of hiding, and from all of them at which it goes back; and seconds between looks. */
const SHOWS = 48, HIDES = 130, LOOKS = 0.4;
/** One thing lying somewhere. `slot` is its place in the crew's loot while somebody is near enough to see it, or -1. */
interface Piece { x: number; z: number; slot: number; yaw: number }
interface Trove { which: number; pieces: Piece[]; known: boolean }

/**
 * Deals out what lies about the islands, and keeps it to itself. A thing enters the loot everyone is sent only when one of the crew is near enough to see it,
 * so nobody learns what an island holds by reading what their browser was told. See `shared/src/riches.ts`.
 */
export class Riches {
  private st: VoyageState;
  private haul: Haul;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  readonly troves: (Trove | undefined)[] = ISLANDS.map(() => undefined);
  private wait = 0;

  constructor(st: VoyageState, haul: Haul, send: (type: string, m: unknown) => void, random: () => number) {
    this.st = st; this.haul = haul; this.send = send; this.random = random;
    haul.riches = (a) => this.troves.some((t) => t?.pieces.some((p) => p.slot >= 0 && st.loot[p.slot] === a && this.lies(t, p)));
    this.deal();
  }
  /** Deal afresh, everywhere but where some of the crew are now. No two islands get the same thing while there is something else to give. */
  deal(): void {
    const here = new Set([...this.st.players.values()].map((p) => (p.frame === FRAME.LAND ? islandAt(p.x, p.z)?.id : undefined))), pack: number[] = [];
    for (const i of ISLANDS) {
      const old = this.troves[i.id];
      if (!rich(i) || here.has(i.id)) continue;
      if (!pack.length) pack.push(...this.shuffle(RICHES.map((_, n) => n)));
      if (old) for (const p of old.pieces) this.hide(old, p);
      const which = pack.pop()!, { least, most, sunk } = RICHES[which], n = least + (i.bounty ?? 0) + Math.floor(this.random() * (most - least + 1));
      const pieces = this.shuffle((sunk ? PLACES_OFF : PLACES_ON)[i.id].slice()).slice(0, n).map(({ x, z }) => ({ x, z, slot: -1, yaw: this.random() * 6.28 }));
      this.troves[i.id] = { which, pieces, known: false };
      this.st.riches[i.id] = 0;
    }
  }
  private shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(this.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }

  /** Is this still lying where it was dealt? */
  private lies(t: Trove, p: Piece): boolean { const a = this.st.loot[p.slot]; return a.kind === RICHES[t.which].kind && !a.by && Math.hypot(a.x - p.x, a.z - p.z) < 0.05; }
  private hide(t: Trove, p: Piece): void { if (p.slot >= 0 && this.lies(t, p)) this.st.loot[p.slot].kind = 0; p.slot = -1; }

  /** Called every step. */
  step(dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.wait = LOOKS;
    const st = this.st;
    for (const i of ISLANDS) {
      const t = this.troves[i.id];
      if (!t) continue;
      let near = Infinity, ashore = false;
      for (const p of st.players.values()) {
        const ours = p.frame === FRAME.SHIP, x = ours ? st.ship.x : p.x, z = ours ? st.ship.z : p.z;
        if (p.frame >= FRAME.FOE) continue;
        near = Math.min(near, Math.hypot(x - i.x, z - i.z));
        if (!p.bot && p.frame === FRAME.LAND && islandAt(p.x, p.z) === i) ashore = true;
      }
      for (let n = t.pieces.length - 1; n >= 0; n--) {
        const p = t.pieces[n];
        if (p.slot >= 0) {
          // Taken: from now on it is loot like any other.
          if (!this.lies(t, p)) { t.pieces.splice(n, 1); ashore = true; }
          else if (near > i.r + HIDES) this.hide(t, p);
        } else if (near < i.r + SHOWS) {
          for (const q of st.players.values()) {
            if (q.frame !== FRAME.LAND && q.frame !== FRAME.WATER || Math.hypot(q.x - p.x, q.z - p.z) > SHOWS) continue;
            const { kind, sunk } = RICHES[t.which];
            p.slot = sunk ? this.haul.sink(kind, p.x, p.z, p.yaw) : this.haul.lodge(kind, p.x, p.z, p.yaw);
            // Whatever lay there already has pushed it a step aside, and that is its place from now on.
            if (p.slot >= 0) { const { x, z } = st.loot[p.slot]; p.x = x; p.z = z; }
            break;
          }
        }
      }
      if (ashore && !t.known) { t.known = true; if (t.pieces.length) this.send('news', `riches:${i.id}:${t.which}:${t.pieces.length}`); }
      if (t.known) { const v = richly(t.which, t.pieces.length); if (st.riches[i.id] !== v) st.riches[i.id] = v; }
    }
  }
}
