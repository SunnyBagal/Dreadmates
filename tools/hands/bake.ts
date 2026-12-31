// Makes client/public/hands.bin from the rigged hand in assets/hands: node tools/hands/bake.ts
// The hand is broadened and carved (sculpt.ts), closed on each thing it holds until skin meets wood (holds.ts), and then shaded by what stands round each corner of it.
import { writeFileSync } from 'node:fs';
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { JOINTS, bend, pack, type Hand, type Hold } from '../../client/src/scene/models/grasp.ts';
import { HOLDS, solve, type Spec } from './holds.ts';
import { posed, sculpt } from './sculpt.ts';

/** Triangles in a tree of boxes, to ask quickly whether anything is near along a line. */
class Thicket {
  private t: Float64Array; private order: Int32Array; private box: number[][] = []; private kids: [number, number, number, number][] = [];
  constructor(gs: THREE.BufferGeometry[]) {
    const all: number[] = []; for (const g of gs) { const p = g.getAttribute('position'), n = g.index ? g.index.count : p.count; for (let i = 0; i < n; i++) { const k = g.index ? g.index.getX(i) : i; all.push(p.getX(k), p.getY(k), p.getZ(k)); } }
    this.t = Float64Array.from(all); this.order = Int32Array.from({ length: all.length / 9 }, (_, i) => i); this.split(0, this.order.length);
  }
  private split(a: number, b: number): number {
    const id = this.kids.length, low = [9, 9, 9], high = [-9, -9, -9]; this.kids.push([a, b, -1, -1]);
    for (let i = a; i < b; i++) for (let k = 0; k < 9; k++) { const q = this.t[this.order[i] * 9 + k]; low[k % 3] = Math.min(low[k % 3], q); high[k % 3] = Math.max(high[k % 3], q); }
    this.box.push([...low, ...high]);
    if (b - a > 6) { const wide = [0, 1, 2].map((k) => high[k] - low[k]), x = wide.indexOf(Math.max(...wide)), mid = (i: number): number => this.t[i * 9 + x] + this.t[i * 9 + 3 + x] + this.t[i * 9 + 6 + x]; this.order.subarray(a, b).sort((p, q) => mid(p) - mid(q)); const m = (a + b) >> 1; this.kids[id][2] = this.split(a, m); this.kids[id][3] = this.split(m, b); }
    return id;
  }
  /** How far to the first thing met, or `far`. */
  hit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number {
    const stack = [0]; let best = far;
    while (stack.length) {
      const id = stack.pop()!, b = this.box[id]; let t0 = 0, t1 = best;
      for (const [o, d, k] of [[ox, dx, 0], [oy, dy, 1], [oz, dz, 2]]) { const i = 1 / (d || 1e-12), p = (b[k] - o) * i, q = (b[k + 3] - o) * i; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (t0 > t1) continue;
      const [a, z, l, r] = this.kids[id]; if (l >= 0) { stack.push(l, r); continue; }
      for (let i = a; i < z; i++) {
        const k = this.order[i] * 9, t = this.t, x1 = t[k + 3] - t[k], y1 = t[k + 4] - t[k + 1], z1 = t[k + 5] - t[k + 2], x2 = t[k + 6] - t[k], y2 = t[k + 7] - t[k + 1], z2 = t[k + 8] - t[k + 2], px = dy * z2 - dz * y2, py = dz * x2 - dx * z2, pz = dx * y2 - dy * x2, det = x1 * px + y1 * py + z1 * pz;
        if (Math.abs(det) < 1e-16) continue;
        const sx = ox - t[k], sy = oy - t[k + 1], sz = oz - t[k + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * z1 - sz * y1, qy = sz * x1 - sx * z1, qz = sx * y1 - sy * x1, w = (dx * qx + dy * qy + dz * qz) / det; if (w < 0 || u + w > 1) continue;
        const d = (x2 * qx + y2 * qy + z2 * qz) / det; if (d > 1e-5 && d < best) best = d;
      }
    }
    return best;
  }
}
const s = sculpt(), nails = s.nail.indexOf(1), joint = new Uint8Array(s.n * 4), weight = new Uint8Array(s.n * 4);
for (let i = 0; i < s.n; i++) {
  const top = Array.from({ length: JOINTS }, (_, j) => [s.w[i * JOINTS + j], j]).sort((a, b) => b[0] - a[0]).slice(0, 4), all = top.reduce((a, t) => a + t[0], 0); let left = 255;
  top.forEach(([w, j], k) => { const q = k === 3 ? 0 : Math.round(w / all * 255); joint[i * 4 + k] = w ? j : 0; weight[i * 4 + k] = q; left -= q; }); weight[i * 4] += left;
}
const N = 40, FAR = 0.05, ways = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, g = i * 2.399963; return [Math.sqrt(u) * Math.cos(g), Math.sqrt(u) * Math.sin(g), Math.sqrt(1 - u)]; }), holds = {} as Hand['holds'];
for (const [name, spec] of Object.entries(HOLDS) as [Hold, Spec][]) {
  const pose = solve(s, spec), g = posed(s, bend(s.rest, pose)), wood = new Thicket([g, spec.held()]), P = g.getAttribute('position').array, M = g.getAttribute('normal').array, light = new Uint8Array(s.n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < s.n; i++) {
    c.fromArray(M, i * 3); a.set(Math.abs(c.y) > 0.9 ? 1 : 0, Math.abs(c.y) > 0.9 ? 0 : 1, 0).cross(c).normalize(); b.crossVectors(c, a); let open = 0;
    for (const w of ways) { d.copy(a).multiplyScalar(w[0]).addScaledVector(b, w[1]).addScaledVector(c, w[2]); open += wood.hit(P[i * 3] + c.x * 6e-4, P[i * 3 + 1] + c.y * 6e-4, P[i * 3 + 2] + c.z * 6e-4, d.x, d.y, d.z, FAR) / FAR; }
    light[i] = Math.round(255 * Math.min(1, open / N) ** 0.8);
  }
  // Smoothed once over neighbours: forty lines of sight are few.
  const sum = Float32Array.from(light), many = new Float32Array(s.n).fill(1); for (let i = 0; i < s.index.length; i += 3) for (let k = 0; k < 3; k++) { const p = s.index[i + k], q = s.index[i + (k + 1) % 3]; sum[p] += light[q]; many[p]++; }
  holds[name] = { pose: { at: pose.at.map((q) => Number(q.toFixed(5))) as never, turn: pose.turn.map((q) => Number(q.toFixed(4))) as never, fingers: pose.fingers.map((f) => f.map((q) => Number(q.toFixed(3)))) as never, thumb: pose.thumb.map((q) => Number(q.toFixed(3))) as never }, light: Uint8Array.from(sum, (q, i) => q / many[i]) };
}
const out = pack({ n: s.n, nails, index: Uint16Array.from(s.index), pos: s.pos, nor: s.nor, col: s.col, joint, weight, rest: s.rest, holds });
writeFileSync(process.argv[2] ?? new URL('../../client/public/hands.bin', import.meta.url).pathname, out);
console.log(`${s.n} corners, ${s.index.length / 3} triangles, ${Object.keys(holds).length} holds, ${(out.length / 1024).toFixed(0)} kB`);
