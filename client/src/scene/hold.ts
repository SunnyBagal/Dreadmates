import * as THREE from 'three';
import { HOLES, clamp, holdHalfWidth, type ShipDef } from '@dreadmates/shared';
import type { Hole } from '../net.ts';
import { Builder } from './build.ts';
import type { Env } from './env.ts';

const ROWS = 16;
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3();

/** What battle does below deck: holes with the sea pouring in, the planks nailed over them, and the water rising. */
export class HoldDamage {
  readonly group = new THREE.Group();
  private def: ShipDef;
  private water: THREE.Mesh;
  private ripple: THREE.Texture;
  private breaches: THREE.InstancedMesh;
  private patches: THREE.InstancedMesh;
  private jets: THREE.InstancedMesh;
  private glows: THREE.InstancedMesh;
  private state = new Int8Array(HOLES).fill(-1);
  private level = 0;

  constructor(env: Env, def: ShipDef, /** Nothing but the water: nobody mends a raider from inside. */ bare = false) {
    this.def = def;
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const many = (b: Builder | THREE.BufferGeometry, mat: THREE.Material) => {
      const o = new THREE.InstancedMesh(b instanceof Builder ? b.build() : b, mat, HOLES);
      for (let i = 0; i < HOLES; i++) o.setMatrixAt(i, NOWHERE);
      o.frustumCulled = false;
      this.group.add(o);
      return o;
    };
    // All three are built facing -x, into the hold from the port side.
    const hole = new Builder();
    hole.color(0x041318); hole.disc([-0.03, 0, 0], [-1, 0, 0], 0, 0.27, 11);
    for (let i = 0; i < 13; i++) {
      const a = i * 0.483 + (i % 3) * 0.12, r = 0.12 + (i * 7 % 5) * 0.025, c = Math.cos(a), s = Math.sin(a);
      hole.color(i % 2 ? 0xb98350 : 0x7d4f2c); hole.bar([-0.02, c * 0.36, s * 0.36], [-0.07 - (i % 4) * 0.05, c * r, s * r], 0.06, 0.008, 4);
    }
    const patch = new Builder();
    [0.19, 0, -0.19].forEach((y, i) => { patch.color([0xe0b272, 0xc9965a, 0xd6a566][i]); patch.boxAt(0.05, 0.17, 0.82 + i * 0.07, -0.06, y, i * 0.03 - 0.03); });
    patch.color(0xa87440); for (const z of [0.24, -0.26]) patch.boxAt(0.05, 0.6, 0.11, -0.11, 0, z);
    patch.color(0x2e3238); for (const z of [0.24, -0.26]) for (const y of [0.19, 0, -0.19]) patch.ball([-0.14, y, z], 0.02, 0.02, 0.02, 6, 3);
    // A falling stream that spreads and thins to nothing at its foot.
    const jet = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.02, 0, 0), new THREE.Vector3(-0.72, 0.06, 0), new THREE.Vector3(-0.9, -0.95, 0)), 18, 0.085, 9);
    const jp = jet.attributes.position, tint = new Float32Array(jp.count * 4), way = new THREE.Vector3(), p0 = new THREE.Vector3();
    for (let i = 0; i < jp.count; i++) {
      const u = Math.floor(i / 10) / 18, k = 1 + u * 1.3 + Math.sin(i % 10 * 2.1 + u * 5) * 0.16;
      (jet.parameters.path as THREE.QuadraticBezierCurve3).getPointAt(u, p0);
      way.fromBufferAttribute(jp, i).sub(p0).multiplyScalar(k).add(p0);
      jp.setXYZ(i, way.x, way.y, way.z);
      const streak = 0.72 + 0.28 * Math.sin(i % 10 * 2.6);
      tint.set([streak, streak, streak, (1 - u * u * 0.95) * (0.5 + 0.4 * streak)], i * 4);
    }
    jet.setAttribute('color', new THREE.BufferAttribute(tint, 4));
    jet.computeVertexNormals();
    this.breaches = many(hole, wood);
    this.patches = many(patch, wood);
    this.jets = many(jet, new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xbfe9ea, roughness: 0.2, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, emissive: 0x3f7f82, emissiveIntensity: 0.4 }));
    // Warm light round the broken edge, brightest at the rim and soon gone. It stands clear of the curving planks. Drawn after the water, so a flooded hole still shows.
    const halo = new THREE.BufferGeometry(), hp: number[] = [], hc: number[] = [], hi: number[] = [], RIM: [number, number][] = [[0.2, 0], [0.32, 0.62], [0.42, 0.24], [0.62, 0]];
    for (let i = 0; i <= 20; i++) for (const [r, v] of RIM) { const g = (i / 20) * Math.PI * 2; hp.push(-0.24, Math.cos(g) * r, Math.sin(g) * r); hc.push(v, v, v); }
    for (let i = 0; i < 20; i++) for (let k = 0; k < 3; k++) { const o = i * 4 + k; hi.push(o, o + 4, o + 1, o + 1, o + 4, o + 5); }
    halo.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); halo.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); halo.setIndex(hi);
    this.glows = many(halo, new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xff9a3c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    this.glows.renderOrder = 4;

    const g = new THREE.BufferGeometry(), idx: number[] = [], nor: number[] = [];
    for (let i = 0; i <= ROWS; i++) { nor.push(0, 1, 0, 0, 1, 0); if (i < ROWS) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 4), 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    this.ripple = (env.u.uRipple.value as THREE.Texture).clone();
    this.ripple.wrapS = this.ripple.wrapT = THREE.RepeatWrapping;
    this.water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1b6f78, emissive: 0x0d4a52, emissiveIntensity: 0.5, roughness: 0.12, transparent: true, opacity: 0.84, side: THREE.DoubleSide, normalMap: this.ripple, normalScale: new THREE.Vector2(0.5, 0.5), depthWrite: false }));
    this.water.frustumCulled = false;
    this.water.renderOrder = 3;
    this.group.add(this.water);
    if (bare) this.group.remove(this.breaches, this.patches, this.jets, this.glows);
  }

  /** `ship` is her tilt. The water in her stays level with the world, so it runs to the low side. */
  update(holes: ArrayLike<Hole>, flood: number, ship: THREE.Quaternion, t: number, dt: number): void {
    const d = this.def, h = d.hold, full = Math.min(1, flood);
    let lit = false;
    this.level += (full - this.level) * (1 - Math.exp(-dt * 4));
    const y0 = h.floor - 0.04, top = d.deck - 0.16, y = y0 + this.level * (top - y0);
    this.water.visible = this.level > 0.004;
    if (this.water.visible) {
      up.set(0, 1, 0).applyQuaternion(q.copy(ship).invert());
      const p = this.water.geometry.attributes.position as THREE.BufferAttribute, uv = this.water.geometry.attributes.uv as THREE.BufferAttribute, mid = (h.z0 + h.z1) / 2;
      for (let i = 0; i <= ROWS; i++) for (const s of [0, 1]) {
        const z = h.z0 + ((h.z1 - h.z0) * i) / ROWS, w = holdHalfWidth(d, z, y) * (s ? 1 : -1), k = i * 2 + s;
        p.setXYZ(k, w, clamp(y - (up.x * w + up.z * (z - mid)) * 0.7 / up.y, y0 - 0.2, top), z);
        uv.setXY(k, w * 0.35, z * 0.35);
      }
      p.needsUpdate = uv.needsUpdate = true;
      this.ripple.offset.set(Math.sin(t * 0.31) * 0.12, t * 0.05);
    }
    for (let i = 0; i < HOLES; i++) {
      const a = holes[i];
      if (a?.open) lit = true;
      if (!a) continue;
      const now = a.open ? 1 : a.x !== 0 ? 2 : 0;
      if (now !== this.state[i]) {
        this.state[i] = now;
        this.place(a, 1, 1);
        this.breaches.setMatrixAt(i, now === 1 ? m : NOWHERE);
        this.patches.setMatrixAt(i, now === 2 ? m : NOWHERE);
        this.glows.setMatrixAt(i, now === 1 ? m : NOWHERE);
        this.glows.instanceMatrix.needsUpdate = true;
        this.jets.setMatrixAt(i, NOWHERE);
        this.breaches.instanceMatrix.needsUpdate = this.patches.instanceMatrix.needsUpdate = this.jets.instanceMatrix.needsUpdate = true;
      }
      if (now !== 1) continue;
      // The jet flutters, thins as the hole is closed, and is lost once the water is over it.
      const k = y > a.y ? 0 : (1 - a.mend * 0.8) * (0.85 + Math.sin(t * 31 + i * 2) * 0.08 + Math.sin(t * 47 + i) * 0.07);
      this.place(a, k, 0.92 + Math.sin(t * 9 + i) * 0.08);
      this.jets.setMatrixAt(i, k ? m : NOWHERE);
      this.jets.instanceMatrix.needsUpdate = true;
    }
    this.breathe(lit, t);
  }
  /** A slow breath of light, a little stronger when the hole is under water. */
  private breathe(lit: boolean, t: number): void {
    this.glows.visible = lit;
    (this.glows.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(t * 3.2) * 0.14 + Math.min(0.2, this.level * 0.5);
  }
  private place(a: Hole, thick: number, reach: number): void {
    const s = a.x < 0 ? -1 : 1, slope = (holdHalfWidth(this.def, a.z, a.y + 0.2) - holdHalfWidth(this.def, a.z, a.y - 0.2)) / 0.4;
    m.compose(at.set(a.x, a.y, a.z), q.setFromEuler(e.set(0, s < 0 ? Math.PI : 0, -Math.atan(slope))), size.set(reach, 0.7 + thick * 0.3, thick));
  }
}
