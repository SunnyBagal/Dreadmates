import * as THREE from 'three';
import { ACT, SWEEP, blowOf, carried, clamp, groundHeight, ringAt, rng, smoothstep } from '@dreadmates/shared';
import { Builder } from './build.ts';
import type { Env } from './env.ts';
import type { GuardView } from './guards.ts';
import { surface } from './water.ts';

/** Corners round the ring and the mark, and loose timbers in the whirl. */
const ROUND = 72, LOOSE = 22;

/**
 * What the Bellwarden does to the ground and the air: the ring of fire that runs out, the scorched mark where he is
 * about to come down, and the wreckage that flies round with the whirl. Made once, moved in place, out of sight otherwise.
 */
export class Havoc {
  readonly group = new THREE.Group();
  private fire: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private mark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private loose: THREE.InstancedMesh;
  private bits: { out: number; at: number; up: number; pace: number; spin: number; size: number }[] = [];
  private o = new THREE.Object3D();
  private stir = 0; private turned = 0;

  constructor(env: Env) {
    // Bottom, middle and top of the flames; and for the mark its inside, its rim and just past the rim.
    this.fire = this.band([[1, 0.1, 0.005, 1], [1, 0.27, 0.02, 0.9], [1, 0.14, 0.01, 0]]);
    this.mark = this.band([[0.9, 0.05, 0.005, 0.12], [1, 0.09, 0.005, 1], [1, 0.12, 0.01, 0]]);
    const b = new Builder(), r = rng(77);
    b.color(0x5e4632); b.boxAt(0.16, 0.07, 1.1, 0, 0, 0, 0, 0); b.color(0x3f2d24); b.boxAt(0.1, 0.06, 0.5, 0.12, 0.04, 0.3, 0, 0.3);
    this.loose = new THREE.InstancedMesh(b.build(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), env), LOOSE);
    this.loose.frustumCulled = false; this.loose.visible = false; this.group.add(this.loose);
    for (let i = 0; i < LOOSE; i++) this.bits.push({ out: 2.6 + r() * 6.5, at: r() * 6.283, up: 0.4 + r() * 2.9, pace: 0.75 + r() * 0.5, spin: 2 + r() * 6, size: 0.45 + r() * 0.75 });
  }
  /** A band of three rows of corners all the way round. */
  private band(rows: number[][]): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
    const g = new THREE.BufferGeometry(), n = (ROUND + 1) * 3, shade = new Float32Array(n * 4), index: number[] = [];
    for (let i = 0; i <= ROUND; i++) for (let k = 0; k < 3; k++) { const at = i * 3 + k; shade.set(rows[k], at * 4); if (i < ROUND && k < 2) index.push(at, at + 1, at + 3, at + 3, at + 1, at + 4); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(shade, 4)); g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 6; this.group.add(m);
    return m;
  }

  /** `x`, `z` are his feet and `yaw` the way he faces. */
  draw(v: GuardView, x: number, z: number, yaw: number, dt: number): void {
    const b = blowOf(v.act, v.part ?? 0), t = b ? v.age - (v.hold ?? 0) - b.wind : -1;
    const ring = v.act === ACT.RING && t >= 0 && t < b!.strike + 0.15;
    this.fire.visible = ring;
    if (ring) {
      const r = ringAt(t), p = this.fire.geometry.getAttribute('position') as THREE.BufferAttribute, gone = 1 - smoothstep(b!.strike - 0.1, b!.strike + 0.15, t);
      this.fire.material.opacity = gone;
      for (let i = 0; i <= ROUND; i++) {
        // As high as must be jumped, licking higher here and there.
        const a = i % ROUND / ROUND * 6.283, sin = Math.sin(a), cos = Math.cos(a), px = x + sin * r, pz = z + cos * r, y = groundHeight(px, pz), lick = 0.5 + 0.17 * Math.sin(i * 2.4 + v.time * 21) + 0.12 * Math.sin(i * 5.1 - v.time * 33);
        p.setXYZ(i * 3, px + sin * 0.25, y - 0.05, pz + cos * 0.25); p.setXYZ(i * 3 + 1, px, y + lick * 0.45, pz); p.setXYZ(i * 3 + 2, px - sin * 0.35, y + lick * 1.35, pz - cos * 0.35);
      }
      p.needsUpdate = true;
    }

    const up = v.act === ACT.LEAP && t >= 0 && t < b!.strike + 0.12;
    this.mark.visible = up;
    if (up) {
      const left = (v.out ?? 0) - carried(ACT.LEAP, t, b!.strike, v.out ?? 0), cx = x + Math.sin(yaw) * left, cz = z + Math.cos(yaw) * left, k = clamp(t / b!.strike, 0, 1), p = this.mark.geometry.getAttribute('position') as THREE.BufferAttribute;
      this.mark.material.opacity = 0.45 + 0.55 * k;
      // The rim is just as wide as what it does. The inside closes on it as he comes down.
      for (let i = 0; i <= ROUND; i++) { const a = i % ROUND / ROUND * 6.283, sin = Math.sin(a), cos = Math.cos(a); for (let j = 0; j < 3; j++) { const r = j === 0 ? SWEEP.land * (0.78 - 0.78 * k) : j === 1 ? SWEEP.land - 0.1 : SWEEP.land + 0.25, px = cx + sin * r, pz = cz + cos * r; p.setXYZ(i * 3 + j, px, groundHeight(px, pz) + 0.09, pz); } }
      p.needsUpdate = true;
    }

    // The whirl picks up whatever lies about, and its last blow lets go of it.
    const whirl = v.act === ACT.WHIRL, thrown = v.act === ACT.FLING && t > 0 ? t : 0;
    this.stir += ((whirl ? smoothstep(-0.9, 0.4, t) : v.act === ACT.FLING && t < 1.1 ? 1 : 0) - this.stir) * (1 - Math.exp(-dt * 7));
    this.loose.visible = this.stir > 0.02;
    if (!this.loose.visible) return;
    this.turned += dt * 3.4 * this.stir;
    for (let i = 0; i < LOOSE; i++) {
      const q = this.bits[i], a = q.at - this.turned * q.pace, out = q.out + 0.5 * Math.sin(v.time * 2 + i) + thrown * 15, px = x + Math.sin(a) * out, pz = z + Math.cos(a) * out;
      this.o.position.set(px, Math.max(-0.4, groundHeight(px, pz)) + 0.1 + q.up * this.stir * (1 + 0.15 * Math.sin(v.time * 3 + i * 2)) + thrown * 3 - thrown * thrown * 7, pz);
      this.o.rotation.set(v.time * q.spin, a, v.time * q.spin * 0.6); this.o.scale.setScalar(q.size * Math.min(1, this.stir * 2));
      this.o.updateMatrix(); this.loose.setMatrixAt(i, this.o.matrix);
    }
    this.loose.instanceMatrix.needsUpdate = true;
  }
  /** Everything, so that it is all drawn once before play. */
  all(): void { this.fire.visible = this.mark.visible = this.loose.visible = true; }
}
