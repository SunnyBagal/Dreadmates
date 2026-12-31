import * as THREE from 'three';
import { LOAD } from '@dreadmates/shared';
import { focus, seen, turned, type HandRig } from './hands.ts';

/**
 * Where each load is taken hold of: how far out, how high, and how far behind its middle, in the load's own space. By its iron handles,
 * or with both palms round it, `hug` being how far round toward us, in radians.
 */
const GRIPS: Record<number, { at: [number, number, number]; hug?: number }> = {
  [LOAD.CHEST]: { at: [0.53, 0.2, 0] }, [LOAD.COFFER]: { at: [0.345, 0.13, 0] }, [LOAD.HOARD]: { at: [0.71, 0.3, 0] },
  [LOAD.BARREL]: { at: [0.325, 0.46, 0], hug: 0.75 }, [LOAD.POWDER]: { at: [0.325, 0.46, 0], hug: 0.75 }, [LOAD.PLANKS]: { at: [0.645, 0.06, -0.12], hug: 0 },
};
/** The wheel's grips: how far out along a spoke, how many spokes, and where each hand likes to be, up from level. */
const SPOKE = 0.545, SPOKES = 8, HOME = 0.62;
const m = new THREE.Matrix4(), at = new THREE.Matrix4(), elbow = new THREE.Vector3(), low = new THREE.Vector3(), body = new THREE.Matrix4();

/** What our own two hands are about when they hold no weapon. Whoever knows says so each frame; `ArmsView` lays the hands on it. */
export class Toil {
  private kind: 'none' | 'bucket' | 'wheel' | 'load' | 'dig' | 'fruit' = 'none';
  private thing = new THREE.Matrix4(); private load = 0;
  /** The spoke each hand has hold of. */
  private spoke = [0, 0]; private turn = 0;
  get on(): boolean { return this.kind !== 'none'; }
  /** True while hands are still on their way down from the last job. */
  was = false;

  rest(): void { this.kind = 'none'; }
  /** The pail's place before the eyes, as the camera has it. */
  bucket(p: THREE.Vector3, r: THREE.Euler): void { this.kind = 'bucket'; turned(p.x, p.y, p.z, r.x, r.y, r.z, this.thing); }
  /** `hub` is the middle of the wheel in the world, facing ahead, and `turn` how far it is turned. */
  wheel(hub: THREE.Matrix4, turn: number): void { this.kind = 'wheel'; this.thing.copy(hub); this.turn = turn; }
  /** A shovel before the eyes, blade down, and a fruit on its way to the mouth. */
  dig(o: THREE.Object3D): void { this.kind = 'dig'; this.before(o); }
  eat(o: THREE.Object3D): void { this.kind = 'fruit'; this.before(o); }
  private before(o: THREE.Object3D): void { const { position: p, rotation: r } = o; turned(p.x, p.y, p.z, r.x, r.y, r.z, this.thing); }
  /** `where` is the load in the world, and we stand behind it, facing it. */
  carry(load: number, where: THREE.Matrix4): void { this.kind = GRIPS[load] ? 'load' : 'none'; this.load = load; this.thing.copy(where); }

  pose(right: HandRig, left: HandRig, camera: THREE.PerspectiveCamera, dt: number): void {
    const fresh = !this.was; this.was = true;
    if (this.kind === 'none') { right.drop(dt); left.drop(dt); this.was = right.mesh.visible || left.mesh.visible; return; }
    if (this.kind === 'bucket') { focus(camera, 1); right.to('bucket', this.thing, elbow.set(-0.42, -0.75, 0.3), dt); left.drop(dt); return; }
    focus(camera, 0);
    if (this.kind === 'fruit') { right.to('fruit', this.thing, elbow.set(-0.42, -0.72, 0.24), dt); left.drop(dt); return; }
    if (this.kind === 'dig') {
      // One hand near the end of the shaft and the other halfway down, both with the thumb toward the blade.
      right.to('wheel', m.copy(this.thing).multiply(body.makeTranslation(0, 1.2, 0)), elbow.set(-0.5, -0.5, 0.1), dt, 0.14, 0);
      left.to('wheel', m.copy(this.thing).multiply(body.makeTranslation(0, 0.78, 0)), elbow.set(0.3, -0.75, 0.2), dt, 0.14, 0); return;
    }
    seen(camera, this.thing, at);
    if (this.kind === 'load') {
      const { at: [x, y, z], hug } = GRIPS[this.load];
      for (const [hand, s] of [[right, -1], [left, 1]] as const) {
        m.copy(at);
        if (hug === undefined) m.multiply(body.makeTranslation(s * x, y, z)).multiply(body.makeRotationX(1.0));
        else { const c = Math.cos(hug), n = Math.sin(hug); m.multiply(body.makeTranslation(s * x * c, y - 0.08, z - x * n)).multiply(body.makeRotationY(s * hug)); }
        low.set(s * 0.42, 0.6, -1.2).applyMatrix4(at); hand.to(hug === undefined ? 'wheel' : 'loot', m, low, dt, 0.18, 0);
      }
      return;
    }
    // The wheel. Hands go round with it, and each lets go for the next spoke when its own has gone too far.
    const roll = this.turn;
    for (const [hand, s, i] of [[right, -1, 0], [left, 1, 1]] as const) {
      const home = s > 0 ? HOME : Math.PI - HOME, step = Math.PI * 2 / SPOKES, best = Math.round((home - roll) / step);
      if (fresh || Math.abs(this.spoke[i] * step + roll - home) > step * 0.8) this.spoke[i] = best;
      const g = this.spoke[i] * step;
      m.copy(at).multiply(body.makeRotationZ(roll + g - Math.PI / 2)).multiply(body.makeTranslation(0, SPOKE, 0));
      low.set(s * 0.36, 0.05, -1.15).applyMatrix4(at); hand.to('wheel', m, low, dt, fresh ? 0.2 : 0.13, 0, this.spoke[i]);
    }
  }
}
