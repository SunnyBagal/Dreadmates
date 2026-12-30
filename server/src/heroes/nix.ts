import { FRAME, HERO, STREAM, ride, type Vec3 } from '@dreadmates/shared';
import { FlowSchema, type PlayerSchema } from '../schema.ts';
import type { HeroPart, Kit } from './kit.ts';

/** The water Nix leaves behind, and what it carries off. */
export class Nix implements HeroPart {
  private kit: Kit;
  /** Seconds each link of a current has left. */
  private life = new Float32Array(STREAM.links);
  private next = 0;
  private trail = new Map<number, Vec3>();
  constructor(kit: Kit) {
    this.kit = kit;
    for (let i = 0; i < STREAM.links; i++) { const f = new FlowSchema(); f.on = f.x = f.y = f.z = f.dx = f.dy = f.dz = 0; kit.st.flows.push(f); }
  }
  ult(_p: PlayerSchema): void {}

  step(dt: number): void {
    const { st } = this.kit, f = st.flows;
    let any = false;
    for (let i = 0; i < f.length; i++) if (f[i].on) { if ((this.life[i] -= dt) <= 0) f[i].on = 0; else any = true; }
    for (const p of st.players.values()) {
      if (p.hero !== HERO.NIX) continue;
      if (!(p.knack > 0) || p.frame !== FRAME.WATER) { this.trail.delete(p.slot); continue; }
      const last = this.trail.get(p.slot);
      if (!last) { this.trail.set(p.slot, { x: p.x, y: p.y, z: p.z }); continue; }
      const dx = p.x - last.x, dy = p.y - last.y, dz = p.z - last.z, far = Math.hypot(dx, dy, dz);
      if (far < STREAM.link) continue;
      const n = this.next++ % f.length, a = f[n];
      a.x = last.x; a.y = last.y; a.z = last.z; a.dx = dx / far; a.dy = dy / far; a.dz = dz / far; a.on = 1; this.life[n] = STREAM.lasts;
      last.x = p.x; last.y = p.y; last.z = p.z;
    }
    if (!any) return;
    for (const p of st.players.values()) ride(f, p, dt);
    for (const a of st.loot) {
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER) continue;
      for (let i = 0; i < f.length; i++) { const o = f[i]; if (o.on && o.y > -3.5 && (o.x - a.x) ** 2 + (o.z - a.z) ** 2 < STREAM.wide * STREAM.wide) { a.x += o.dx * STREAM.flow * 0.8 * dt; a.z += o.dz * STREAM.flow * 0.8 * dt; break; } }
    }
  }
}
