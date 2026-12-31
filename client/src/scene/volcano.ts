import * as THREE from 'three';
import { FIRE, MOUTH, groundHeight, rng, rockAt, type Island, type Thrown } from '@dreadmates/shared';
import type { Audio } from '../audio.ts';
import type { BattleFx } from './battle.ts';
import { Builder, type V } from './build.ts';
import type { Piece } from './kit.ts';

/** Where a mark is laid on the ground, and how high over it so that it is never lost in the slope. */
const MOST = 24, LIFT = 0.12;
/** The fire in the crater, in the world's own space: a crust of black plates with the glow between them. It is part of the island's own mesh. */
export function lava(isle: Island): Piece {
  const b = new Builder(), r = rng(77), x = isle.x + isle.fire!.x, z = isle.z + isle.fire!.z, y = groundHeight(x, z) + 0.12, R = FIRE.pool + 0.35, n = 18;
  // Fire below, whitest in the middle, and a crust of dark plates riding on it, so that what glows is the cracks between them.
  b.color(0xff3405, 1.5); b.disc([x, y, z], [0, 1, 0], 0, R, n); b.color(0xff7a14, 1.9); b.disc([x, y + 0.012, z], [0, 1, 0], 0, R * 0.52, n);
  const rings = [0.1, 0.36, 0.64, 0.98], turns = [0, 0.4, 0.15];
  for (let k = 0; k < 3; k++) {
    const many = [5, 9, 14][k], cuts = Array.from({ length: many }, (_, i) => turns[k] + (i + (r() - 0.5) * 0.5) / many * 6.283);
    for (let i = 0; i < many; i++) {
      // Here and there one has sunk, and the fire stands open.
      if ((i * 7 + k * 3) % 11 === 4) continue;
      const d0 = rings[k] * R, d1 = rings[k + 1] * R, g0 = cuts[i], g1 = i + 1 < many ? cuts[i + 1] : cuts[0] + 6.283, gap = 0.055 + r() * 0.05, tilt = (r() - 0.5) * 0.05;
      const at = (g: number, d: number, h: number): V => [x + Math.sin(g) * d, y + 0.05 + h, z + Math.cos(g) * d], mid = (g0 + g1) / 2, bend = (r() - 0.5) * 0.12;
      const a = at(g0 + gap / Math.max(d0, 0.3), d0 + gap, tilt), c = at(g1 - gap / Math.max(d0, 0.3), d0 + gap, -tilt), e = at(g1 - gap / d1, d1 - gap + bend, -tilt), f = at(g0 + gap / d1, d1 - gap - bend, tilt), top = at(mid, d1 - gap * 0.3, 0.02);
      b.color(0x1d1415, 0.8 + r() * 0.9); b.quad(a, c, e, f, [0, 1, 0]); b.quad(f, e, top, top, [0, 1, 0]);
    }
  }
  // The lip it has spat up round itself.
  for (let i = 0; i < n; i++) {
    const at = (j: number, d: number, h: number): V => { const q = j / n * 6.283; return [x + Math.sin(q) * d, y + h, z + Math.cos(q) * d]; }, h0 = 0.22 + ((i * 5) % 7) * 0.045, h1 = 0.22 + (((i + 1) % n * 5) % 7) * 0.045, q = (i + 0.5) / n * 6.283, out: V = [Math.sin(q), 0.7, Math.cos(q)];
    b.color(0x3a2b2b, 0.8 + r() * 0.4); b.quad(at(i, R + 0.3, h0), at(i + 1, R + 0.3, h1), at(i + 1, R + 0.95, -0.25), at(i, R + 0.95, -0.25), out);
    b.color(0x5e1508, 1.1); b.quad(at(i, R + 0.3, h0), at(i + 1, R + 0.3, h1), at(i + 1, R - 0.1, -0.05), at(i, R - 0.1, -0.05), [-out[0], 0.7, -out[2]]);
  }
  const g = b.build(), a = (k: string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
  return { pos: a('position'), nor: a('normal'), col: a('color') };
}

/**
 * What the fire island throws. The server says when and where to; the way there is worked out here from the same rule. Two draw calls while anything is in the air, none otherwise.
 */
export class VolcanoView {
  readonly group = new THREE.Group();
  private air: (Thrown & { launched?: boolean })[] = [];
  private rocks: THREE.InstancedMesh; private marks: THREE.InstancedMesh; private ages: THREE.InstancedBufferAttribute;
  private rumble = 0;
  private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private m = new THREE.Matrix4(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 0, 1); private n = new THREE.Vector3(); private e = new THREE.Euler();

  constructor() {
    const g = new THREE.IcosahedronGeometry(0.62, 1), pos = g.getAttribute('position'), col = new Float32Array(pos.count * 3), r = rng(8), seen = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(2)).join(), v = seen.get(k) ?? r(); seen.set(k, v);
      const w = 0.72 + v * 0.5; pos.setXYZ(i, pos.getX(i) * w, pos.getY(i) * w, pos.getZ(i) * w);
      const hot = v < 0.55 ? 1 : 0.08; col.set([2.6 * hot + 0.05, 0.62 * hot + 0.02, 0.09 * hot + 0.02], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.rocks = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }), MOST);
    const flat = new THREE.PlaneGeometry(2, 2, 1, 1);
    this.ages = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1); this.ages.setUsage(THREE.DynamicDrawUsage);
    flat.setAttribute('age', this.ages);
    // Its shadow, small and sharp as it comes down, inside a ring of ember light that closes on the spot. Plain by day and by night.
    this.marks = new THREE.InstancedMesh(flat, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: 'attribute float age; varying vec2 vP; varying float vK; void main() { vP = position.xy; vK = age; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vP; varying float vK;
        void main() {
          float r = length(vP); if (r > 1.0) discard;
          float edge = mix(1.0, 0.47, vK), ring = smoothstep(0.075, 0.0, abs(r - edge + 0.05)), rim = smoothstep(0.05, 0.0, abs(r - 0.95)) * 0.55;
          float shade = smoothstep(mix(0.75, 0.5, vK), 0.12, r) * (0.18 + vK * 0.5), warm = (1.0 - r) * vK * vK * 0.35;
          float on = smoothstep(0.0, 0.06, vK), glow = max(ring, rim);
          vec3 c = mix(vec3(0.02, 0.005, 0.0), vec3(1.0, 0.24, 0.03) * 1.5, clamp(glow + warm, 0.0, 1.0));
          gl_FragColor = vec4(c, clamp(shade + glow * (0.6 + 0.4 * vK) + warm, 0.0, 0.95) * on);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), MOST);
    this.marks.renderOrder = 2;
    for (const o of [this.rocks, this.marks]) { o.frustumCulled = false; o.visible = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(o); }
  }
  receive(type: string, m: { t: number; x: number; z: number; id?: string }): void {
    if (type === 'rock') { if (this.air.length < MOST) this.air.push({ t: m.t, x: m.x, z: m.z }); }
    else if (m.id === 'fire-rumbles' || m.id === 'fire-wakes') this.rumble = m.id === 'fire-wakes' ? 6 : 4.2;
  }
  /** Gives how hard the ground shakes under you, 0 to 1. */
  update(t: number, eye: THREE.Vector3, fx: BattleFx, audio: Audio, dt: number): number {
    const { air, p, q, m, s } = this, R = Math.random;
    let shake = 0, n = 0;
    const far = eye.distanceTo(p.set(MOUTH.x, MOUTH.y, MOUTH.z));
    if (this.rumble > 0) {
      const was = this.rumble; this.rumble -= dt;
      if (Math.floor(was / 0.7) !== Math.floor(this.rumble / 0.7)) audio.play(far, 110, (v, a) => { a.tone(0.55 * v, 46 + R() * 10, 30, 1.1, 0, 'triangle'); a.hiss(0.4 * v, 190, 60, 1.3); });
      shake = 0.32 * Math.max(0, 1 - far / 90);
      if (far < 500 && R() < dt * 16) fx.puffAt(MOUTH.x + (R() - 0.5) * 3, MOUTH.y + 0.5, MOUTH.z + (R() - 0.5) * 3, (R() - 0.5) * 3, 6 + R() * 7, (R() - 0.5) * 3, 1.1, 1.6 + R(), R() < 0.4 ? 0.9 : -0.6, 0.6);
    }
    for (let i = air.length - 1; i >= 0; i--) {
      const r = air[i], age = t - r.t;
      if (age < 0) continue;
      if (!r.launched) {
        r.launched = true;
        if (far < 600) for (let k = 0; k < 7; k++) fx.puffAt(MOUTH.x, MOUTH.y + 0.6, MOUTH.z, (r.x - MOUTH.x) * 0.25 + (R() - 0.5) * 4, 8 + R() * 12, (r.z - MOUTH.z) * 0.25 + (R() - 0.5) * 4, 0.7, 0.5 + R() * 0.7, R() < 0.6 ? 1 : 0.4, 0.9);
        audio.boom(far * 0.9);
      }
      if (age >= FIRE.flight) {
        air.splice(i, 1);
        const y = groundHeight(r.x, r.z), near = Math.hypot(eye.x - r.x, eye.y - y, eye.z - r.z);
        if (age > FIRE.flight + 1) continue;
        for (let k = 0; k < 14; k++) { const g = k * 2.4, out = 2.5 + R() * 5; fx.puffAt(r.x, y + 0.3, r.z, Math.sin(g) * out, 1.5 + R() * 6, Math.cos(g) * out, 0.5 + R() * 0.4, 0.35 + R() * 0.6, k < 7 ? 1 : -0.4, 0.85); }
        for (let k = 0; k < 8; k++) { const g = R() * 6.28; fx.sparkAt(r.x, y + 0.3, r.z, Math.sin(g) * 5, 3 + R() * 6, Math.cos(g) * 5, 0.09, 0.9); }
        audio.crash(near); audio.boom(near * 1.6);
        shake = Math.max(shake, Math.min(1.1, 1.5 - near / 13));
        continue;
      }
      rockAt(r, age, p);
      s.setScalar(1); q.setFromEuler(this.e.set(age * 3.1 + i, age * 2.3, 0));
      this.rocks.setMatrixAt(n, m.compose(p, q, s));
      // A tail of fire and smoke behind it.
      if (R() < dt * 26) fx.puffAt(p.x, p.y, p.z, (R() - 0.5), 0.5, (R() - 0.5), 0.5, 0.55, R() < 0.55 ? 0.9 : -0.3, 0.6);
      const e = 0.8, y = groundHeight(r.x, r.z);
      this.n.set(groundHeight(r.x - e, r.z) - groundHeight(r.x + e, r.z), 2 * e, groundHeight(r.x, r.z - e) - groundHeight(r.x, r.z + e)).normalize();
      this.marks.setMatrixAt(n, m.compose(p.set(r.x, y, r.z).addScaledVector(this.n, LIFT), q.setFromUnitVectors(this.up, this.n), s.setScalar(FIRE.reach)));
      this.ages.setX(n, age / FIRE.flight);
      n++;
    }
    const seen = n > 0 && far < 700;
    this.rocks.visible = seen; this.marks.visible = seen && far < 160;
    if (seen) { this.rocks.count = this.marks.count = n; this.rocks.instanceMatrix.needsUpdate = this.marks.instanceMatrix.needsUpdate = this.ages.needsUpdate = true; }
    return shake;
  }
}
