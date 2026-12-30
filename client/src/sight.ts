import * as THREE from 'three';
import { GUN, ballAt, clamp, wrapAngle, type Vec3 } from '@dreadmates/shared';
import { Gunner } from './gunner.ts';
import { SightMesh } from './scene/sight.ts';

/** The gunner's sums, and the drawing of them on the world. */
export class Sight extends Gunner {
  readonly view = new SightMesh();
  private shown = 0; private warm = 0; private foeShown = 0; private hit = 0; private struckAt = 0;
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private b: Vec3 = { x: 0, y: 0, z: 0 };

  /** One of our balls has struck her. */
  struck(): void { this.hit = 1; }

  /** Draw it. `on` is false for anyone not at a cannon. `ready` runs from 0 to 1 as the gun loads. */
  draw(on: boolean, ready: number, camera: THREE.PerspectiveCamera, dt: number): void {
    const ease = (v: number, to: number, k: number) => v + (to - v) * (1 - Math.exp(-dt * k));
    this.shown = ease(this.shown, on ? 1 : 0, 12); this.warm = ease(this.warm, this.strikes ? 1 : 0, this.strikes ? 18 : 8); this.hit = Math.max(0, this.hit - dt * 2.2);
    // While the glow fades the number stays with it.
    if (this.strikes || this.warm < 0.4) this.struckAt = this.range;
    const { view, aim, from, at, leadAt } = this;
    // Only when she is somewhere near where we point, and near enough to be worth a shot.
    const off = Math.abs(wrapAngle(Math.atan2(leadAt.x - from.x, leadAt.z - from.z) - Math.atan2(aim.vx, aim.vz)));
    this.foeShown = ease(this.foeShown, on && this.leads && off < 0.55 && this.leadRange < GUN.far + 30 ? 1 : 0, 10);
    if (this.shown < 0.02) { view.mesh.visible = false; return; }
    camera.updateMatrixWorld();
    view.start(camera);
    // The first stretch of the path, fading away long before the mark.
    const flat = Math.hypot(aim.vx, aim.vz), far = Math.min(this.range * 0.55, 42) / flat, n = 9;
    for (let i = 0; i < n; i++) view.path(ballAt(aim, 0.02 + (far * i) / n, this.a), ballAt(aim, 0.02 + (far * (i + 1)) / n, this.b), this.shown * 0.5 * (1 - i / n), this.shown * 0.5 * (1 - (i + 1) / n));
    if (this.foeShown > 0.02) view.lead(leadAt, this.leadRange, this.warm, this.shown * this.foeShown);
    view.ring(at, this.struckAt, this.warm, clamp(ready, 0, 1), this.hit, this.shown);
    view.end();
  }
}
