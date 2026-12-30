import { BODIES, FRAME, HERO, isUnder, worldY } from '@dreadmates/shared';
import type { HeroView, View } from './part.ts';

/** The water Nix sets running, and Nix in it. */
export class NixView implements HeroView {
  private held = false;

  /** Racing water where Nix has been: streaks of foam on top, streaming bubbles below. */
  draw({ net, sea, camera, wake, spray, depths, crew, audio, dt }: View): void {
    const diving = net.self.hero === HERO.NIX && (net.self.knack ?? 0) > 0;
    if (diving && !this.held) audio.surge();
    this.held = diving;
    const f = net.voyage.flows;
    for (let i = 0; i < f.length; i++) {
      const o = f[i];
      if (!o.on || Math.abs(o.x - camera.position.x) > 70 || Math.abs(o.z - camera.position.z) > 70) continue;
      const r = Math.random;
      if (o.y > -2.6 && r() < dt * 9) {
        const s = (r() - 0.5) * 2.6;
        wake.puck(o.x - o.dz * s, o.z + o.dx * s, o.dx * 5, o.dz * 5, 0.35 + r() * 0.3, 0.75, 0.9);
      }
      if (camera.position.y < 0.5 && r() < dt * 16) depths.bubble(o.x + (r() - 0.5) * 2 + o.dx * r(), worldY(o.y, sea.height(o.x, o.z)) + 0.4 + r() * 1.4, o.z + (r() - 0.5) * 2 + o.dz * r(), 0.02 + r() * 0.05);
    }
    // And the spray off whoever is making it.
    for (let i = 0; i < BODIES; i++) {
      const p = i === net.slot ? net.self : net.mateAt(i);
      if (!p || p.hero !== HERO.NIX || !(p.knack! > 0) || p.frame !== FRAME.WATER) continue;
      const at = crew[i].group.position;
      if (!isUnder(p)) { wake.puck(at.x, at.z, p.vx * 0.2, p.vz * 0.2, 0.8, 0.9, 1.1); for (let n = 0; n < 2; n++) spray.drop(at.x, at.y + 1.3, at.z, (Math.random() - 0.5) * 3 - p.vx * 0.2, 2 + Math.random() * 2, (Math.random() - 0.5) * 3 - p.vz * 0.2, 0.5); }
      else for (let n = 0; n < 2; n++) depths.bubble(at.x + (Math.random() - 0.5) * 0.6, at.y + Math.random() * 1.4, at.z + (Math.random() - 0.5) * 0.6, 0.02 + Math.random() * 0.06);
    }
  }
}
