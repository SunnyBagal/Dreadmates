import * as THREE from 'three';
import { DEEP, ROCKS, clamp, lerp, reefHeight, rng, smoothstep } from '@dreadmates/shared';
import type { Env } from './env.ts';
import { lattice } from './textures.ts';
import { submerge } from './water.ts';

const STONE = [0x9c7a66, 0xb8937a, 0x86685c, 0xa98570], WET = 0x3f3833, GRASS = [0x7f9a3e, 0x647f35], SAND = 0xffe3a6, WEED = 0x4f7a5a;

/** Beyond this a rock is drawn with a quarter of the triangles and without its reef, which the sea hides by then. */
const FAR = 230;

/**
 * Sea stacks: layered cliffs with buttresses and ledges, undercut by the waves, grass on their crowns,
 * fallen blocks round their feet and a reef below. Rocks that stand together share a mesh, so those behind you cost nothing.
 */
export class Rocks {
  readonly group = new THREE.Group();
  private parts: { mesh: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry; x: number; z: number; r: number }[] = [];

  constructor(env: Env) {
    const material = stone(env);
    for (const { x, z, r, near, far } of build()) {
      const mesh = new THREE.Mesh(near, material);
      mesh.name = 'rock';
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.parts.push({ mesh, near, far, x, z, r });
    }
  }
  /** `sight` is how far off the haze or the dark hides everything. */
  update(eye: THREE.Vector3, sight: number): void {
    for (const p of this.parts) {
      const away = Math.hypot(eye.x - p.x, eye.z - p.z) - p.r;
      p.mesh.visible = away < sight;
      p.mesh.geometry = away > FAR ? p.far : p.near;
    }
  }
  /** Everything at once, for drawing each material before play. */
  all(): void { for (const p of this.parts) p.mesh.visible = true; }
}

interface Cluster { x: number; z: number; r: number; near: THREE.BufferGeometry; far: THREE.BufferGeometry }
function build(): Cluster[] {
  let standing: typeof ROCKS = [];
  let pos: number[] = [], col: number[] = [], idx: number[] = [], thin: number[] = [];
  const r = rng(77), c = new THREE.Color(), d = new THREE.Color();
  const n1 = lattice(8, 41), n2 = lattice(16, 42), n3 = lattice(32, 43);
  const paint = (i: number) => { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; };

  /** A closed tube of points, `at` giving radius for an angle and height fraction. */
  const stack = (x: number, z: number, rad: number, h: number, seg: number, rows: number, floor: number) => {
    const base = pos.length / 3, o = r() * 8, turn = r() * 6.283, lean = (r() - 0.5) * 0.22, leanZ = (r() - 0.5) * 0.22, sides = 5 + Math.floor(r() * 3);
    const tilt = (r() - 0.5) * 0.5, tiltDir = r() * 6.283;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) {
      const g = (i / seg) * Math.PI * 2, t = j / rows, cos = Math.cos(g), sin = Math.sin(g);
      // More rows near the sea, where you sail past.
      let y = lerp(floor, h, Math.pow(t, 1.15));
      const up = clamp(y / h, 0, 1), a = (g / 6.2832) * 8 + o;
      // A many-sided column: flat faces meeting at hard corners, split by a few deep upright cracks.
      const arc = 6.2832 / sides, wander = g + turn + (n1(a, up * 1.5) - 0.5) * 0.5, off = ((wander % arc) + arc) % arc - arc / 2;
      const face = Math.cos(arc / 2) / Math.cos(off) / Math.cos(arc / 4);
      const crack = Math.pow(1 - Math.abs(n1(a * 1.5, up * 1.4 + o) * 2 - 1), 9);
      // Beds of hard stone stand proud as ledges. They dip to one side and vary in thickness.
      const bed = up * (h / 6.5) + Math.sin(g + turn) * 0.3 + n1(a, 3) * 0.5 + n1(up * 5, o) * 0.8, k = bed - Math.floor(bed);
      const ledge = smoothstep(0, 0.1, k) * (1 - k * 0.8);
      let w = rad * (1 - 0.34 * Math.pow(up, 1.2)) * face * (0.9 - 0.2 * crack) + ledge * rad * 0.1 + (n3(a * 4, up * 14) - 0.5) * rad * 0.07;
      w *= 1 - 0.17 * Math.exp(-Math.pow((y - 1.2) / 1.5, 2)); // Undercut by the waves.
      if (y < -0.5) w *= 1 + Math.min(1, (-0.5 - y) / 7) * 0.4;
      // Rounded shoulder up to a tilted, grassy top.
      const top = clamp((t - 0.86) / 0.14, 0, 1);
      w *= Math.sqrt(Math.max(0, 1 - Math.pow(top, 3) * 0.97));
      y += up * tilt * w * Math.cos(g - tiltDir) + top * (n2(a * 2, 7) - 0.5) * h * 0.07;
      if (j === rows) w = 0;
      pos.push(x + cos * w + lean * Math.max(0, y), y, z + sin * w + leanZ * Math.max(0, y));

      const tone = Math.floor(bed) + Math.floor(o);
      c.setHex(STONE[((tone % 4) + 4) % 4]);
      c.multiplyScalar((0.66 + 0.42 * smoothstep(0.0, 0.16, k)) * (1 - 0.45 * crack) * (0.88 + n3(a * 4, up * 9) * 0.26));
      if (top > 0.1) { d.setHex(GRASS[n2(a * 2, t * 9) > 0.5 ? 0 : 1]).multiplyScalar(0.85 + n3(a * 4, t * 30) * 0.35); c.lerp(d, smoothstep(0.1, 0.4, top + (n2(a * 4, 2) - 0.5) * 0.5)); }
      else if (k > 0.8 && n2(a * 2, tone) > 0.55 && y > 4) c.lerp(d.setHex(GRASS[1]), 0.75); // Tufts on the ledges.
      if (y < 2.4) c.lerp(d.setHex(WET), 1 - smoothstep(0.9, 2.4, y + n2(a * 2, 1)));
      if (y < -1) c.lerp(d.setHex(WEED), 0.55);
      paint(pos.length / 3 - 1);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const p = base + j * seg + i, q = base + j * seg + (i + 1) % seg;
      idx.push(p, p + seg, q, q, p + seg, q + seg);
    }
    // The same corners, every second one skipped.
    for (let j = 0; j < rows; j += 2) for (let i = 0; i < seg; i += 2) {
      const p = base + j * seg + i, q = base + j * seg + (i + 2) % seg;
      thin.push(p, p + seg * 2, q, q, p + seg * 2, q + seg * 2);
    }
  };
  /** Pale sand and weed sloping away into the deep. */
  const reef = (x: number, z: number, rad: number) => {
    const base = pos.length / 3, seg = 44, rows = 14;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) {
      const g = (i / seg) * 6.2832, t = j / rows, a = (i / seg) * 8, bump = n2(a * 2, t * 6 + rad);
      // The very heights a diver touches, out to where it meets the floor of the open sea and goes just under it.
      const h = Math.atan2(Math.cos(g), Math.sin(g)), w = rad * lerp(0.7, 2.7, t) * (1 + 0.1 * Math.sin(3 * h + x) + 0.05 * Math.sin(7 * h + z)), px = x + Math.cos(g) * w, pz = z + Math.sin(g) * w;
      pos.push(px, j === rows ? DEEP - 1 : reefHeight({ x, z, r: rad } as (typeof ROCKS)[number], px, pz), pz);
      c.setHex(SAND).lerp(d.setHex(WEED), smoothstep(0.45, 0.6, bump)).multiplyScalar(0.8 + n3(a * 4, t * 12) * 0.35);
      paint(pos.length / 3 - 1);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const p = base + j * seg + i, q = base + j * seg + (i + 1) % seg;
      idx.push(p, q, p + seg, q, q + seg, p + seg);
    }
  };

  const out: Cluster[] = [];
  const finish = (g0: THREE.BufferGeometry, index: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'color', 'normal']) g.setAttribute(k, g0.getAttribute(k));
    g.setIndex(index);
    g.boundingSphere = g0.boundingSphere;
    return g;
  };
  ROCKS.forEach((k, n) => {
    stack(k.x, k.z, k.r * 0.92, k.h, 56, 40, -9);
    // Smaller stacks leaning on the big one, and blocks that have fallen from it. All stay inside its collision circle.
    for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) {
      const g = r() * 6.283, s = 0.26 + r() * 0.16;
      stack(k.x + Math.cos(g) * k.r * (0.9 - s), k.z + Math.sin(g) * k.r * (0.9 - s), k.r * s, k.h * (0.24 + r() * 0.36), 26, 20, -7);
    }
    for (let i = 0; i < 6; i++) { const g = r() * 6.283, s = 0.12 + r() * 0.1; stack(k.x + Math.cos(g) * k.r * 0.9, k.z + Math.sin(g) * k.r * 0.9, k.r * s, 1.2 + r() * 2.4, 12, 10, -4); }
    reef(k.x, k.z, k.r);
    standing.push(k);
    const next = ROCKS[n + 1];
    if (next && Math.hypot(next.x - k.x, next.z - k.z) < 60) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    // Measured to the stone itself: the reef reaches further, but is lost in the water long before the rock is lost in the haze.
    const x = standing.reduce((s, o) => s + o.x, 0) / standing.length, z = standing.reduce((s, o) => s + o.z, 0) / standing.length;
    out.push({ x, z, r: Math.max(...standing.map((o) => Math.hypot(o.x - x, o.z - z) + o.r)), near: g, far: finish(g, thin) });
    pos = []; col = []; idx = []; thin = []; standing = [];
  });
  return out;
}

function stone(env: Env): THREE.MeshStandardMaterial {
  return submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), env, {
    key: 'rock',
    // Stone grain from the shared noise, laid on from three sides so it never stretches.
    head: /* glsl */ `
      vec3 stone(vec3 p, vec3 w) {
        return texture2D(uNoise, p.zy * vec2(0.05, 0.21)).rgb * w.x + texture2D(uNoise, p.xz * 0.09).rgb * w.y + texture2D(uNoise, p.xy * vec2(0.05, 0.21)).rgb * w.z;
      }
      vec3 grain; float relief;`,
    color: /* glsl */ `
      vec3 sw = abs(normalize(cross(dFdx(vSea), dFdy(vSea)))); sw = sw * sw * sw; sw /= sw.x + sw.y + sw.z + 1e-5;
      grain = stone(vSea, sw); vec3 fineGrain = stone(vSea * 4.3, sw);
      relief = grain.g * 0.9 + grain.b * 0.45 + fineGrain.b * 0.22 - grain.r * 0.25;
      diffuseColor.rgb *= 0.52 + relief * 0.78;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.98, 0.86), fineGrain.g);`,
    normal: /* glsl */ `
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1), near = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
        vec3 grad = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
        normal = normalize(abs(det) * normal - grad * 0.16 * near); }`,
  });
}
