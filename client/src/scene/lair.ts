import * as THREE from 'three';
import { LAIR, LAIR_AT, MOUTH, groundHeight, rng } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import type { Env } from './env.ts';
import type { Piece } from './kit.ts';

/** What stands on the black island and nowhere else. Made here, painted already, and merged with the kit's props. */
const ROCK = 0x3a333d, EDGE = 0x6a5f68, BONE = 0xcdbd96;

/** A horn of black rock, leaning the way it faces. Broken into facets, paler where the edges catch the light. */
function spire(b: Builder): void {
  const r = rng(5), rows: [V, number][] = [[[0, -0.8, -0.1], 1.55], [[0, 0.9, 0], 1.22], [[0.12, 2.9, 0.2], 1.02], [[0.02, 4.7, 0.62], 0.74], [[-0.1, 6.4, 1.3], 0.5], [[-0.04, 7.9, 2.2], 0.25], [[0.05, 8.9, 3.05], 0.02]], n = 7;
  const at = rows.map(([c, w]) => Array.from({ length: n }, (_, i): V => { const g = i / n * 6.283 + r() * 0.35, k = w * (0.82 + r() * 0.36); return [c[0] + Math.cos(g) * k, c[1] + (r() - 0.5) * 0.5 * Math.min(1, w), c[2] + Math.sin(g) * k]; }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, [c] = rows[j], p = at[j][i], q = at[j][k], u = at[j + 1][k], v = at[j + 1][i];
    b.color(r() < 0.22 ? EDGE : ROCK, 0.75 + r() * 0.5 + j * 0.05); b.quad(p, q, u, v, [(p[0] + q[0]) / 2 - c[0], 0.1, (p[2] + q[2]) / 2 - c[2]]);
  }
  // A seam of fire low in the rock, on the side away from the wind.
  const seam: V[] = [[0.42, 0.1, 1.33], [0.3, 0.8, 1.26], [0.47, 1.25, 1.18], [0.36, 1.85, 1.13], [0.5, 2.35, 1.12], [0.42, 3.0, 1.13]], wide = [0.1, 0.085, 0.09, 0.055, 0.04, 0.004];
  const crack = (p: V[], w: number[], k: number, out: number): void => { for (let i = 0; i + 1 < p.length; i++) b.bar([p[i][0], p[i][1], p[i][2] + out], [p[i + 1][0], p[i + 1][1], p[i + 1][2] + out], w[i] * k, w[i + 1] * k, 3, false); };
  // Dull red at the lips of it, and brighter within. Two smaller cracks run off.
  b.color(0xa02208, 1.1); crack(seam, wide, 1, 0);
  crack([seam[1], [0.02, 1.15, 1.24], [-0.1, 1.6, 1.2]], [0.06, 0.035, 0.004], 1, 0); crack([seam[2], [0.7, 1.5, 1.02], [0.76, 1.95, 0.94]], [0.055, 0.03, 0.004], 1, 0);
  b.color(0xff6a18, 2.6); crack(seam, wide, 0.45, 0.06);
}
/** Three pairs of ribs from something that died here long ago. The path to the hollow runs between them. */
function ribs(b: Builder): void {
  for (const [z, k] of [[-2.6, 0.92], [0, 1.06], [2.6, 0.98]]) for (const s of [1, -1]) {
    const x = 3.2 * s, broken = z === 2.6 && s < 0;
    b.color(BONE, 0.86); b.bar([x, -0.5, z], [x * 1.12, 1.5 * k, z + 0.05], 0.33, 0.27, 7, false);
    b.color(BONE, 0.95); b.bar([x * 1.12, 1.45 * k, z + 0.05], [x * 1.02, 3.1 * k, z + 0.12], 0.27, 0.22, 7, broken);
    if (broken) continue;
    b.color(BONE, 1.05); b.bar([x * 1.02, 3.05 * k, z + 0.12], [x * 0.66, 4.4 * k, z + 0.2], 0.22, 0.15, 7, false); b.bar([x * 0.66, 4.36 * k, z + 0.2], [x * 0.16, 5.0 * k, z + 0.28], 0.15, 0.03, 7, false);
  }
}
function deadTree(b: Builder): void {
  const r = rng(17), grow = (a: V, d: V, long: number, w: number, deep: number): void => {
    const c: V = [a[0] + d[0] * long, a[1] + d[1] * long, a[2] + d[2] * long];
    b.color(0x2f2628, 0.8 + r() * 0.5); b.bar(a, c, w, w * 0.62, deep ? 5 : 6, false);
    if (deep > 2) return;
    for (let i = 0; i < (deep ? 2 : 3); i++) { const g = r() * 6.283 + i * 2.1, l = Math.hypot(d[0] + Math.cos(g) * 0.75, d[1] + 0.1, d[2] + Math.sin(g) * 0.75); grow(c, [(d[0] + Math.cos(g) * 0.75) / l, (d[1] + 0.1) / l, (d[2] + Math.sin(g) * 0.75) / l], long * (0.6 + r() * 0.2), w * 0.6, deep + 1); }
  };
  grow([0, -0.2, 0], [0.12, 0.99, 0.05], 1.7, 0.22, 0);
}
/** A warning: somebody's skull on a post, and a rag. */
function stake(b: Builder): void {
  b.color(0x4a382c); b.bar([0, -0.3, 0], [0.06, 2, 0], 0.075, 0.055, 6); b.bar([-0.42, 1.52, 0.02], [0.5, 1.6, 0.02], 0.045, 0.04, 5);
  b.color(BONE); b.ball([0.06, 2.18, 0], 0.2, 0.2, 0.22, 9, 6); b.boxAt(0.2, 0.14, 0.18, 0.06, 2.0, 0.08, 0, 0.03);
  b.color(0x130c0b); for (const s of [1, -1]) b.ball([0.06 + s * 0.08, 2.17, 0.185], 0.055, 0.06, 0.04, 6, 4); b.bar([0.06, 2.1, 0.2], [0.06, 2.06, 0.225], 0.025, 0.03, 4);
  b.color(0x7a1f1c); b.quad([-0.38, 1.52, 0.03], [0.02, 1.55, 0.03], [-0.05, 0.86, 0.1], [-0.3, 1.02, 0.07], [0, 0, 1]); b.quad([-0.38, 1.52, 0.03], [0.02, 1.55, 0.03], [-0.05, 0.86, 0.1], [-0.3, 1.02, 0.07], [0, 0, -1]);
}
const MAKERS: Record<string, (b: Builder) => void> = { spire, ribs, 'dead-tree': deadTree, stake };
/** Where the fire in a spire's crack throws its light from, in the spire's own space. */
export const SEAM = { y: 1.5, z: 1.75 } as const;
/** The cracks burn by themselves. `lamp` holds the painted light of a mesh. */
export function embers(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.getAttribute('color'), l = g.getAttribute('lamp') as THREE.BufferAttribute;
  // Nothing else on the black island is nearly so red.
  for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.25 && c.getY(i) < c.getX(i) * 0.3) l.setX(i, 2.4);
  return g;
}
const made = new Map<string, Piece>();
export function lairPiece(kind: string): Piece | undefined {
  if (!MAKERS[kind]) return undefined;
  let p = made.get(kind);
  if (!p) {
    const b = new Builder();
    MAKERS[kind](b);
    const g = b.build(), a = (k: string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
    made.set(kind, (p = { pos: a('position'), nor: a('normal'), col: a('color') }));
  }
  return p;
}

/** Smoke that never stops, seen long before the island is, over Widowmaw and over Cinderhorn: two plumes in one draw call. And sparks over the hollow. Both move in the shader: nothing to do each frame. */
export class LairSmoke {
  readonly group = new THREE.Group();
  private sparks: THREE.Mesh;
  private env: Env; private sight = { value: 1e4 };
  constructor(env: Env) {
    this.env = env;
    const quads = (n: number): THREE.InstancedBufferGeometry => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const a = new Float32Array(n * 4), r = rng(n);
      for (let i = 0; i < n; i++) a.set([i / n, r(), r(), r()], i * 4);
      g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4));
      g.instanceCount = n;
      return g;
    };
    const vent = new THREE.Vector3(LAIR.x + 31, groundHeight(LAIR.x + 31, LAIR.z + 4) - 0.5, LAIR.z + 4);
    const uniforms = { ...env.u, uVent: { value: [vent, new THREE.Vector3(MOUTH.x, MOUTH.y - 0.5, MOUTH.z)] }, uFog: { value: env.fog.color }, uSight: this.sight };
    const smoke = new THREE.Mesh(quads(60), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 a; uniform float uTime, uStorm; uniform vec2 uWind; uniform vec3 uVent[2]; varying vec2 vP; varying vec3 vK; varying float vFar, vFire;
        void main() {
          // Every other puff is the mountain's: paler, higher and wider.
          float f = mod(floor(a.x * 60.0 + 0.5), 2.0); vFire = f;
          float k = fract(a.x + uTime * mix(0.021, 0.026, f)), up = k * mix(60.0, 84.0, f) * (1.0 - uStorm * 0.45), w = mix(1.6 + k * 11.0, 2.2 + k * 16.0, f);
          vec3 p = (f > 0.5 ? uVent[1] : uVent[0]) + vec3((a.y - 0.5) * w * 0.7, up, (a.z - 0.5) * w * 0.7);
          p.xz += uWind * k * k * (34.0 + uStorm * 40.0);
          float g = a.w * 6.28 + uTime * (a.y - 0.5) * 0.25, c = cos(g), s = sin(g);
          vec4 m = viewMatrix * vec4(p, 1.0); vFar = -m.z;
          m.xy += mat2(c, s, -s, c) * position.xy * w;
          vP = position.xy; vK = vec3(k, a.y, a.z);
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform vec3 uHorizon, uFog; uniform float uTime, uDark, uSight; varying vec2 vP; varying vec3 vK; varying float vFar, vFire;
        void main() {
          float d = length(vP), n = texture2D(uNoise, vP * 0.16 + vK.yz).g;
          float a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.9) * smoothstep(0.0, 0.06, vK.x) * (1.0 - smoothstep(0.45, 1.0, vK.x)) * 0.62;
          vec3 c = mix(vec3(0.045, 0.035, 0.045), vec3(dot(uHorizon, vec3(0.3, 0.5, 0.2))) * mix(vec3(0.17, 0.15, 0.19), vec3(0.4, 0.36, 0.36), vFire), 0.25 + n * 0.5 + vK.x * 0.2);
          c += vec3(1.0, 0.22, 0.04) * exp(-vK.x * 16.0) * (0.6 + 0.4 * sin(uTime * 3.0 + vK.y * 6.0));
          // By night the crater lights the smoke of the mountain from below, a long way up: it is steered by from afar.
          float lit = vFire * uDark * exp(-vK.x * 5.5) * (0.88 + 0.12 * sin(uTime * 2.3 + vK.y * 5.0));
          c += mix(vec3(0.75, 0.13, 0.025), vec3(1.0, 0.36, 0.07), lit) * lit * (0.35 + 0.95 * n);
          c = mix(uFog, c, exp(-vFar * vFar * 0.0000009));
          // By day it towers over the haze. By night the dark takes it, like everything else.
          float hid = vFar * 2.05 / uSight;
          gl_FragColor = vec4(c, a * mix(1.0, max(exp(-hid * hid), lit * exp(-vFar * vFar * 0.0000016)), uDark));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sparks = new THREE.Mesh(quads(70), new THREE.ShaderMaterial({
      uniforms: { ...env.u, uVent: { value: new THREE.Vector3(LAIR_AT.x, groundHeight(LAIR_AT.x, LAIR_AT.z), LAIR_AT.z) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 a; uniform float uTime; uniform vec2 uWind; uniform vec3 uVent; varying vec2 vP; varying float vK;
        void main() {
          float k = fract(a.x * 7.0 + uTime * (0.07 + a.w * 0.09)), g = a.y * 6.28, r = 15.0 * sqrt(a.z);
          vec3 p = uVent + vec3(sin(g) * r, k * (3.0 + a.w * 5.0), cos(g) * r);
          p.xz += uWind * k * 3.0 + vec2(sin(uTime * 1.7 + a.y * 40.0), cos(uTime * 1.3 + a.z * 40.0)) * 0.35;
          vec4 m = viewMatrix * vec4(p, 1.0);
          m.xy += position.xy * (0.02 + a.w * 0.03);
          vP = position.xy; vK = smoothstep(0.0, 0.1, k) * (1.0 - k) * (0.6 + 0.4 * sin(uTime * 9.0 + a.x * 90.0));
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying float vK; void main() { gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * 2.2, smoothstep(1.0, 0.1, length(vP)) * vK); }`,
    }));
    // The shader moves them, so say where they can get to: otherwise they are dropped as if they lay at the middle of the world.
    smoke.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3((vent.x + MOUTH.x) / 2, 30, (vent.z + MOUTH.z) / 2), Math.hypot(vent.x - MOUTH.x, vent.z - MOUTH.z) / 2 + 150);
    this.sparks.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(LAIR_AT.x, groundHeight(LAIR_AT.x, LAIR_AT.z) + 4, LAIR_AT.z), 22);
    for (const o of [smoke, this.sparks]) { o.matrixAutoUpdate = false; this.group.add(o); }
    smoke.renderOrder = 6; this.sparks.renderOrder = 7;
  }
  update(eye: THREE.Vector3, sight: number): void {
    const far = Math.hypot(eye.x - LAIR.x, eye.z - LAIR.z), fire = Math.hypot(eye.x - MOUTH.x, eye.z - MOUTH.z);
    this.sight.value = sight;
    this.group.visible = fire < 1300 || far < (this.env.dark === 1 ? Math.min(1300, sight + 140) : 1300);
    this.sparks.visible = far < 140;
  }
}
