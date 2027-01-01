import { BOON, glimpsed, type Pose } from '@dreadmates/shared';
import type { Foe } from './foe.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';

/**
 * Something that stands on a deck or ashore and is taken for one of the crew: one of Silk's doubles, or a pot whose smoke gives it away. It has just
 * enough of a player about it that whoever aims at one can aim at the other.
 */
export interface Doll {
  slot: -1; frame: number; x: number; y: number; z: number; yaw: number; item: 0; charge: 0; blows: 0; guard: 0; cut: 0; station: 0; hero: 0; load: 0;
  girth: number; tall: number;
  /** How much nearer than it is it seems to a gunner, 1 being not at all. The smaller, the more it draws them. */
  draws: number;
  /** No likeness of anybody, only a thing that draws them. The Bellwarden is not taken in by it. */
  thing?: boolean;
  /** Goes at a touch: a blast that would hurt somebody standing there is enough. */
  frail?: boolean;
  /** It has been shot, cut or kicked: so hard, and which way, for whoever cares. */
  hit(by?: number, x?: number, z?: number): void;
}
export const doll = (o: Pick<Doll, 'frame' | 'x' | 'y' | 'z' | 'girth' | 'tall' | 'draws' | 'thing' | 'frail' | 'hit'>): Doll => ({ slot: -1, yaw: 0, item: 0, charge: 0, blows: 0, guard: 0, cut: 0, station: 0, hero: 0, load: 0, ...o });

/** Whom somebody goes for: one of us, or what he takes for one of us. */
export type Mark = PlayerSchema | Doll;
export const isDoll = (m: Mark): m is Doll => 'draws' in m;

/** Where a raider's gunners think we are. */
export interface Seeming { x: number; z: number; heading: number; speed: number }

/** What the raiders and the guardians are given to see that is not so. Whoever picks somebody to go for asks here. */
export class Ruses {
  readonly dolls: Doll[] = [];
  /** Set while there are false ships about, or fog: where this raider's next shot goes, if not at us. */
  seeming: ((f: Foe, ours: Pose) => Seeming | undefined) | undefined;
  /** Set while she is led astray: what this raider's captain steers for, if not for us. */
  lure: ((f: Foe) => { x: number; z: number } | undefined) | undefined;
  /** Set while we lie hidden in fog: has this raider lost sight of us and everybody aboard? */
  lost: ((f: Foe) => boolean) | undefined;
  /** Who of us stands in the smoke of a bomb. */
  readonly smoked = new Set<number>();
  /** Set at the same time as `seeming`: would a gun of ours, going off now, take them by surprise? */
  ambush: (() => boolean) | undefined;
  private st: VoyageState;
  constructor(st: VoyageState) { this.st = st; }
  /** Nobody notices them just now. */
  unseen(slot: number): boolean { return slot >= 0 && (((this.st.boons[slot] ?? 0) & BOON.UNSEEN) !== 0 || this.smoked.has(slot) && !glimpsed(this.st.t, slot)); }
  /** Something has gone off within `reach` of a place in this frame's own space. */
  jolt(frame: number, at: { x: number; y: number; z: number }, reach: number): void { for (const d of [...this.dolls]) if (d.frail && d.frame === frame && Math.hypot(d.x - at.x, d.y + 0.9 - at.y, d.z - at.z) < reach) d.hit(); }
  drop(d: Doll): void { const i = this.dolls.indexOf(d); if (i >= 0) this.dolls.splice(i, 1); }
}
