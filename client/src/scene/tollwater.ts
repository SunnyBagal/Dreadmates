import * as THREE from 'three';
import { TIDEWATER, TOLL, groundHeight, rng, smoothstep, strokeAt, type Island } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import type { Piece } from './kit.ts';

/** What stands on the tide island and nowhere else: the bell tower on its hill, and the cave the sea keeps shut. Made here, painted already. */
const STONE = [0xb9a98c, 0xa8977b, 0xc7b79a, 0x968770], ROCK = [0x8f7a68, 0x7d6a5b, 0xa28d78], WEED = 0x55603a, WET = 0x5a4c42, TILE = 0x9c4b34, OAK = 0x6b4a30;
/** Metres above its foot where the lamp burns and the bell hangs. */
export const BELL = { lamp: 11.35, hang: 11.0, high: 0.95, wide: 0.52 } as const;

/** Round, weathered and older than anybody: courses of rough stone, a door long walled up, and an open top where the bell hangs under a broken roof. */
function belltower(b: Builder): void {
  const r = rng(23), n = 12, rows = 9, high = 8.6, wide = (y: number): number => 2.35 - 0.055 * y + (y < 0.7 ? (0.7 - y) * 0.45 : 0);
  const at = (i: number, y: number, out = 0): V => { const g = i / n * Math.PI * 2, w = wide(y) + out; return [Math.sin(g) * w, y, Math.cos(g) * w]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const y0 = -0.8 + j / rows * (high + 0.8), y1 = -0.8 + (j + 1) / rows * (high + 0.8), o = (j % 2) * 0.5, out = r() * 0.07, g = (i + 0.5 + o) / n * Math.PI * 2;
    b.color(STONE[Math.floor(r() * 4)], 0.82 + r() * 0.3 - (j === 0 ? 0.2 : 0));
    b.quad(at(i + o, y0, out), at(i + 1 + o, y0, out), at(i + 1 + o, y1, out), at(i + o, y1, out), [Math.sin(g), 0, Math.cos(g)]);
  }
  // Slits of windows, and moss where the wind does not reach.
  for (const [g, y] of [[0, 4.1], [2.1, 6], [4.2, 5]]) { b.color(0x211b18); b.boxAt(0.34, 1.1, 0.5, Math.sin(g) * (wide(y) - 0.12), y, Math.cos(g) * (wide(y) - 0.12), g, 0.01); }
  b.color(OAK, 0.8); b.boxAt(1.25, 2.1, 0.3, 0, 1.0, wide(1) - 0.02, 0, 0.03); b.color(STONE[2], 1.05); b.boxAt(1.7, 0.32, 0.42, 0, 2.2, wide(2) + 0.02, 0, 0.04);
  // The ledge, four piers, and what is left of the roof.
  b.color(STONE[2], 1.05); b.spin([0, high - 0.05, 0], [0, 1, 0], [[0, 1.9], [0.1, 2.35], [0.38, 2.35], [0.38, 0]], n);
  for (let k = 0; k < 4; k++) { const g = (k + 0.5) * Math.PI / 2, x = Math.sin(g) * 1.62, z = Math.cos(g) * 1.62, top = 3.05; b.color(STONE[k], 1); b.boxAt(0.62, top, 0.62, x, high + 0.3 + top / 2, z, g, 0.05); }
  b.color(OAK, 0.9); b.bar([-1.75, high + 3.15, 0], [1.75, high + 3.15, 0], 0.13, 0.13, 6);
  const eave = high + 3.3, tip: V = [0.1, eave + 2.5, 0];
  for (let i = 0; i < 8; i++) {
    if (i === 5) continue;
    const g0 = i / 8 * Math.PI * 2, g1 = (i + 1) / 8 * Math.PI * 2, p: V = [Math.sin(g0) * 2.55, eave, Math.cos(g0) * 2.55], q: V = [Math.sin(g1) * 2.55, eave, Math.cos(g1) * 2.55], out: V = [Math.sin((g0 + g1) / 2), 0.6, Math.cos((g0 + g1) / 2)];
    b.color(TILE, 0.8 + r() * 0.35); b.quad(p, q, tip, tip, out); b.color(OAK, 0.6); b.quad(p, q, tip, tip, [-out[0], -out[1], -out[2]]);
  }
  // The hole in it shows its ribs.
  b.color(OAK); for (const i of [5, 5.5, 6]) { const g = i / 8 * Math.PI * 2; b.bar([Math.sin(g) * 2.5, eave, Math.cos(g) * 2.5], tip, 0.07, 0.05, 5); }
  // The lamp the ships steer by.
  b.color(0x3a2f28); b.bar([0.9, high + 3.1, 0.5], [0.9, BELL.lamp + 0.2, 0.5], 0.03, 0.03, 4);
}
const made = new Map<string, Piece>();
const piece = (b: Builder): Piece => { const g = b.build(), a = (k: string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array; return { pos: a('position'), nor: a('normal'), col: a('color') }; };
export function tidePiece(kind: string): Piece | undefined {
  if (kind !== 'belltower') return undefined;
  let p = made.get(kind);
  if (!p) { const b = new Builder(); belltower(b); made.set(kind, (p = piece(b))); }
  return p;
}

/** The rock over the cave, in the world's own space, built round the very walls you bump into: rough within, a crag without, dark and weedy as high as the sea comes. */
export function grotto(isle: Island): Piece {
  const b = new Builder(), r = rng(91), [low, high, end] = isle.walls, [roof] = isle.roofs, x0 = low.x0, x1 = end.x0, z0 = low.z1, z1 = high.z0, mz = (z0 + z1) / 2, half = (z1 - z0) / 2, foot = -3.2, N = 24;
  // As high as the sea comes it is dark and wet, with weed hanging in a ragged fringe at the line, and paler rock above.
  const paint = (y: number, inside: boolean): void => {
    const wet = 1 - smoothstep(-0.5, 0.9, y + (r() - 0.5) * 0.7), weed = y > -1.6 && y < 0.5 && r() < 0.28;
    b.color(weed ? WEED : wet > 0.5 ? WET : ROCK[Math.floor(r() * 3)], (inside ? 0.62 : 0.85) + r() * 0.16 + (wet > 0.5 ? 0.12 : 0) - (wet > 0.1 && wet <= 0.5 ? 0.18 : 0));
  };
  // Within: an arch, a little rough, never nearer than the walls are.
  const inner = (k: number, i: number): V => {
    const u = i / N * 2 - 1, a = Math.abs(u), y = a > 0.62 ? foot + (roof.bot - 0.75 - foot) * (1 - a) / 0.38 : roof.bot - 0.75 + 0.95 * Math.cos(a / 0.62 * Math.PI / 2);
    return [x0 - (k === 0 ? 0.5 : 0) + (x1 - x0 + (k === 0 ? 0 : 0.15)) * k / 6, y + 0.1 + rough[k * 40 + i] * 0.22, mz + Math.sign(u) * (a > 0.62 ? half + 0.05 + rough[k * 40 + i + 300] * 0.3 : half * a / 0.62)];
  };
  const rough = Array.from({ length: 900 }, () => r());
  for (let k = 0; k < 6; k++) for (let i = 0; i < N; i++) {
    const p = inner(k, i), q = inner(k + 1, i), u = inner(k + 1, i + 1), v = inner(k, i + 1); paint((p[1] + u[1]) / 2, true);
    b.quad(p, q, u, v, [0, -0.4 - (p[1] + u[1]) / 2, mz - (p[2] + u[2]) / 2]);
  }
  for (let i = 0; i < N; i++) { const p = inner(6, i), q = inner(6, i + 1); paint(p[1], true); b.quad([p[0], foot, p[2]], p, q, [q[0], foot, q[2]], [-1, 0, 0]); }
  // Without: a hump of rock that leans back from its mouth.
  const ring = [[-0.6, 0.55, 5.3], [1.4, 1.15, 7.2], [3.8, 1.25, 8.3], [6.4, 1.15, 6.6], [8.8, 0.98, 5], [11, 0.62, 2.4], [12.6, 0.22, -1.4]];
  const outer = (k: number, i: number): V => {
    const [x, w, h] = ring[k], g = i / N * Math.PI, jag = 0.35 + rough[400 + k * 30 + i] * 1.1, side = half + (high.z1 - high.z0) * 0.8;
    return [x0 + x + (rough[620 + k * 30 + i] - 0.5) * (k ? 1.2 : 0.3), foot + (h - foot) * Math.sin(g) ** 0.6 * (0.9 + jag * 0.1), mz - Math.cos(g) * (side * w + (k ? jag * 0.7 : 1.2))];
  };
  for (let k = 0; k + 1 < ring.length; k++) for (let i = 0; i < N; i++) {
    const p = outer(k, i), q = outer(k + 1, i), u = outer(k + 1, i + 1), v = outer(k, i + 1), y = (p[1] + u[1]) / 2; paint(y, false);
    b.quad(p, q, u, v, [(k - 3) * 0.6, y + 2, (p[2] + u[2]) / 2 - mz]);
  }
  // The brow over the mouth joins the two.
  for (let i = 0; i < N; i++) { const p = inner(0, i), q = inner(0, i + 1), u = outer(0, i + 1), v = outer(0, i); paint((p[1] + u[1]) / 2, false); b.quad(p, q, u, v, [-1, 0.1, 0]); }
  return piece(b);
}

/** The bell is a mesh of its own, because it swings. */
export function bellMesh(m: THREE.Material): THREE.Mesh {
  const b = new Builder(), o = TIDEWATER.props.find((p) => p.kind === 'belltower')!, x = TIDEWATER.x + o.x, z = TIDEWATER.z + o.z, { high: h, wide: w } = BELL;
  b.color(0x9a7a3e); b.spin([0, 0, 0], [0, -1, 0], [[0, 0.08], [0.06, w * 0.5], [h * 0.5, w * 0.62], [h * 0.85, w * 0.85], [h, w * 1.08]], 16, [0.9, 1.1, 1, 0.85]);
  b.color(0x3d3020); b.disc([0, -h + 0.06, 0], [0, -1, 0], 0, w, 16); b.color(0x4a3f36); b.bar([0, -h * 0.6, 0], [0, -h - 0.16, 0], 0.04, 0.09, 6); b.color(OAK); b.bar([0, 0.2, 0], [0, -0.05, 0], 0.1, 0.1, 6);
  const g = b.build(), mesh = new THREE.Mesh(g, m), n = g.getAttribute('position').count;
  g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(n).fill(0.7), 1)); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1));
  mesh.position.set(x, groundHeight(x, z) + BELL.hang, z); mesh.rotation.y = 0.5; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  return mesh;
}
/** How far it has swung, in radians. It gathers way with the first strokes and dies down after the last. */
export function swing(t: number): number {
  const n = strokeAt(t);
  return n < 0 ? 0 : Math.sin(t * Math.PI / TOLL) * Math.min(1, (n + 1) / 3) * 0.55;
}
