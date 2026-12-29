import * as THREE from 'three';
import { ROCKS, rng } from '@dreadmates/shared';

/** Leaning sea stacks in broad painted facets, with grass on top. One mesh for all of them. */
export function createRocks(): THREE.Mesh {
  const r = rng(77), pos: number[] = [], col: number[] = [], c = new THREE.Color();
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const k of ROCKS) {
    const seg = 14, rows = 9, wob = Array.from({ length: 6 }, () => r() * 6.28), lean = (r() - 0.5) * 0.35, leanZ = (r() - 0.5) * 0.35;
    const at = (i: number, j: number): [number, number, number] => {
      const t = j / rows, g = (i % seg) / seg * Math.PI * 2;
      const step = Math.floor(t * 4.5 + Math.sin(g * 2 + wob[0]) * 0.4) / 4.5;
      let rad = k.r * (1 - 0.52 * step - 0.14 * t) * (1 + 0.16 * Math.sin(g * 2 + wob[1]) + 0.1 * Math.sin(g * 5 + wob[2] + t * 3) + 0.05 * Math.sin(g * 9 + wob[3] + j));
      if (j === rows) rad *= 0.12;
      const y = -6 + (k.h + 6) * (j === rows ? 1.03 : t * 1.02) + Math.sin(g * 3 + wob[4]) * k.h * 0.05 * t;
      return [k.x + Math.cos(g) * rad + lean * y, y, k.z + Math.sin(g) * rad + leanZ * y];
    };
    const tri = (p: number[], q: number[], s: number[]) => {
      a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
      n.crossVectors(a, b).normalize();
      const y = (p[1] + q[1] + s[1]) / 3;
      if (y < 1.6) c.set(0x3c3431); else if (n.y > 0.55 && y > k.h * 0.3) c.set(0x7d9440); else c.set(Math.sin(y * 0.9 + p[0]) > 0.2 ? 0xa9826a : 0x8d6a5c);
      c.multiplyScalar(0.85 + r() * 0.3);
      for (const w of [p, q, s]) { pos.push(...w); col.push(c.r, c.g, c.b); }
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const p = at(i, j), q = at(i + 1, j), s = at(i + 1, j + 1), t = at(i, j + 1);
      tri(p, t, q); tri(q, t, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
}
