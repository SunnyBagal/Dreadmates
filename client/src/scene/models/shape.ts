import * as THREE from 'three';
import { Builder, type V } from '../build.ts';
import { woodTextures } from '../textures.ts';

export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const middle = (r: V[]): V => { let s: V = [0, 0, 0]; for (const p of r) s = add(s, p, 1 / r.length); return s; };

/**
 * A skin over rings of corners, all with the same number of them. Faces that meet at a gentle angle are shaded as one curve and
 * the rest keep a hard edge: `crease` is the cosine where that changes. `shade` lightens or darkens single faces.
 */
export function loft(b: Builder, rings: V[][], o: { from?: boolean; to?: boolean; crease?: number; shade?: (ring: number, face: number) => number } = {}): void {
  const { from = true, to = true, crease = 0.55, shade } = o, n = rings[0].length, mid = rings.map(middle);
  const face = rings.slice(1).map((next, r) => {
    // Which way is out is settled once for the whole ring: inside a groove, a face may well look toward the middle.
    let way = 0;
    const raw = rings[r].map((p, i): V => {
      const j = (i + 1) % n, q = rings[r][j], c = next[j], d = next[i], f = cross(sub(c, p), sub(d, q));
      way += dot(f, sub(middle([p, q, c, d]), middle([mid[r], mid[r + 1]])));
      return norm(f);
    });
    return way < 0 ? raw.map((f): V => [-f[0], -f[1], -f[2]]) : raw;
  });
  const corner = (r: number, i: number, f: V): V => {
    let s: V = [0, 0, 0];
    for (const q of [r - 1, r]) for (const k of [i - 1, i]) { const g = face[q]?.[(k + n) % n]; if (g && dot(g, f) > crease) s = add(s, g); }
    return norm(s);
  };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, f = face[r][i], k = shade ? shade(r, i) : 1;
    b.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], f, [corner(r, i, f), corner(r, j, f), corner(r + 1, j, f), corner(r + 1, i, f)], [k, k, k, k]);
  }
  const cap = (r: number, away: number) => { const c = mid[r], out = sub(c, mid[away]); for (let i = 0; i < n; i++) b.quad(c, rings[r][i], rings[r][(i + 1) % n], c, out); };
  if (from) cap(0, 1);
  if (to) cap(rings.length - 1, rings.length - 2);
}

/** A ring standing across a line in the y-z plane that climbs at `tilt`. Below 1, `square` pushes a round section toward a box with soft corners. */
export function section(y: number, z: number, tilt: number, w: number, h: number, n = 8, square = 0.75, x = 0): V[] {
  const s = Math.sin(tilt), c = Math.cos(tilt), pow = (v: number) => Math.sign(v) * Math.abs(v) ** square;
  return Array.from({ length: n }, (_, i): V => {
    const g = ((i + 0.5) / n) * Math.PI * 2, u = pow(Math.sin(g)) * h / 2;
    return [x + pow(Math.cos(g)) * w / 2, y + u * c, z - u * s];
  });
}

/**
 * A shape turned on a lathe: pairs of (distance along the axis, radius), going up the outside. Where the line turns back down
 * it becomes an inner wall, so rings and cups are solid to look into.
 */
export function lathe(b: Builder, origin: V, axis: V, line: [number, number][], n = 12, shades: number[] = [], crease = 0.75): void {
  const d = norm(axis), s = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(s, d);
  const slope = line.slice(1).map(([h, r], i): [number, number] => { const l = Math.hypot(h - line[i][0], r - line[i][1]) || 1; return [-(r - line[i][1]) / l, (h - line[i][0]) / l]; });
  const soft = (i: number, k: number): [number, number] => { const p = slope[i], q = slope[k]; if (!q || p[0] * q[0] + p[1] * q[1] < crease) return p; const l = Math.hypot(p[0] + q[0], p[1] + q[1]); return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; };
  const turn = (g: number, along: number, out: number): V => add(add([d[0] * along, d[1] * along, d[2] * along], s, Math.cos(g) * out), t, Math.sin(g) * out);
  slope.forEach((f, i) => {
    const a = soft(i, i - 1), c = soft(i, i + 1), [h0, r0] = line[i], [h1, r1] = line[i + 1], k = shades[i] ?? 1;
    for (let j = 0; j < n; j++) {
      const g0 = (j / n) * Math.PI * 2, g1 = ((j + 1) / n) * Math.PI * 2;
      b.quad(add(origin, turn(g0, h0, r0)), add(origin, turn(g1, h0, r0)), add(origin, turn(g1, h1, r1)), add(origin, turn(g0, h1, r1)), turn((g0 + g1) / 2, f[0], f[1]), [turn(g0, a[0], a[1]), turn(g1, a[0], a[1]), turn(g1, c[0], c[1]), turn(g0, c[0], c[1])], [k, k, k, k]);
    }
  });
}

/** Round tube along any line, with its own thickness at every point. For fingers, hammers and rope. */
export function tube(b: Builder, points: V[], radius: number | number[], n = 6, ends = true, shade?: (ring: number) => number): void {
  let side: V = [0, 0, 0];
  loft(b, points.map((p, i) => {
    const d = norm(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
    // Carry the last ring's direction forward, so the tube never twists.
    if (i === 0) side = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    side = norm(add(side, d, -dot(side, d)));
    const t = cross(d, side), r = typeof radius === 'number' ? radius : radius[i];
    return Array.from({ length: n }, (_, k): V => { const g = (k / n) * Math.PI * 2; return add(add(p, side, Math.cos(g) * r), t, Math.sin(g) * r); });
  }), { from: ends, to: ends, crease: 0.2, shade });
}

/** The three stuffs things are made of, painted separately and joined at the end. */
export class Parts {
  readonly wood = new Builder(); readonly metal = new Builder();
  /** Skin, cloth, paint and rope: neither grain nor shine. */
  readonly plain = new Builder();

  /** One geometry. `shine` is 1 on metal, for `itemMaterial`; any other material that reads corner colours works too. */
  build(): THREE.BufferGeometry {
    const parts = [this.wood, this.metal, this.plain].map((b) => b.build()), out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
      const all = parts.flatMap((g, k) => {
        const a = Array.from(g.getAttribute(name).array);
        // Finer grain than a ship's planks, and none at all where there is no wood.
        return name === 'uv' ? a.map((v) => (k === 0 ? v * 3 : 0.3)) : a;
      });
      out.setAttribute(name, new THREE.Float32BufferAttribute(all, size));
    }
    out.setAttribute('shine', new THREE.Float32BufferAttribute(parts.flatMap((g, k) => new Array<number>(g.getAttribute('position').count).fill(k === 1 ? 1 : 0)), 1));
    out.computeBoundingSphere();
    return out;
  }
}

let shared: THREE.MeshStandardMaterial | undefined;
const metalAndWood = (s: THREE.WebGLProgramParametersWithUniforms): void => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.36, vShine);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vShine * 0.45;');
};
/** The material these models are painted for: dull wood with grain, and metal that catches the light, in one draw. Made once and shared. */
export function itemMaterial(): THREE.MeshStandardMaterial {
  if (shared) return shared;
  shared = new THREE.MeshStandardMaterial({ ...woodTextures(), vertexColors: true, roughness: 0.8, normalScale: new THREE.Vector2(0.5, 0.5) });
  shared.onBeforeCompile = metalAndWood;
  shared.customProgramCacheKey = () => 'item';
  return shared;
}
/** What our own eyes look at in our own hands through: how much longer the lens is than the world's, and how much of the depth it may use, so nothing held is ever cut by a wall. */
export const LENS = { wide: { value: 1 }, deep: { value: 1 } };
/** Draws a material through that lens. */
export function through<M extends THREE.Material>(o: M, key: string, also?: (s: THREE.WebGLProgramParametersWithUniforms) => void): M {
  o.onBeforeCompile = (s) => {
    also?.(s); s.uniforms.uWide = LENS.wide; s.uniforms.uDeep = LENS.deep;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWide, uDeep;')
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xy * uWide, mvPosition.zw);\ngl_Position.z = (gl_Position.z + gl_Position.w) * uDeep - gl_Position.w;');
  };
  o.customProgramCacheKey = () => `held-${key}`;
  return o;
}
let held: THREE.MeshStandardMaterial | undefined;
/** The same as `itemMaterial`, for whatever is in our own hands, and for the hands. */
export const heldMaterial = (): THREE.MeshStandardMaterial => (held ??= through(itemMaterial().clone(), 'item', metalAndWood));
