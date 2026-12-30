import * as THREE from 'three';
import { ballAt, type Vec3 } from '@dreadmates/shared';
import { Gunner } from './gunner.ts';
import { SightMesh } from './scene/sight.ts';

/** Metres between the marks. Every other one is long and has its number. */
const EVERY = 25, FURTHEST = 150, NEAR = 10;

/**
 * Range marks for a cannon: where the ball will be 25, 50, 75 and so on metres out, on a thin line that ends where it meets the sea.
 * They tell what the gun does and nothing of what it would strike: how far off she is, and how far to lead her, the gunner judges.
 */
export class Sight extends Gunner {
  readonly view = new SightMesh();
  private shown = 0; private end = 0; private hit = 0;
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private b: Vec3 = { x: 0, y: 0, z: 0 };

  /** One of our balls has struck her: the dot shows it for a moment. */
  struck(): void { this.hit = 0.3; }
  get home(): boolean { return this.hit > 0; }

  /** Draw it. `on` is false for anyone not at a cannon. `ready` runs from 0 to 1 as the gun loads, and the marks come back with it. */
  draw(on: boolean, ready: number, camera: THREE.PerspectiveCamera, dt: number): void {
    this.hit -= dt;
    this.shown += ((on ? 0.4 + 0.6 * ready * ready : 0) - this.shown) * (1 - Math.exp(-dt * 14));
    // A wave that lifts across the path takes the end of the line with it, but not in one leap.
    this.end = this.shown < 0.02 ? this.range : this.end + (this.range - this.end) * (1 - Math.exp(-dt * 12));
    const { view, aim, end, shown, a, b } = this;
    if (shown < 0.02) { view.mesh.visible = false; return; }
    camera.updateMatrixWorld();
    view.start(camera);
    const flat = Math.hypot(aim.vx, aim.vz), last = Math.min(end, FURTHEST + EVERY / 2), n = 14;
    for (let i = 0; i < n && last > NEAR; i++) {
      const r = NEAR + ((last - NEAR) * i) / n, s = NEAR + ((last - NEAR) * (i + 1)) / n;
      view.path(ballAt(aim, r / flat, a), ballAt(aim, s / flat, b), shown * 0.5 * Math.min(1, i / 3), shown * 0.5 * Math.min(1, (i + 1) / 3));
    }
    for (let r = EVERY; r <= FURTHEST; r += EVERY) {
      // Each mark goes under gently as the end of the line comes up to it.
      const k = Math.min(1, (end - r) / 4);
      if (k > 0) view.mark(ballAt(aim, r / flat, a), r % (EVERY * 2) ? 0 : r, shown * k);
    }
    view.end();
  }
}
