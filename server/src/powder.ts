import {
  FIRES, FOES, FRAME, foeOf, onFoe, KEG, LOOT, LOOT_SLOTS, STATION, VERB, hullHalfWidth, shipToWorld, worldToShip, worldY,
  type Loot, type Pose, type Sea, type ShipDef, type Vec3,
} from '@dreadmates/shared';
import type { PlayerSchema, VoyageState } from './schema.ts';
import { KIND, type Targets } from './targets.ts';

/** What a blast can reach, which is the room's to know. */
export interface Surroundings {
  st: VoyageState; def: ShipDef; pose: Pose; sea: Sea;
  /** The raider of this number, if she is still worth holing. */
  foe(id: number): { def: ShipDef; pose: Pose } | undefined;
  holeOurs(x: number, z: number): void;
  holeFoe(id: number): void;
  hurt(p: PlayerSchema, by: number): void;
  /** Everything else that can be hurt. The kegs themselves may be in it. */
  targets: readonly Targets[];
  send(type: string, m: unknown): void;
}

/** Kegs of gunpowder: struck by anything, or left on a fire, they go up, and set off others near them. A target's id is its place in the loot. */
export class Powder implements Targets {
  readonly kind = KIND.POWDER;
  readonly things = true;
  /** Seconds until each goes up. 0 is safe. */
  private fuse = new Float32Array(LOOT_SLOTS);
  private at: Vec3 = { x: 0, y: 0, z: 0 };
  private l: Vec3 = { x: 0, y: 0, z: 0 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  private low: Vec3 = { x: 0, y: 0, z: 0 };
  private high: Vec3 = { x: 0, y: 0, z: 0 };
  private room: Surroundings;
  constructor(room: Surroundings) { this.room = room; }

  /** The middle of a keg, in the world. */
  private where(a: Loot, out: Vec3): Vec3 {
    const { st, pose, sea } = this.room;
    if (a.by) {
      for (const p of st.players.values()) if (p.slot === a.by - 1) { this.stand(p, out); const yaw = p.yaw + this.heading(p); out.x += Math.sin(yaw) * 0.5; out.z += Math.cos(yaw) * 0.5; out.y += 1; return out; }
    }
    if (a.frame === FRAME.SHIP) return shipToWorld(pose, a.x, a.y + 0.4, a.z, out);
    const hers = onFoe(a.frame) ? this.room.foe(foeOf(a.frame))?.pose : undefined;
    if (hers) return shipToWorld(hers, a.x, a.y + 0.4, a.z, out);
    out.x = a.x; out.z = a.z; out.y = a.frame === FRAME.WATER ? sea.height(a.x, a.z) + 0.15 : a.y + 0.4;
    return out;
  }
  /** The way the deck under them points, or 0. */
  private heading(p: PlayerSchema): number { return p.frame === FRAME.SHIP ? this.room.pose.heading : onFoe(p.frame) ? this.room.foe(foeOf(p.frame))?.pose.heading ?? 0 : 0; }
  /** Someone's feet, in the world. */
  private stand(p: PlayerSchema, out: Vec3): Vec3 {
    const deck = p.frame === FRAME.SHIP ? this.room.pose : onFoe(p.frame) ? this.room.foe(foeOf(p.frame))?.pose : undefined;
    if (deck) return shipToWorld(deck, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER ? worldY(p.y, this.room.sea.height(p.x, p.z)) : p.y;
    return out;
  }

  sweep(from: Vec3, to: Vec3, radius: number): { id: number; along: number } | undefined {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, dd = dx * dx + dy * dy + dz * dz, loot = this.room.st.loot;
    let best = -1, near = 2;
    for (let i = 0; i < loot.length; i++) {
      const a = loot[i];
      if (a.kind !== LOOT.POWDER || a.deep) continue;
      const o = this.where(a, this.at), x = from.x - o.x, y = from.y - o.y, z = from.z - o.z, r = radius + (a.frame === FRAME.WATER && !a.by ? KEG.afloat : KEG.r);
      // Where the path first comes within reach of the middle.
      const c = x * x + y * y + z * z - r * r;
      let along = 0;
      if (c > 0) {
        const b = x * dx + y * dy + z * dz, root = b * b - dd * c;
        if (b >= 0 || root < 0) continue;
        along = (-b - Math.sqrt(root)) / dd;
        if (along > 1) continue;
      }
      if (along < near) { near = along; best = i; }
    }
    return best < 0 ? undefined : { id: best, along: near };
  }
  each(fn: (id: number, at: Vec3, radius: number) => void): void {
    this.room.st.loot.forEach((a, i) => { if (a.kind === LOOT.POWDER && !a.deep) fn(i, this.where(a, this.at), KEG.r); });
  }
  /** Fire is all that powder feels. */
  feel(id: number, verb: number): number { if (verb !== VERB.BURN) return 0; this.light(id, 0.3); return 1; }
  strike(id: number, damage: number, _pushX = 0, _pushZ = 0, _slot = -1, shot?: boolean): void { if (shot ?? damage >= KEG.tough) this.light(id, 0); }
  private light(id: number, seconds: number): void { const s = Math.max(1e-3, seconds); if (!this.fuse[id] || this.fuse[id] > s) this.fuse[id] = s; }
  /** A cannonball has come in here. */
  jolt(at: Vec3, reach: number): void {
    const loot = this.room.st.loot;
    for (let i = 0; i < loot.length; i++) if (loot[i].kind === LOOT.POWDER && !loot[i].deep && far(this.where(loot[i], this.at), at) < reach) this.light(i, 0);
  }

  /** Once a step, after everything has moved. */
  step(dt: number): void {
    const loot = this.room.st.loot;
    for (let i = 0; i < loot.length; i++) {
      const a = loot[i];
      if (a.kind !== LOOT.POWDER || a.deep) { this.fuse[i] = 0; continue; }
      if (!a.by && a.frame === FRAME.LAND) for (const f of FIRES) if (Math.hypot(a.x - f.x, a.z - f.z) < KEG.fire) this.light(i, KEG.fuse);
      if (!this.fuse[i]) continue;
      // Everyone can see it burning, even in someone's arms.
      a.work = Math.max(0.01, 1 - this.fuse[i] / KEG.fuse);
      if ((this.fuse[i] -= dt) > 0) continue;
      this.fuse[i] = 0;
      this.blow(a);
    }
  }

  private blow(a: Loot): void {
    const { st, def, pose, send } = this.room, at = { ...this.where(a, this.at) };
    if (a.by) for (const p of st.players.values()) if (p.slot === a.by - 1) p.load = 0;
    a.kind = LOOT.NONE; a.by = 0; a.work = 0;
    send('blast', { t: st.t, x: at.x, y: at.y, z: at.z });

    for (const p of st.players.values()) {
      const o = this.stand(p, this.w), dx = o.x - at.x, dz = o.z - at.z, d = Math.hypot(dx, o.y + 0.9 - at.y, dz);
      if (d > KEG.reach) continue;
      if (p.station === STATION.NONE) {
        // Thrown clear, but never faster than a run.
        const k = KEG.throw / Math.max(0.4, Math.hypot(dx, dz)), x = dx * k, z = dz * k, turn = this.heading(p), c = Math.cos(turn), s = Math.sin(turn);
        p.vx += c * x - s * z; p.vz += s * x + c * z; p.vy = 4; p.grounded = false;
      }
      this.room.hurt(p, Math.round(KEG.harm * (1 - 0.8 * d / KEG.reach)));
    }
    const l = this.l, beside = (d: ShipDef, q: Pose): boolean => {
      worldToShip(q, at.x, at.y, at.z, l);
      const z = Math.max(d.stern, Math.min(d.bow, l.z));
      return Math.hypot(Math.max(0, Math.abs(l.x) - hullHalfWidth(d, z)), l.z - z) < KEG.breach;
    };
    if (beside(def, pose)) { const { x, z } = l, side = x < 0 ? -1 : 1; for (let i = 0; i < KEG.holes; i++) this.room.holeOurs(side, z + (i - 1) * 1.3); }
    for (let i = 0; i < FOES; i++) { const foe = this.room.foe(i); if (foe && beside(foe.def, foe.pose)) this.room.holeFoe(i); }
    for (const t of this.room.targets) {
      if (t === this) continue;
      Object.assign(this.low, at); Object.assign(this.high, at); this.low.y -= 0.5; this.high.y += 0.5;
      // The nearest few, each once.
      for (let n = 0, last = -1; n < 4; n++) { const h = t.sweep(this.low, this.high, KEG.reach * 0.8); if (!h || h.id === last) break; last = h.id; t.strike(h.id, KEG.harm, 0, 0, -1, false); }
    }
    // One after another, not all in the same instant.
    for (let i = 0; i < st.loot.length; i++) if (st.loot[i].kind === LOOT.POWDER && !st.loot[i].deep && far(this.where(st.loot[i], this.at), at) < KEG.reach) this.light(i, 0.16 + (i % 3) * 0.09);
  }
}
const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
