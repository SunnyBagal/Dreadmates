import * as THREE from 'three';
import { BANKS, DEEP, ISLANDS, ROCKS, clamp, inland, rng, seaBed } from '@dreadmates/shared';
import type { Env } from './env.ts';
import { submerge } from './water.ts';

/** Shoals drawn at once, and fish in each. */
const SHOALS = 4, FISH = 58;
/** What a shoal is made of: colour, length in metres, how tightly it swims, and its pace in metres a second. */
const KINDS = [
  { tint: 0xc9d6da, size: 0.42, loose: 1, pace: 1.5 }, { tint: 0xf2bd32, size: 0.52, loose: 0.8, pace: 0.9 },
  { tint: 0x3f8fe0, size: 0.36, loose: 0.7, pace: 1.2 }, { tint: 0xe8683a, size: 0.62, loose: 1.5, pace: 0.7 },
];
interface Home { x: number; y: number; z: number; r: number; kind: number }

/** Shoals of small fish. Each keeps to its own bit of reef, goes round it, and bursts aside when you come close. They are only for looking at, so every player has their own. */
export class Shoals {
  readonly mesh: THREE.Mesh;
  private homes: Home[] = homes();
  private swim = Array.from({ length: SHOALS }, () => ({ home: -1, x: 0, y: 0, z: 0, turn: 0, fright: 0, bend: 0 }));
  private at = Array.from({ length: SHOALS }, () => new THREE.Vector4()); private how = Array.from({ length: SHOALS }, () => new THREE.Vector4()); private tint = Array.from({ length: SHOALS }, () => new THREE.Color());

  constructor(env: Env) {
    const g = new THREE.InstancedBufferGeometry(), shape = fish(), r = rng(37), seat = new Float32Array(SHOALS * FISH * 4), which = new Float32Array(SHOALS * FISH);
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, shape.getAttribute(k));
    g.setIndex(shape.getIndex());
    for (let i = 0; i < which.length; i++) {
      // Thick in the middle, thinning out, longer than it is wide.
      const a = r() * 6.28, b = Math.acos(r() * 2 - 1), d = Math.cbrt(r()) ** 1.3;
      seat.set([Math.sin(b) * Math.cos(a) * d * 1.5, Math.cos(b) * d * 0.9, Math.sin(b) * Math.sin(a) * d * 2.7, r()], i * 4);
      which[i] = Math.floor(i / FISH);
    }
    g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); g.setAttribute('shoal', new THREE.InstancedBufferAttribute(which, 1));
    g.instanceCount = which.length;
    const m = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide }), env, { key: 'fish' }), base = m.onBeforeCompile;
    m.onBeforeCompile = (s, renderer) => {
      base.call(m, s, renderer);
      Object.assign(s.uniforms, { uShoal: { value: this.at }, uHow: { value: this.how }, uTint: { value: this.tint } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 seat; attribute float shoal; uniform vec4 uShoal[${SHOALS}], uHow[${SHOALS}]; uniform vec3 uTint[${SHOALS}]; uniform float uClock;
        vec3 face(vec3 p, float g) { float c = cos(g), s = sin(g); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }`)
        .replace('#include <beginnormal_vertex>', `
          int k = int(shoal + 0.5);
          vec4 mid = uShoal[k], how = uHow[k];
          float mine = seat.w * 6.28, wag = uClock * (7.0 + how.z * 9.0) + mine * 3.0;
          vec3 off = seat.xyz * how.x * (1.0 + how.z * 0.9) + 0.22 * sin(vec3(0.7, 0.9, 0.6) * uClock + mine * vec3(1.0, 2.0, 3.0));
          // The ones behind are still where the shoal was a moment ago, so it bends as it turns.
          float g = mid.w - how.w * off.z * 0.35 + 0.25 * sin(uClock * 0.8 + mine * 2.0);
          vec3 at = mid.xyz + face(off, g);
          vec3 shy = at - cameraPosition; float close = length(shy);
          at += shy / max(close, 0.2) * 1.6 * smoothstep(3.2, 0.5, close);
          vec3 objectNormal = face(normal, g);`)
        .replace('#include <begin_vertex>', `
          vec3 body = position * how.y * (0.75 + 0.5 * fract(seat.w * 7.3));
          body.x += sin(position.z * 4.5 + wag) * 0.09 * how.y * (0.35 - position.z);
          vec3 transformed = at + face(body, g);`)
        .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor.rgb *= uTint[int(shoal + 0.5)] * (0.8 + 0.4 * fract(seat.w * 13.7));\n#endif');
    };
    m.customProgramCacheKey = () => 'sea-fish';
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }

  update(eye: THREE.Vector3, sight: number, t: number, dt: number): void {
    let any = false;
    for (let i = 0; i < SHOALS; i++) {
      const s = this.swim[i];
      if (s.home >= 0 && away(this.homes[s.home], eye) > sight + 14) s.home = -1;
      if (s.home < 0) {
        // The nearest shoal nobody is drawing yet.
        let best = sight + 8;
        for (let k = 0; k < this.homes.length; k++) { const d = away(this.homes[k], eye); if (d < best && !this.swim.some((o) => o.home === k)) { best = d; s.home = k; } }
        if (s.home < 0) { this.how[i].set(0, 0, 0, 0); continue; }
        const h = this.homes[s.home], g = t * 0.1 + s.home;
        s.x = h.x + Math.sin(g) * h.r; s.z = h.z + Math.cos(g) * h.r; s.y = h.y; s.turn = g + 1.57; s.fright = s.bend = 0;
      }
      any = true;
      const h = this.homes[s.home], k = KINDS[h.kind], dx = s.x - eye.x, dy = s.y - eye.y, dz = s.z - eye.z, near = Math.hypot(dx, dy, dz);
      s.fright = clamp(s.fright + (near < 5 ? dt * 5 : -dt * 0.45), 0, 1);
      // Round and round its home, or straight away from you.
      const g = Math.atan2(s.x - h.x, s.z - h.z), out = Math.hypot(s.x - h.x, s.z - h.z), want = s.fright > 0.35 && near < 12 ? Math.atan2(dx, dz) : g + 1.57 + clamp((out - h.r) / h.r, -1, 1) * 1.2;
      const by = clamp(Math.atan2(Math.sin(want - s.turn), Math.cos(want - s.turn)), -1, 1) * (0.7 + s.fright * 2.6);
      s.turn += by * dt; s.bend += (by * 0.5 - s.bend) * Math.min(1, dt * 2);
      const v = k.pace * (1 + s.fright * 3.2);
      s.x += Math.sin(s.turn) * v * dt; s.z += Math.cos(s.turn) * v * dt;
      const floor = seaBed(s.x, s.z) + 1.4;
      s.y += (Math.min(-2.4, Math.max(floor, h.y + Math.sin(t * 0.23 + s.home) * 1.1)) - s.y) * Math.min(1, dt * 1.2);
      this.at[i].set(s.x, s.y, s.z, s.turn);
      this.how[i].set(k.loose, k.size, s.fright, s.bend);
      this.tint[i].setHex(k.tint);
    }
    this.mesh.visible = any;
  }
}
const away = (h: Home, eye: THREE.Vector3): number => Math.hypot(h.x - eye.x, h.y - eye.y, h.z - eye.z);

function homes(): Home[] {
  const out: Home[] = [], r = rng(88);
  const put = (x: number, z: number, up: number, round: number): void => { const y = seaBed(x, z); if (y > -5 || y <= DEEP) return; out.push({ x, y: Math.min(-2.6, y + up), z, r: round, kind: Math.floor(r() * KINDS.length) }); };
  for (const i of ISLANDS) for (let k = 0; k < (i.bleak ? 2 : 9); k++) {
    const g = (k + r() * 0.6) * (i.bleak ? 3.1 : 0.7), e = inland(i, i.x + Math.sin(g), i.z + Math.cos(g)) + 1 + 13 + r() * 12;
    put(i.x + Math.sin(g) * e, i.z + Math.cos(g) * e, 2 + r() * 2.5, 3.5 + r() * 3);
  }
  for (const b of BANKS) { put(b.x + 6, b.z - 5, 3, 7); put(b.x - 8, b.z + 7, 4.5, 4); put(b.x + 2, b.z + 12, 2, 4); }
  for (const k of ROCKS) { const g = r() * 6.28; put(k.x + Math.sin(g) * k.r * 1.8, k.z + Math.cos(g) * k.r * 1.8, 2.5, 4); }
  return out;
}

/** One fish, a metre long, nose along +z: a deep body that narrows to a forked tail, dark above and pale below. */
function fish(): THREE.BufferGeometry {
  const rows: [number, number, number][] = [[0.5, 0.015, 0.02], [0.36, 0.055, 0.12], [0.14, 0.075, 0.19], [-0.12, 0.055, 0.15], [-0.32, 0.02, 0.05]], seg = 6, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const put = (x: number, y: number, z: number, nx: number, ny: number, k: number): void => { pos.push(x, y, z); nor.push(nx, ny, 0); col.push(k, k, k); };
  rows.forEach(([z, w, h], j) => { for (let i = 0; i < seg; i++) { const g = (i / seg) * 6.2832 + 0.5236, c = Math.cos(g), s = Math.sin(g); put(c * w, s * h, z, c, s, (s > 0.7 ? 0.35 : s < -0.7 ? 1.3 : 0.95) * (j === 1 ? 0.8 : 1)); } });
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, p = j * seg + i, q = j * seg + k; idx.push(p, q, p + seg, q, q + seg, p + seg); }
  const fin = (...p: [number, number][]): void => { const at = pos.length / 3; for (const [y, z] of p) put(0, y, z, 0.9, 0.4, 0.62); for (let i = 1; i + 1 < p.length; i++) idx.push(at, at + i, at + i + 1); };
  fin([0, -0.28], [0.19, -0.5], [0.05, -0.41], [-0.05, -0.41], [-0.19, -0.5]); fin([0.17, 0.16], [0.29, -0.02], [0.12, -0.16]); fin([-0.13, 0], [-0.24, -0.12], [-0.1, -0.18]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
