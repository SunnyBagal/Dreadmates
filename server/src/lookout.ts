import { FRAME, GLASS, ISLANDS, ITEM, LOOT, SHARK, SPY, foeOf, onFoe, shipToWorld, wields, type Pose, type Vec3 } from '@dreadmates/shared';
import { FOE } from './foe.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';

/** Seconds before the same eye can mark something else. */
const BREATHER = 0.5;

/** What the crew point out to each other through the spyglass. Clients say what they are looking at; this makes sure it is there to be seen. */
export class Lookout {
  private last = new Map<number, number>();
  private at: Vec3 = { x: 0, y: 0, z: 0 }; private eye: Vec3 = { x: 0, y: 0, z: 0 };
  private st: VoyageState; private pose: Pose; private tell: (type: string, m: object) => void;
  constructor(st: VoyageState, pose: Pose, tell: (type: string, m: object) => void) { this.st = st; this.pose = pose; this.tell = tell; }

  spy(p: PlayerSchema, m: unknown): boolean {
    const { what, id } = (m ?? {}) as { what?: unknown; id?: unknown }, { st, at, eye } = this;
    if (typeof what !== 'number' || typeof id !== 'number' || !Number.isInteger(id) || id < 0) return false;
    if (wields(p) !== ITEM.GLASS || st.hp[p.slot] <= 0 || st.t - (this.last.get(p.slot) ?? -9) < BREATHER) return false;
    if (!this.find(what, id, p.slot, at)) return false;
    if (p.frame === FRAME.SHIP) shipToWorld(this.pose, p.x, p.y, p.z, eye); else if (onFoe(p.frame)) { const s = st.foes[foeOf(p.frame)].ship; eye.x = s.x; eye.z = s.z; } else { eye.x = p.x; eye.z = p.z; }
    if (Math.hypot(at.x - eye.x, at.z - eye.z) > GLASS.far) return false;
    this.last.set(p.slot, st.t);
    this.tell('spied', { t: st.t, slot: p.slot, what, id });
    return true;
  }
  private find(what: number, id: number, by: number, out: Vec3): boolean {
    const { st } = this, set = (o: { x: number; z: number }) => { out.x = o.x; out.z = o.z; return true; };
    if (what === SPY.RAIDER) { const f = st.foes[id]; return !!f && f.is === FOE.SAILING && set(f.ship); }
    if (what === SPY.ISLAND) return id < ISLANDS.length && set(ISLANDS[id]);
    if (what === SPY.SWIMMER) { for (const p of st.players.values()) if (p.slot === id && id !== by && p.frame === FRAME.WATER) return set(p); return false; }
    if (what === SPY.SHARK) { const s = st.sharks[id]; return !!s && s.act !== SHARK.GONE && s.act !== SHARK.DEAD && set(s); }
    // Nothing buried or sunk is given away, and nothing in someone's arms or on our own deck needs finding.
    if (what === SPY.LOOT) { const l = st.loot[id]; return !!l && l.kind !== LOOT.NONE && !l.deep && !l.by && l.frame !== FRAME.SHIP && set(l); }
    return false;
  }
}
