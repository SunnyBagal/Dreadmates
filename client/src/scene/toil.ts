import * as THREE from 'three';
import { LOAD } from '@dreadmates/shared';
import { focus, seen, turned, type HandRig } from './hands.ts';

/**
 * Where each load is taken hold of: how far out, how high, and how far behind its middle, in the load's own space. By its iron handles,
 * or with both palms round it, `hug` being how far round toward us, in radians.
 */
const GRIPS: Record<number, { at: [number, number, number]; hug?: number }> = {
  [LOAD.CHEST]: { at: [0.578, 0.36, -0.12] }, [LOAD.COFFER]: { at: [0.393, 0.245, -0.08] }, [LOAD.HOARD]: { at: [0.758, 0.45, -0.16] },
  [LOAD.BARREL]: { at: [0.325, 0.46, 0], hug: 0.75 }, [LOAD.POWDER]: { at: [0.325, 0.46, 0], hug: 0.75 }, [LOAD.PLANKS]: { at: [0.645, 0.06, -0.12], hug: 0 },
  [LOAD.RUM]: { at: [0.243, 0.38, 0], hug: 0.55 }, [LOAD.SPICE]: { at: [0.262, 0.3, 0], hug: 0.45 }, [LOAD.SILVER]: { at: [0.24, 0.2, -0.02], hug: 0 },
  [LOAD.PEARLS]: { at: [0.31, 0.17, -0.02], hug: 0.15 }, [LOAD.RELIC]: { at: [0.17, 0.33, 0], hug: 0.3 }, [LOAD.OPAL]: { at: [0.235, 0.3, 0], hug: 0.45 },
};
/**
 * The wheel. Each hand is closed on the rim, `RIM` metres out, between two of its spokes, and likes to be `HOME` up from level. It goes
 * round with the wheel until it is `REACH` from there, then slides back along the rim for a new hold. Spun faster than `SPIN` radians a
 * second no hand could follow: the rim runs through both. So they are on it at every moment.
 */
const RIM = 0.446, SPOKES = 8, HOME = 0.66, REACH = 0.62, SPIN = 5;
const m = new THREE.Matrix4(), at = new THREE.Matrix4(), elbow = new THREE.Vector3(), low = new THREE.Vector3(), body = new THREE.Matrix4();

/** What our own two hands are about when they hold no weapon. Whoever knows says so each frame; `ArmsView` lays the hands on it. */
export class Toil {
  private kind: 'none' | 'bucket' | 'wheel' | 'load' | 'dig' | 'fruit' = 'none';
  private thing = new THREE.Matrix4(); private load = 0;
  /** For each hand: where on the rim it has hold, as the wheel has it; where round the hub that is, as the ship has it; where it slides from, and how far it has got. */
  private spot = [0, 0]; private round = [0, 0]; private from = [0, 0]; private slid = [1, 1]; private turn = 0; private turnWas = 0;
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
        if (hug === undefined) m.multiply(body.makeTranslation(s * x, y, z)).multiply(body.makeRotationX(1.25));
        else { const c = Math.cos(hug), n = Math.sin(hug); m.multiply(body.makeTranslation(s * x * c, y - 0.08, z - x * n)).multiply(body.makeRotationY(s * hug)); }
        low.set(s * 0.42, 0.6, -1.2).applyMatrix4(at); hand.to(hug === undefined ? 'wheel' : 'loot', m, low, dt, 0.18, 0);
      }
      return;
    }
    // The wheel.
    const roll = this.turn, by = fresh ? 0 : roll - this.turnWas, fast = dt > 0 && Math.abs(by) / dt > SPIN, { spot, round, from, slid } = this; this.turnWas = roll;
    for (const [hand, s, i] of [[right, -1, 0], [left, 1, 1]] as const) {
      const home = s > 0 ? HOME : Math.PI - HOME, step = Math.PI * 2 / SPOKES;
      const take = (near: number): void => { spot[i] = (Math.round((near - roll) / step - 0.5) + 0.5) * step; from[i] = round[i]; slid[i] = 0; };
      if (fresh) { take(home); slid[i] = 1; }
      else if (fast) { round[i] += (home + 0.13 * Math.sin(roll + i * 2) - round[i]) * (1 - Math.exp(-dt * 14)); slid[i] = -1; }
      // One hand at a time, unless it cannot wait; and it reaches toward where the rim is coming from.
      else if (slid[i] < 0) take(round[i]);
      else if (slid[i] === 1 && Math.abs(spot[i] + roll - home) > REACH && (slid[1 - i] === 1 || Math.abs(spot[i] + roll - home) > REACH * 1.5)) take(home - Math.sign(by) * 0.2);
      if (slid[i] >= 0) { slid[i] = Math.min(1, slid[i] + (fresh ? 1 : dt / 0.16)); const k = slid[i]; round[i] = from[i] + (spot[i] + roll - from[i]) * (fresh ? 1 : k * k * (3 - 2 * k)); }
      // Its thumb up along the rim, its palm to the outer edge.
      m.copy(at).multiply(body.makeRotationZ(round[i] - (s > 0 ? 0 : Math.PI))).multiply(body.makeTranslation(s * RIM, 0, 0));
      low.set(s * 0.42, -0.05, -1.05).applyMatrix4(at); hand.to('rim', m, low, dt, 0.18, 0);
    }
  }
}
