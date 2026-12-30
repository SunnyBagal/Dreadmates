import * as THREE from 'three';
import type { Env } from './env.ts';
import { submerge } from './water.ts';

type V = [number, number, number];
/** What a shark is doing with its body this moment. */
export interface SharkPose { /** Metres a second. */ speed: number; /** How hard it is turning, and to which side. */ bend: number; /** 0 shut, 1 wide open. */ jaw: number; /** Belly up. */ roll: number }

const BACK = 0x46606e, FLANK = 0x6d8792, BELLY = 0xe6e4d8, MAW = 0x5a1420, TOOTH = 0xfff6e2;

/** A shark 4.4 m long, nose along +z. Its body, jaws and tail are moved in the vertex shader, so each one costs a single draw. */
export class SharkMesh {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private u = { uSwim: { value: 0 }, uBend: { value: 0 }, uJaw: { value: 0 }, uBeat: { value: 0.2 } };
  private static shape: THREE.BufferGeometry | undefined;

  constructor(env: Env) {
    const m = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), env, {
      key: 'shark', color: '{ float a = texture2D(uNoise, vHide.zy * vec2(0.22, 0.5)).g, b = texture2D(uNoise, vHide.zy * 0.9).b; diffuseColor.rgb *= 0.74 + a * 0.3 + b * 0.22; }', head: 'varying vec3 vHide;',
    }), base = m.onBeforeCompile;
    m.onBeforeCompile = (s, renderer) => {
      base.call(m, s, renderer);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float jaw; varying vec3 vHide; uniform float uSwim, uBend, uJaw, uBeat;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vHide = position;
          // The lower jaw drops from its hinge, and the snout lifts a little to clear it.
          { float g = -uJaw * (jaw > 0.5 ? 0.62 : jaw < -0.5 ? -0.16 : 0.0), c = cos(g), n = sin(g); vec2 h = transformed.yz - vec2(-0.12, 1.12); if (jaw != 0.0) transformed.yz = vec2(-0.12, 1.12) + vec2(c * h.x + n * h.y, c * h.y - n * h.x); }
          // A slow wave runs back along it and grows towards the tail.
          float back = clamp((1.4 - position.z) / 3.6, 0.0, 1.0);
          transformed.x += sin(uSwim + position.z * 1.15) * back * back * uBeat + uBend * back * back * 0.9;`);
    };
    m.customProgramCacheKey = () => 'sea-shark';
    this.mesh = new THREE.Mesh((SharkMesh.shape ??= shape()), m);
    this.mesh.castShadow = false; this.mesh.frustumCulled = false;
    this.group.rotation.order = 'YXZ';
    this.group.add(this.mesh);
  }
  animate(p: SharkPose, dt: number): void {
    const u = this.u, k = 1 - Math.exp(-dt * 5);
    u.uSwim.value = (u.uSwim.value + dt * (1.6 + p.speed * 1.05)) % 6.28319;
    u.uBeat.value += (0.14 + Math.min(p.speed, 9) * 0.022 - u.uBeat.value) * k;
    u.uBend.value += (p.bend - u.uBend.value) * k;
    u.uJaw.value += (p.jaw - u.uJaw.value) * (1 - Math.exp(-dt * 14));
    this.mesh.rotation.z = p.roll;
  }
}

function shape(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], jaw: number[] = [], idx: number[] = [], c = new THREE.Color(), d = new THREE.Color();
  const put = (p: V, hex: number, k = 1, j = 0): number => { c.setHex(hex); pos.push(...p); col.push(c.r * k, c.g * k, c.b * k); jaw.push(j); return jaw.length - 1; };
  // Along the body: place, half width, height above and below its middle, and how high that middle lies.
  const rows: [number, number, number, number, number][] = [[2.2, 0.02, 0.02, 0.02, 0.09], [2.08, 0.13, 0.09, 0.05, 0.08], [1.8, 0.25, 0.19, 0.1, 0.06], [1.4, 0.36, 0.32, 0.16, 0.03], [1.05, 0.42, 0.42, 0.34, 0], [0.55, 0.47, 0.5, 0.46, 0], [-0.05, 0.45, 0.5, 0.46, 0], [-0.65, 0.35, 0.41, 0.36, 0.01], [-1.2, 0.22, 0.27, 0.22, 0.03], [-1.6, 0.11, 0.15, 0.12, 0.05], [-1.82, 0.05, 0.09, 0.07, 0.07]], seg = 16;
  rows.forEach(([z, w, up, down, mid]) => { for (let i = 0; i < seg; i++) {
    const g = (i / seg) * 6.28319, s = Math.sin(g), x = Math.cos(g) * w, y = mid + s * (s > 0 ? up : down);
    pos.push(x, y, z); jaw.push(z > 1.12 ? -1 : 0);
    // Dark above, pale below, with an edge between that is not quite straight.
    const e = s + Math.sin(z * 5) * 0.07;
    c.setHex(BELLY); if (e > -0.32) c.lerp(d.setHex(FLANK), Math.min(1, (e + 0.32) * 5)); if (e > 0.25) c.lerp(d.setHex(BACK), Math.min(1, (e - 0.25) * 2.2));
    col.push(c.r, c.g, c.b);
  } });
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, p = j * seg + i, q = j * seg + k; idx.push(p, p + seg, q, q, p + seg, q + seg); }
  // Lower jaw: a scoop hinged below the eyes, its rim set with teeth, and the red of the mouth inside.
  const rim: number[] = [], keel: number[] = [], roof: number[] = [], N = 10, at = (i: number, k: number): V => { const g = (i / N - 0.5) * 2.7, z = 1.02 + Math.cos(g) * 0.68 * k; return [Math.sin(g) * 0.33 * k, 0, z]; };
  for (let i = 0; i <= N; i++) { const [x, , z] = at(i, 1); rim.push(put([x, -0.1, z], FLANK, 1.1, 1)); const [x2, , z2] = at(i, 0.62); keel.push(put([x2, -0.31, z2 - 0.05], BELLY, 0.95, 1)); const [x3, , z3] = at(i, 0.97); roof.push(put([x3, -0.085, z3], MAW, 0.9, -1)); }
  const base = put([0, -0.36, 0.85], BELLY, 0.9, 0), throat = put([0, -0.12, 0.85], MAW, 0.35, 0), tongue = put([0, -0.2, 1.1], MAW, 1.1, 1);
  for (let i = 0; i < N; i++) { idx.push(rim[i], rim[i + 1], keel[i], keel[i], rim[i + 1], keel[i + 1], keel[i], keel[i + 1], base); const a = put([pos[rim[i] * 3], pos[rim[i] * 3 + 1], pos[rim[i] * 3 + 2]], MAW, 0.9, 1), b = put([pos[rim[i + 1] * 3], pos[rim[i + 1] * 3 + 1], pos[rim[i + 1] * 3 + 2]], MAW, 0.9, 1); idx.push(a, tongue, b, roof[i], roof[i + 1], throat); }
  for (let i = 0; i < 18; i++) for (const lower of [true, false]) {
    const t = ((i + (lower ? 0.5 : 0)) / 17) * N, p = at(Math.min(N, t), 0.95), q = at(Math.min(N, t + 0.42), 0.95), r = at(Math.min(N, t + 0.21), 0.9), y = lower ? -0.1 : -0.08, j = lower ? 1 : -1;
    idx.push(put([p[0], y, p[2]], TOOTH, 1, j), put([q[0], y, q[2]], TOOTH, 1, j), put([r[0], y + (lower ? 0.075 : -0.09), r[2]], TOOTH, 1.1, j));
  }
  /** A flat fin with a little thickness at its root, from an outline. */
  const fin = (points: V[], thick: V, hex: number, tip: number): void => {
    for (const s of [1, -1]) { const n = points.map((p, i) => put(i === 0 || i === points.length - 1 ? [p[0] + thick[0] * s, p[1] + thick[1] * s, p[2] + thick[2] * s] : p, hex, i === 0 || i === points.length - 1 ? 1 : tip)); for (let i = 1; i + 1 < n.length; i++) idx.push(n[0], n[i], n[i + 1]); }
  };
  fin([[0, 0.42, 0.5], [0, 0.82, 0.12], [0, 1.24, -0.22], [0, 1.2, -0.32], [0, 0.8, -0.28], [0, 0.42, -0.36]], [0.05, 0, 0], BACK, 0.8);
  fin([[0, 0.24, -1.05], [0, 0.42, -1.28], [0, 0.24, -1.36]], [0.02, 0, 0], BACK, 0.8);
  // Tail: a tall crescent, longer above.
  fin([[0, 0.13, -1.62], [0, 0.62, -2.08], [0, 0.98, -2.5], [0, 0.88, -2.44], [0, 0.32, -2.02], [0, 0.07, -1.92]], [0.04, 0, 0], BACK, 0.85);
  fin([[0, 0.01, -1.62], [0, -0.34, -1.98], [0, -0.6, -2.2], [0, -0.42, -2.08], [0, 0, -1.92], [0, 0.07, -1.92]], [0.04, 0, 0], BACK, 0.85);
  for (const s of [1, -1]) {
    fin([[s * 0.4, -0.2, 0.72], [s * 0.85, -0.38, 0.4], [s * 1.35, -0.55, -0.02], [s * 1.28, -0.54, -0.12], [s * 0.8, -0.36, 0.05], [s * 0.4, -0.22, 0.2]], [0, 0.045, 0], FLANK, 0.85);
    fin([[s * 0.2, -0.28, -0.85], [s * 0.46, -0.44, -1.12], [s * 0.18, -0.24, -1.15]], [0, 0.02, 0], FLANK, 0.85);
    // A black eye with a glint, and five gills.
    const x = s * 0.315, o = put([s * 0.35, 0.13, 1.5], 0x05070a, 1, -1), ring: number[] = [];
    for (let i = 0; i < 8; i++) { const g = (i / 8) * 6.2832; ring.push(put([x, 0.13 + Math.sin(g) * 0.052, 1.5 + Math.cos(g) * 0.052], 0x05070a, 1, -1)); }
    for (let i = 0; i < 8; i++) idx.push(o, ring[i], ring[(i + 1) % 8]);
    const w = (a: number, b: number) => put([s * 0.352, 0.145 + a, 1.51 + b], 0xffffff, 1, -1); idx.push(w(0, 0), w(0.018, 0.004), w(0.006, 0.02));
    for (let i = 0; i < 5; i++) { const z = 0.98 - i * 0.09, e = 0.445 + i * 0.006; idx.push(put([s * e, 0.14, z], 0x26343c), put([s * (e + 0.004), -0.14, z - 0.02], 0x26343c), put([s * e, 0, z - 0.035], 0x26343c)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('jaw', new THREE.Float32BufferAttribute(jaw, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
