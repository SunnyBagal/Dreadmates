import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHOP, TRADER, groundHeight, rng } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import { Heap, plain, type Kit, type Piece } from './kit.ts';
import { barrel, cutlass, itemMaterial, pistol, powderKeg, rifle } from './models/index.ts';

const S = SHOP, H = S.high, W = S.wall, WIDE = S.z1 - S.z0, MID = (S.x0 - S.eaves.back + S.x1 + S.eaves.front) / 2;
const TEAL = 0x3f7f7c, CREAM = 0xf0dfb8, RED = 0xb8322a, OAK = 0x9a6a3c, DARK = 0x6b4426, BRASS = 0xe0a43a;
/** Lamps hang here. Their light is painted into the wood, so it costs nothing to draw. */
const LAMPS: V[] = [[10.75, 2.2, -1.35], [10.75, 2.2, 1.35]];
/** The board with his name stands on the ridge. */
const BOARD = { y: S.ridge + 0.62, wide: 3.3, high: 0.845 };

/** Warm near the lamps and left alone outside. */
function lamplight(x: number, y: number, z: number): V {
  if (x < S.x0 + 0.1 || x > S.x1 - 0.1 || Math.abs(z) > S.z1 - 0.1 || y > S.ridge) return [1, 1, 1];
  let k = 1.15;
  for (const [a, b, c] of LAMPS) k += 1.1 / (1 + ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) * 0.9);
  return [k * 1.08, k * 0.94, k * 0.74];
}

/**
 * The trader's stall on Penny Cay, like one at a fair: a counter, shelves behind it, a wall close on either side and a striped canopy.
 * It is drawn round the very walls you bump into. `shell` is what you see from the sea. `inner` is only drawn from close by.
 */
export class Shop {
  readonly group = new THREE.Group();
  private shell: THREE.Mesh[]; private inner: THREE.Object3D[];

  constructor(wood: THREE.Material, paint: THREE.Material, kit: Kit) {
    const shell = new Builder(), cloth = new Builder(), fit = new Builder(), glow = new Builder();
    shell.light = cloth.light = fit.light = lamplight;
    walls(shell); canopy(cloth, shell); fittings(fit);
    for (const l of LAMPS) lamp(fit, glow, ...l);
    bulbs(glow);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = casts; o.receiveShadow = true; this.group.add(o); return o; };
    this.shell = [add(shell.build(), wood, true), add(cloth.build(), paint, true)];
    const board = add(new THREE.PlaneGeometry(BOARD.wide, BOARD.high), new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.8 }), false);
    board.position.set(MID + 0.075, BOARD.y, 0); board.rotation.y = Math.PI / 2;
    const lit = add(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true }), false);
    this.inner = [add(fit.build(), wood, false), add(wares(kit), paint, false), add(stock(), itemMaterial(), false), lit];
    this.group.position.set(TRADER.x, groundHeight(TRADER.x + (S.x0 + S.x1) / 2, TRADER.z), TRADER.z);
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  update(eye: THREE.Vector3): void {
    const far = Math.hypot(eye.x - TRADER.x - S.x1, eye.z - TRADER.z);
    this.group.visible = far < 600;
    for (const o of this.shell) o.castShadow = far < 95;
    for (const o of this.inner) o.visible = far < 80;
  }
  all(): void { this.group.visible = true; for (const o of this.shell) o.castShadow = true; for (const o of this.inner) o.visible = true; }
}

/** Upright boards, teal below a rail and pale above it, on three sides. */
function walls(b: Builder): void {
  const r = rng(5), m = W / 2;
  const side = (u0: number, u1: number, along: 'x' | 'z', fixed: number): void => {
    const n = Math.round((u1 - u0) / 0.3), w = (u1 - u0) / n;
    const put = (u: number, y0: number, y1: number, wide: number, thick: number, bevel: number) => { const y = (y0 + y1) / 2; if (along === 'x') b.boxAt(wide, y1 - y0, thick, u, y, fixed, 0, bevel); else b.boxAt(thick, y1 - y0, wide, fixed, y, u, 0, bevel); };
    for (let i = 0; i < n; i++) for (const [lo, hi, hue] of [[-0.5, S.counter.high, TEAL], [S.counter.high, H, CREAM]] as const) { b.color(hue, 0.86 + r() * 0.22); put(u0 + (i + 0.5) * w, lo, hi, w - 0.012, 0.1, 0.008); }
    b.color(DARK); put((u0 + u1) / 2, S.counter.high - 0.05, S.counter.high + 0.04, u1 - u0, W + 0.02, 0.012); put((u0 + u1) / 2, H - 0.12, H, u1 - u0, W + 0.02, 0.012);
  };
  side(S.x0, S.x1, 'x', S.z0 + m); side(S.x0, S.x1, 'x', S.z1 - m); side(S.z0, S.z1, 'z', S.x0 + m);
  // Posts at the corners. The front pair is painted, with a brass knob halfway for show.
  for (const s of [1, -1]) {
    const z = s * (S.z1 - m);
    b.color(DARK); b.boxAt(0.2, H + 0.5, 0.2, S.x0 + m, H / 2 - 0.25, z);
    for (let i = 0; i < 9; i++) { b.color(i % 2 ? CREAM : RED, 0.95); b.boxAt(0.19, H / 9, 0.19, S.x1 - 0.02, (i + 0.5) * H / 9, z, 0, 0.012); }
    b.color(DARK); b.boxAt(0.24, 0.6, 0.24, S.x1 - 0.02, -0.18, z, 0, 0.015);
  }
  // A beam across the front for the canopy to rest on.
  b.color(DARK); b.boxAt(0.14, 0.16, WIDE, S.x1 - 0.02, H + 0.02, 0, 0, 0.015);
}

/** Red and cream canvas falling to the front and the back, with a scalloped edge all round. */
function canopy(b: Builder, wood: Builder): void {
  const e = S.eaves, z0 = S.z0 - e.side, wide = WIDE + e.side * 2, half = (S.x1 + e.front - S.x0 + e.back) / 2, low = H - 0.02, rise = S.ridge - low, slope = Math.atan2(rise, half), run = Math.hypot(half, rise), n = 11, w = wide / n, drop = 0.16;
  const scallop = (x: number, z: number, nx: number, nz: number, wd: number): void => {
    for (const s of [1, -1]) {
      const ox = x + nx * s * 0.012, oz = z + nz * s * 0.012, ax = Math.abs(nz) * wd / 2, az = Math.abs(nx) * wd / 2, N: V = [nx * s, 0, nz * s];
      b.quad([ox - ax, low + 0.03, oz - az], [ox + ax, low + 0.03, oz + az], [ox + ax, low - drop, oz + az], [ox - ax, low - drop, oz - az], N);
      b.disc([ox, low - drop, oz], N, 0, wd / 2, 14);
    }
  };
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * w;
    b.color(i % 2 ? CREAM : RED);
    for (const s of [1, -1]) {
      b.box(run, 0.035, w, new THREE.Matrix4().makeRotationZ(-s * slope).setPosition(MID + s * half / 2, low + rise / 2, z), 0);
      scallop(MID + s * half, z, s, 0, w);
    }
  }
  const m = 8, wx = half * 2 / m;
  for (const s of [1, -1]) {
    const z = s * wide / 2;
    // The ends are canvas too, in the same stripes.
    for (let i = 0; i < m; i++) {
      const a = MID - half + i * wx, c = a + wx, top = (x: number) => low + rise * (1 - Math.abs(x - MID) / half);
      b.color(i % 2 ? CREAM : RED);
      for (const o of [1, -1]) b.quad([a, low, z + o * 0.01], [c, low, z + o * 0.01], [c, top(c), z + o * 0.01], [a, top(a), z + o * 0.01], [0, 0, o]);
      scallop(a + wx / 2, z, 0, s, wx);
    }
    // A pennant at each end of the ridge.
    wood.color(DARK); wood.bar([MID, S.ridge - 0.1, z * 0.97], [MID, S.ridge + 1.5, z * 0.97], 0.03, 0.022, 6);
    b.color(BRASS); b.ball([MID, S.ridge + 1.52, z * 0.97], 0.055, 0.055, 0.055, 7, 5);
    b.color(s > 0 ? RED : TEAL); b.box(0.02, 0.24, 0.02, new THREE.Matrix4().setPosition(MID, S.ridge + 1.32, z * 0.97 + s * 0.03), 0);
    for (const o of [1, -1]) b.quad([MID + o * 0.008, S.ridge + 1.44, z * 0.97 + s * 0.02], [MID + o * 0.008, S.ridge + 1.2, z * 0.97 + s * 0.02], [MID + o * 0.008, S.ridge + 1.3, z * 0.97 + s * 0.62], [MID + o * 0.008, S.ridge + 1.34, z * 0.97 + s * 0.62], [o, 0, 0]);
  }
  wood.color(DARK, 1.15); wood.boxAt(0.12, BOARD.high + 0.18, BOARD.wide + 0.18, MID, BOARD.y, 0, 0, 0.03);
  for (const s of [1, -1]) wood.boxAt(0.1, 0.5, 0.12, MID, S.ridge + 0.05, s * 1.1, 0, 0.01);
}

/** Little lights round his name, as at a fair. */
function bulbs(b: Builder): void {
  b.color(0xffd98a, 1.2);
  const x = MID + 0.09, hw = BOARD.wide / 2 + 0.045, hh = BOARD.high / 2 + 0.045;
  for (let i = 0; i <= 14; i++) for (const s of [1, -1]) b.ball([x, BOARD.y + s * hh, -hw + i * hw / 7], 0.032, 0.032, 0.032, 6, 4);
  for (let i = 1; i < 4; i++) for (const s of [1, -1]) b.ball([x, BOARD.y - hh + i * hh / 2, s * hw], 0.032, 0.032, 0.032, 6, 4);
}

/** Counter, shelves, and the boards he stands on. */
function fittings(b: Builder): void {
  const c = S.counter, r = rng(17), wide = WIDE - W * 2, top = c.high, [x0, x1, z0, z1, h] = S.shelves, cx = (x0 + x1) / 2;
  for (let i = 0, n = 11; i < n; i++) { const w = wide / n; b.color(i % 2 ? CREAM : RED, 0.88 + r() * 0.16); b.boxAt(0.06, top - 0.08 + 0.3, w - 0.01, c.x1 - 0.07, top / 2 - 0.19, S.z0 + W + (i + 0.5) * w, 0, 0.01); }
  b.color(DARK); for (const y of [0.08, top - 0.14]) b.boxAt(0.08, 0.11, wide, c.x1 - 0.05, y, 0, 0, 0.01);
  b.color(0xc99258); for (const k of [0, 1]) b.boxAt((c.x1 - c.x0) / 2 + 0.03, 0.07, wide, c.x0 + (c.x1 - c.x0) * (0.24 + k * 0.53), top - 0.035, 0, 0, 0.015);
  b.color(DARK, 0.7); b.boxAt(0.04, top - 0.1, wide, c.x0 + 0.03, top / 2 - 0.05, 0, 0, 0);
  b.color(OAK, 1.05); for (let i = 0; i <= 4; i++) b.boxAt(x1 - x0, 0.045, z1 - z0, cx, shelf(i) - 0.0225, 0, 0, 0.01);
  b.color(DARK); for (const u of [-1, 0, 1]) b.boxAt(x1 - x0 + 0.02, h - S.dais, 0.06, cx, (h + S.dais) / 2, u * (z1 - 0.03), 0, 0.01);
  for (let i = 0, n = 5, w = (c.x0 - S.x0 - W) / n; i < n; i++) { b.color(0xa8733f, 0.85 + r() * 0.2); b.boxAt(w - 0.012, S.dais, wide, S.x0 + W + (i + 0.5) * w, S.dais / 2, 0, 0, 0.008); }
}
/** The top of a shelf, from the bottom one up. */
const shelf = (i: number): number => S.dais + 0.05 + (S.shelves[4] - S.dais - 0.05) * (i / 4);

function lamp(b: Builder, glow: Builder, x: number, y: number, z: number): void {
  b.color(0x3a3d44); b.bar([x, y + 0.2, z], [x, S.ridge - 0.2, z], 0.012, 0.012, 4);
  b.spin([x, y - 0.17, z], [0, 1, 0], [[0, 0], [0, 0.1], [0.05, 0.1]], 8); b.spin([x, y + 0.1, z], [0, 1, 0], [[0, 0.12], [0.1, 0.03]], 8);
  for (let i = 0; i < 4; i++) { const g = i * 1.571 + 0.785, c = Math.cos(g) * 0.085, s = Math.sin(g) * 0.085; b.bar([x + c, y - 0.12, z + s], [x + c, y + 0.1, z + s], 0.009, 0.009, 4, false); }
  glow.color(0xffc65c, 1.25); glow.ball([x, y - 0.01, z], 0.068, 0.1, 0.068, 8, 6);
}

/** The very things players carry, for sale: casks and kegs along the bottom shelf, blades and guns on the walls either side of him. */
function stock(): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], x = (S.shelves[0] + S.shelves[1]) / 2;
  const put = (g: THREE.BufferGeometry, px: number, y: number, z: number, yaw: number, size: number): void => {
    const c = g.getAttribute('color') as THREE.BufferAttribute, l = lamplight(px, y + 0.2, z);
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * l[0], c.getY(i) * l[1], c.getZ(i) * l[2]);
    all.push(g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(size, size, size)).setPosition(px, y, z)));
  };
  for (let i = 0; i < 6; i++) put(i % 3 === 1 ? powderKeg() : barrel(), x, shelf(0), -1.5 + i * 0.6, i % 3 === 1 ? Math.PI / 2 : i, 0.48);
  for (const s of [1, -1]) { const z = s * (S.z1 - W - 0.06); put(rifle(), 10.35, 1.95, z, Math.PI / 2, 1); put(cutlass(), 10.3, 1.62, z, Math.PI / 2, 0.95); put(pistol(), 10.6, 1.36, z, Math.PI / 2, 1.1); }
  return mergeGeometries(all);
}

/** Everything else for sale, in one mesh. */
function wares(kit: Kit): THREE.BufferGeometry {
  const heap = new Heap(), r = rng(31), b = new Builder(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  b.light = lamplight;
  /** A model stood here, warmed by the lamps. */
  const put = (k: Piece | undefined, x: number, y: number, z: number, yaw: number, size: number, tilt = 0, roll = 0): void => {
    if (!k) return;
    const l = lamplight(x, y + 0.3, z);
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(tilt, yaw, roll, 'YXZ')), new THREE.Vector3(size, size, size));
    heap.add(k, m, (cr, cg, cb, _y, out) => { out[0] = cr * l[0]; out[1] = cg * l[1]; out[2] = cb * l[2]; });
  };
  const bottle = (x: number, y: number, z: number, hue: number, s = 1) => { b.color(hue); b.spin([x, y, z], [0, 1, 0], [[0, 0.052 * s], [0.17 * s, 0.055 * s], [0.22 * s, 0.02 * s], [0.31 * s, 0.018 * s]], 7); b.color(0xc99a62); b.bar([x, y + 0.3 * s, z], [x, y + 0.34 * s, z], 0.016 * s, 0.016 * s, 5); };
  const coil = (x: number, y: number, z: number) => { b.color(0xcfae74); for (let i = 0; i < 3; i++) b.path(Array.from({ length: 11 }, (_, k): V => { const g = k / 10 * 6.283; return [x + Math.cos(g) * 0.14, y + 0.03 + i * 0.05, z + Math.sin(g) * 0.14]; }), 0.027, 4); };
  const jar = (x: number, y: number, z: number, hue: number) => { b.color(hue); b.spin([x, y, z], [0, 1, 0], [[0, 0.08], [0.06, 0.12], [0.18, 0.115], [0.25, 0.07], [0.29, 0.08]], 9); b.color(0xe9d9b2); b.disc([x, y + 0.29, z], [0, 1, 0], 0, 0.08, 9); };
  const books = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 5; i++) { b.color([0x8f2f2a, 0x2f5f6e, 0xb98a3a, 0x4a6a3a, 0x6b4426][i]); const o = (i - 2) * 0.065, h = 0.2 + r() * 0.07; b.boxAt(ax ? 0.055 : 0.18, h, ax ? 0.18 : 0.055, x + (ax ? o : 0), y + h / 2, z + (ax ? 0 : o), 0, 0.006); } };
  const cloth = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 3; i++) { b.color([0xd9b25a, 0xa93a30, 0x3f7f8c][i], 0.95); b.boxAt(ax ? 0.42 : 0.3, 0.085, ax ? 0.3 : 0.42, x, y + 0.045 + i * 0.09, z, (r() - 0.5) * 0.12, 0.03); } };
  const shot = (x: number, y: number, z: number) => { b.color(0x34373d); for (const [i, j, k] of [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1], [0, 1, 0]]) b.ball([x + i * 0.085, y + 0.085 + j * 0.12, z + k * 0.085], 0.083, 0.083, 0.083, 8, 6); };
  const HUES = [0x3f7d4a, 0x8a4a22, 0x2f6f7d, 0xb23a2c, 0x5a7a2f];

  // Behind him, above the casks: a bit of everything.
  const x = (S.shelves[0] + S.shelves[1]) / 2;
  for (let i = 1; i <= 4; i++) for (let k = 0; k < 6; k++) {
    const z = -1.5 + k * 0.6, y = shelf(i), what = (k * 3 + i * 5) % 8;
    if (what === 0) coil(x, y, z); else if (what === 1) books(x, y, z, false); else if (what === 2) { jar(x, y, z - 0.13, 0xb8663c); jar(x, y, z + 0.13, 0x4f7f8a); } else if (what === 3) cloth(x, y, z, false);
    else if (what === 4) put(kit.get('crate-bottles'), x, y, z, 0, 0.32); else if (what === 5) shot(x, y, z); else for (let j = 0; j < 4; j++) bottle(x + (j % 2 ? 0.05 : -0.04), y, z - 0.19 + j * 0.125, HUES[(i + j + k) % 5], 0.9 + r() * 0.15);
  }
  // On the counter: scales, his ledger, a heap of coin and a bottle. The middle is clear for what you bring.
  const top = S.counter.high, cx = (S.counter.x0 + S.counter.x1) / 2, sc = 1.2;
  b.color(BRASS); b.spin([cx, top, sc], [0, 1, 0], [[0, 0.13], [0.03, 0.11], [0.05, 0.02], [0.42, 0.016]], 9); b.bar([cx, top + 0.39, sc - 0.3], [cx, top + 0.43, sc + 0.3], 0.013, 0.013, 5);
  for (const [z, y] of [[sc - 0.3, 0.12], [sc + 0.3, 0.16]]) { b.spin([cx, top + y, z], [0, 1, 0], [[0, 0.04], [0.04, 0.13]], 9); b.disc([cx, top + y + 0.03, z], [0, 1, 0], 0, 0.12, 9); for (const o of [-0.11, 0.11]) b.bar([cx + o, top + y + 0.04, z], [cx, top + y + 0.27, z], 0.005, 0.005, 3, false); }
  b.color(0x5b2c22); b.boxAt(0.36, 0.035, 0.5, cx, top + 0.02, -0.95, 0.15, 0.008); b.color(0xf0e2c0); for (const o of [-0.12, 0.12]) b.boxAt(0.31, 0.03, 0.22, cx, top + 0.05, -0.95 + o, 0.15, 0.01);
  b.color(0xf2b93c); for (let i = 0; i < 9; i++) b.spin([cx + 0.02 + (i % 3) * 0.09, top, 0.52 + Math.floor(i / 3) * 0.09], [0, 1, 0], [[0, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0]], 8);
  bottle(cx - 0.05, top, -1.4, 0x3f7d4a, 1.1); jar(cx + 0.05, top, -1.65, 0xb8663c);
  heap.add(piece(b.build()), new THREE.Matrix4(), plain);
  return heap.build();
}
/** The bare numbers of a shape, to copy into a bigger mesh. */
function piece(g: THREE.BufferGeometry): Piece {
  const f = g.index ? g.toNonIndexed() : g, a = (k: string) => (f.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
  return { pos: a('position'), nor: a('normal'), col: a('color') };
}

/** Our own lettering, worn at the edges, with a coin painted at each end. */
function sign(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 262;
  const g = c.getContext('2d')!, r = rng(4);
  g.fillStyle = '#23505a'; g.fillRect(0, 0, 1024, 262);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '10,30,36' : '120,170,170'},${0.05 + r() * 0.1})`; g.lineWidth = 1 + r() * 3; const y = r() * 262; g.beginPath(); g.moveTo(r() * 300, y); g.lineTo(500 + r() * 524, y + (r() - 0.5) * 8); g.stroke(); }
  g.strokeStyle = '#e6c37a'; g.lineWidth = 7; g.strokeRect(17, 17, 990, 228); g.lineWidth = 2; g.strokeRect(29, 29, 966, 204);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const write = (text: string, y: number, font: string, hue: string) => { g.font = font; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(text, 516, y + 5); g.fillStyle = hue; g.fillText(text, 512, y); };
  write('PENNY CAY STORES', 104, 'bold 80px Georgia, "Times New Roman", serif', '#f6dfa6');
  write('Treasure bought  ·  No questions asked', 188, 'italic 40px Georgia, "Times New Roman", serif', '#e8c98c');
  for (const x of [76, 948]) { g.fillStyle = '#c98a24'; g.beginPath(); g.arc(x, 190, 27, 0, 7); g.fill(); g.fillStyle = '#ffd566'; g.beginPath(); g.arc(x - 2, 188, 21, 0, 7); g.fill(); g.strokeStyle = '#a86f17'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 11, 179); g.lineTo(x + 7, 197); g.moveTo(x + 7, 179); g.lineTo(x - 11, 197); g.stroke(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(35,80,90,${0.3 + r() * 0.5})`; g.fillRect(r() * 1024, r() * 262, 1 + r() * 12, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
