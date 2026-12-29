import * as THREE from 'three';
import { SHOP, TRADER, groundHeight, rng } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import { Heap, plain, type Kit, type Piece } from './kit.ts';
import { barrel, cutlass, pistol, powderKeg, rifle } from './models/index.ts';

const S = SHOP, F = S.floor, H = S.high, W = S.wall, EAVE = 0.55, RIDGE = 4.85;
const TEAL = 0x3f7f7c, CREAM = 0xe3cda0, OAK = 0x9a6a3c, DARK = 0x6b4426, TILE = 0xb8532f, BRASS = 0xe0a43a;
/** Lamps hang here. Their light is painted into the wood, so it costs nothing to draw. */
const LAMPS: V[] = [[8.9, 2.45, -1.9], [8.9, 2.45, 1.9], [12.3, 2.55, -2.2], [12.3, 2.55, 2.2]];
const windows = { front: [[1.75, 3.55], [-3.55, -1.75]], side: [7.95, 9.25], y0: 1.2, y1: 2.25 } as const;

const inside = (x: number, z: number): boolean => x > S.x0 + 0.17 && x < S.x1 - 0.17 && z > S.z0 + 0.17 && z < S.z1 - 0.17;
/** Warm near the lamps, dim in the corners, and left alone outside. */
function lamplight(x: number, y: number, z: number): V {
  if (!inside(x, z) || y > H + 1.6) return [1, 1, 1];
  let k = 1.35;
  for (const [a, b, c] of LAMPS) k += 1.9 / (1 + ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) * 0.75);
  k = Math.min(3, k);
  return [k * 1.1, k * 0.92, k * 0.68];
}

/**
 * The trader's shop on Penny Cay: boarded walls, a tiled roof, a counter, and shelves of goods. It is drawn round the very walls you bump into.
 * `shell` is what you see from the sea. `inner` is only drawn from close by.
 */
export class Shop {
  readonly group = new THREE.Group();
  private shell: THREE.Mesh; private inner: THREE.Object3D[];

  constructor(wood: THREE.Material, paint: THREE.Material, kit: Kit) {
    const shell = new Builder(), fit = new Builder(), glow = new Builder();
    shell.light = fit.light = lamplight;
    walls(shell); roof(shell); fittings(fit);
    for (const [x, y, z] of [...LAMPS, [S.x1 + 0.45, 2.2, 1.5] as V]) lamp(fit, glow, x, y, z, x < S.x1);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = casts; o.receiveShadow = true; this.group.add(o); return o; };
    this.shell = add(shell.build(), wood, true);
    const lit = add(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true }), false);
    this.inner = [add(fit.build(), wood, false), add(wares(kit), paint, false)];
    const board = add(new THREE.PlaneGeometry(4.1, 1.05), new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.8 }), false);
    board.position.set(S.x1 + 0.17, H + 0.42, 0); board.rotation.y = Math.PI / 2;
    this.inner.push(lit);
    this.group.position.set(TRADER.x, groundHeight(TRADER.x + 11, TRADER.z), TRADER.z);
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  update(eye: THREE.Vector3): void {
    const far = Math.hypot(eye.x - TRADER.x - 11, eye.z - TRADER.z);
    this.group.visible = far < 600;
    this.shell.castShadow = far < 95;
    for (const o of this.inner) o.visible = far < 80;
  }
  all(): void { this.group.visible = this.shell.castShadow = true; for (const o of this.inner) o.visible = true; }
}

/** Upright boards along one wall, teal below a rail and pale above it, leaving out the holes. `at` gives the place of a point `u` along the wall. */
function boarded(b: Builder, u0: number, u1: number, along: 'x' | 'z', fixed: number, holes: { u0: number; u1: number; y0: number; y1: number }[], r: () => number): void {
  const n = Math.round((u1 - u0) / 0.34), w = (u1 - u0) / n;
  const put = (u: number, y0: number, y1: number, wide: number, thick: number, bevel: number) => { const y = (y0 + y1) / 2; if (along === 'x') b.boxAt(wide, y1 - y0, thick, u, y, fixed, 0, bevel); else b.boxAt(thick, y1 - y0, wide, fixed, y, u, 0, bevel); };
  for (let i = 0; i < n; i++) {
    const u = u0 + (i + 0.5) * w, hole = holes.find((h) => u > h.u0 && u < h.u1), shade = 0.86 + r() * 0.24;
    for (const [lo, hi, hue] of [[-0.5, 1.12, TEAL], [1.12, H, CREAM]] as const) {
      const cut: [number, number][] = hole ? [[lo, Math.min(hi, hole.y0)], [Math.max(lo, hole.y1), hi]] : [[lo, hi]];
      b.color(hue, shade);
      for (const [y0, y1] of cut) if (y1 - y0 > 0.02) put(u, y0, y1, w - 0.012, 0.15, 0.008);
    }
  }
  b.color(DARK);
  put((u0 + u1) / 2, 1.07, 1.17, u1 - u0, 0.21, 0.015);
  put((u0 + u1) / 2, H - 0.14, H, u1 - u0, 0.22, 0.015);
  // Frames round the windows, and a sill.
  for (const h of holes) if (h.y0 > 0.5) {
    b.color(DARK); for (const u of [h.u0, h.u1]) put(u, h.y0, h.y1, 0.09, 0.24, 0.012);
    b.color(OAK); put((h.u0 + h.u1) / 2, h.y0 - 0.05, h.y0 + 0.03, h.u1 - h.u0 + 0.24, 0.36, 0.012); put((h.u0 + h.u1) / 2, h.y1 - 0.03, h.y1 + 0.06, h.u1 - h.u0 + 0.16, 0.24, 0.012);
  }
}

function walls(b: Builder): void {
  const r = rng(5), { x0, x1, z0, z1, door } = S, m = W / 2, y = { y0: windows.y0, y1: windows.y1 };
  const side = [{ u0: windows.side[0], u1: windows.side[1], ...y }];
  boarded(b, x0, x1, 'x', z0 + m, side, r); boarded(b, x0, x1, 'x', z1 - m, side, r);
  boarded(b, z0, z1, 'z', x0 + m, [], r);
  boarded(b, z0, -door.half, 'z', x1 - m, [{ u0: windows.front[1][0], u1: windows.front[1][1], ...y }], r);
  boarded(b, door.half, z1, 'z', x1 - m, [{ u0: windows.front[0][0], u1: windows.front[0][1], ...y }], r);
  // Corner posts and the door frame.
  b.color(DARK);
  for (const x of [x0 + m, x1 - m]) for (const z of [z0 + m, z1 - m]) b.boxAt(0.32, H + 0.5, 0.32, x, H / 2 - 0.25, z);
  for (const s of [1, -1]) b.boxAt(0.34, H + 0.4, 0.2, x1 - m, H / 2 - 0.2, s * (door.half + 0.02));
  b.boxAt(0.36, 0.24, door.half * 2 + 0.5, x1 - m, door.high + 0.12, 0);
  b.color(CREAM, 0.95); b.boxAt(0.15, H - door.high - 0.2, door.half * 2, x1 - m, (H + door.high + 0.2) / 2, 0);
  // Shutters propped open over the front windows, like little awnings.
  for (const [a, c] of windows.front) {
    const mid = (a + c) / 2, wide = c - a, tilt = new THREE.Matrix4().makeRotationZ(-0.5).setPosition(x1 + 0.4, windows.y1 + 0.02, mid);
    b.color(TEAL, 1.15); b.box(0.92, 0.05, wide, tilt, 0.012);
    b.color(DARK); for (const s of [1, -1]) b.bar([x1 + 0.02, windows.y0 + 0.2, mid + s * (wide / 2 - 0.08)], [x1 + 0.72, windows.y1 - 0.16, mid + s * (wide / 2 - 0.08)], 0.022, 0.022, 5);
  }
  // Boards underfoot, running out to a doorstep.
  for (let i = 0, n = 26; i < n; i++) {
    const w = (S.z1 - S.z0) / n, z = S.z0 + (i + 0.5) * w, porch = Math.abs(z) < 1.7;
    b.color(i % 3 ? 0xb98350 : 0xa8733f, 0.84 + r() * 0.24); b.boxAt(x1 - x0, 0.1, w - 0.015, (x0 + x1) / 2, F - 0.05, z, 0, 0.006);
    if (porch) { b.color(OAK, 0.85 + r() * 0.3); b.boxAt(S.step - x1, 0.1, w - 0.015, (x1 + S.step) / 2, F - 0.05, z, 0, 0.01); }
  }
  // Gables. Boards cut to the slope of the roof.
  const half = -z0, rise = RIDGE - H;
  for (const x of [x0 + m, x1 - m]) for (let i = 0, n = 25; i < n; i++) {
    const w = (half * 2) / n, a = -half + i * w + 0.006, c = a + w - 0.012, top = (z: number) => H - 0.02 + (rise + 0.06) * (1 - Math.abs(z) / half);
    b.color(CREAM, 0.84 + r() * 0.2);
    for (const s of [1, -1]) b.quad([x + s * 0.065, H - 0.05, a], [x + s * 0.065, H - 0.05, c], [x + s * 0.065, top(c), c], [x + s * 0.065, top(a), a], [s, 0, 0]);
  }
}

function roof(b: Builder): void {
  const r = rng(9), half = S.z1 + EAVE, long = S.x1 - S.x0 + EAVE * 2, slope = Math.atan2(RIDGE - H, S.z1), run = half / Math.cos(slope), rows = 11, mid = (S.x0 + S.x1) / 2;
  for (const s of [1, -1]) {
    const lay = (out: number, up: number, x: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationX(s * slope).setPosition(x, RIDGE + 0.1 - out * Math.sin(slope) + up * Math.cos(slope), s * (out * Math.cos(slope) + up * Math.sin(slope)));
    // A solid underside, so no daylight shows between the tiles.
    b.color(DARK, 1.1); b.box(long, 0.05, run, lay(run / 2, 0, mid), 0);
    for (let j = 0; j < rows; j++) {
      const d = run / rows;
      for (let i = 0, n = 13, slip = (j % 2) * 0.35; i < n; i++) {
        const w = long / n, x = S.x0 - EAVE + (i + 0.5) * w + (i > 0 && i < n - 1 ? slip : 0);
        b.color(TILE, 0.74 + r() * 0.42); b.box(w + (i === 0 || i === n - 1 ? 0.34 : -0.015), 0.055, d * 1.25, lay((j + 0.5) * d, 0.055 + (r() - 0.5) * 0.012, x).multiply(new THREE.Matrix4().makeRotationX(-s * 0.1)), 0);
      }
    }
    // Barge boards along the gables, and rafter ends under the eaves.
    b.color(CREAM, 1.02); for (const x of [S.x0 - EAVE, S.x1 + EAVE]) b.box(0.09, 0.26, run + 0.1, lay(run / 2, -0.03, x), 0.015);
    b.color(DARK); for (let i = 0; i < 9; i++) b.box(0.1, 0.13, run, lay(run / 2, -0.09, S.x0 + 0.1 + i * (S.x1 - S.x0 - 0.2) / 8), 0);
  }
  b.color(DARK, 1.2); b.boxAt(long + 0.1, 0.14, 0.26, mid, RIDGE + 0.2, 0);
  // Beams across, for the lamps to hang from.
  b.color(DARK); for (const x of [8.9, 12.3]) b.boxAt(0.18, 0.2, 5.7, x, H + 0.6, 0);
  // The board his name is painted on.
  b.color(DARK, 1.15); b.boxAt(0.1, 1.24, 4.32, S.x1 + 0.1, H + 0.42, 0, 0, 0.03);
}

/** Counter, shelves, and a rug. */
function fittings(b: Builder): void {
  const { counter: c, shelves } = S, r = rng(17), wide = S.z1 - S.z0 - W * 2, top = F + c.high;
  for (let i = 0, n = 20; i < n; i++) { const w = wide / n; b.color(i % 2 ? OAK : 0xa8743f, 0.86 + r() * 0.2); b.boxAt(0.06, c.high - 0.08, w - 0.012, c.x1 - 0.05, F + c.high / 2 - 0.04, S.z0 + W + (i + 0.5) * w, 0, 0.01); }
  b.color(DARK); for (const y of [F + 0.08, top - 0.16]) b.boxAt(0.09, 0.12, wide, c.x1 - 0.03, y, 0);
  b.color(0xc99258); for (const k of [0, 1]) b.boxAt((c.x1 - c.x0) / 2 + 0.05, 0.07, wide, c.x0 + (c.x1 - c.x0) * (0.24 + k * 0.53), top - 0.035, 0, 0, 0.015);
  b.color(DARK, 0.7); b.boxAt(0.04, c.high - 0.1, wide, c.x0 + 0.03, F + c.high / 2 - 0.05, 0, 0, 0);
  shelves.forEach(([x0, x1, z0, z1, h], n) => {
    const deep = n ? z1 - z0 : x1 - x0, long = n ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, levels = n ? 3 : 4;
    b.color(OAK, 1.05);
    for (let i = 0; i <= levels; i++) { const y = F + 0.05 + (h - 0.05) * (i / levels) - 0.02; if (n) b.boxAt(long, 0.045, deep, cx, y, cz, 0, 0.01); else b.boxAt(deep, 0.045, long, cx, y, cz, 0, 0.01); }
    b.color(DARK);
    const posts = n ? 3 : 5;
    for (let i = 0; i < posts; i++) { const u = (i / (posts - 1) - 0.5) * (long - 0.06); if (n) b.boxAt(0.06, h, deep + 0.02, cx + u, F + h / 2, cz, 0, 0.01); else b.boxAt(deep + 0.02, h, 0.06, cx, F + h / 2, cz + u, 0, 0.01); }
  });
  // He stands on a step, to see over it.
  for (let i = 0; i < 6; i++) { b.color(0xa8733f, 0.85 + r() * 0.2); b.boxAt((c.x0 - S.x0 - W) / 6 - 0.012, S.dais, wide, S.x0 + W + (i + 0.5) * (c.x0 - S.x0 - W) / 6, F + S.dais / 2, 0, 0, 0.008); }
  // A rug before the counter, worn in the middle.
  b.color(0x9c2f2a); b.boxAt(1.5, 0.02, 2.5, 11.35, F + 0.012, 0, 0, 0.004); b.color(BRASS, 0.9); b.boxAt(1.26, 0.022, 2.26, 11.35, F + 0.014, 0, 0, 0); b.color(0x7d2426); b.boxAt(1.16, 0.024, 2.16, 11.35, F + 0.016, 0, 0, 0);
}

function lamp(b: Builder, glow: Builder, x: number, y: number, z: number, hung: boolean): void {
  b.color(0x3a3d44);
  if (hung) b.bar([x, y + 0.2, z], [x, H + 0.52, z], 0.012, 0.012, 4); else b.bar([x, y + 0.2, z], [S.x1 - 0.05, y + 0.32, z], 0.025, 0.025, 5);
  b.spin([x, y - 0.17, z], [0, 1, 0], [[0, 0], [0, 0.1], [0.05, 0.1]], 8); b.spin([x, y + 0.1, z], [0, 1, 0], [[0, 0.12], [0.1, 0.03]], 8);
  for (let i = 0; i < 4; i++) { const g = i * 1.571 + 0.785, c = Math.cos(g) * 0.085, s = Math.sin(g) * 0.085; b.bar([x + c, y - 0.12, z + s], [x + c, y + 0.1, z + s], 0.009, 0.009, 4, false); }
  glow.color(0xffc65c, 1.25); glow.ball([x, y - 0.01, z], 0.068, 0.1, 0.068, 8, 6);
}

/** Everything for sale, in one mesh. */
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
  const cask = piece(barrel()), keg = piece(powderKeg()), shelf = (n: number, i: number) => F + 0.055 + (S.shelves[n][4] - 0.05) * (i / (n ? 3 : 4));
  const bottle = (x: number, y: number, z: number, hue: number, s = 1) => { b.color(hue); b.spin([x, y, z], [0, 1, 0], [[0, 0.052 * s], [0.17 * s, 0.055 * s], [0.22 * s, 0.02 * s], [0.31 * s, 0.018 * s]], 7); b.color(0xc99a62); b.bar([x, y + 0.3 * s, z], [x, y + 0.34 * s, z], 0.016 * s, 0.016 * s, 5); };
  const coil = (x: number, y: number, z: number) => { b.color(0xcfae74); for (let i = 0; i < 3; i++) b.path(Array.from({ length: 11 }, (_, k): V => { const g = k / 10 * 6.283; return [x + Math.cos(g) * 0.14, y + 0.03 + i * 0.05, z + Math.sin(g) * 0.14]; }), 0.027, 4); };
  const jar = (x: number, y: number, z: number, hue: number) => { b.color(hue); b.spin([x, y, z], [0, 1, 0], [[0, 0.08], [0.06, 0.12], [0.18, 0.115], [0.25, 0.07], [0.29, 0.08]], 9); b.color(0xe9d9b2); b.disc([x, y + 0.29, z], [0, 1, 0], 0, 0.08, 9); };
  const books = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 5; i++) { b.color([0x8f2f2a, 0x2f5f6e, 0xb98a3a, 0x4a6a3a, 0x6b4426][i]); const o = (i - 2) * 0.065, h = 0.2 + r() * 0.07; b.boxAt(ax ? 0.055 : 0.18, h, ax ? 0.18 : 0.055, x + (ax ? o : 0), y + h / 2, z + (ax ? 0 : o), 0, 0.006); } };
  const cloth = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 3; i++) { b.color([0xd9b25a, 0xa93a30, 0x3f7f8c][i], 0.95); b.boxAt(ax ? 0.42 : 0.3, 0.085, ax ? 0.3 : 0.42, x, y + 0.045 + i * 0.09, z, (r() - 0.5) * 0.12, 0.03); } };
  const shot = (x: number, y: number, z: number) => { b.color(0x34373d); for (const [i, j, k] of [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1], [0, 1, 0]]) b.ball([x + i * 0.085, y + 0.085 + j * 0.12, z + k * 0.085], 0.083, 0.083, 0.083, 8, 6); };
  const HUES = [0x3f7d4a, 0x8a4a22, 0x2f6f7d, 0xb23a2c, 0x5a7a2f];

  // Behind him: casks along the bottom, then a bit of everything.
  for (let i = 0; i < 6; i++) if (i !== 2) put(cask, 7.5, shelf(0, 0), -3.05 + i * 1.18 + (i > 2 ? 0.02 : 0), i, 0.58);
  for (let i = 1; i <= 3; i++) for (let k = 0; k < 8; k++) {
    const z = -3.2 + k * 0.92, y = shelf(0, i), what = (k * 3 + i * 5) % 7;
    if (what === 0) coil(7.48, y, z); else if (what === 1) books(7.48, y, z, false); else if (what === 2) { jar(7.48, y, z - 0.13, 0xb8663c); jar(7.48, y, z + 0.15, 0x4f7f8a); } else if (what === 3) cloth(7.48, y, z, false);
    else if (what === 4) put(kit.get('crate-bottles'), 7.48, y, z, 0, 0.36); else for (let j = 0; j < 4; j++) bottle(7.48 + (j % 2 ? 0.05 : -0.04), y, z - 0.2 + j * 0.13, HUES[(i + j + k) % 5], 0.95 + r() * 0.2);
  }
  // Along the sides, where you can look closer.
  for (const [n, z] of [[1, 3.73], [2, -3.73]] as const) for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
    const x = 11.36 + k * 0.66, y = shelf(n, i), what = (k + i * 3 + n) % 6;
    if (i === 0) put(n === 1 ? cask : k % 2 ? keg : cask, x, y, z, k, 0.52); else if (what === 0) shot(x, y, z); else if (what === 1) coil(x, y, z); else if (what === 2) cloth(x, y, z, true); else if (what === 3) { jar(x - 0.13, y, z, 0xc9a04a); jar(x + 0.14, y, z, 0x7f8f5a); }
    else if (what === 4) put(kit.get('crate-bottles'), x, y, z, 0.1, 0.36); else for (let j = 0; j < 4; j++) bottle(x - 0.21 + j * 0.14, y, z, HUES[(i + j) % 5], 1);
  }
  // Blades and guns on the walls above them.
  const sword = piece(cutlass()), gun = piece(rifle()), small = piece(pistol());
  for (const s of [1, -1]) {
    const z = s * 3.9;
    put(gun, 11.6, 2.42, z, Math.PI / 2, 1); put(gun, 11.6, 2.68, z, Math.PI / 2, 1);
    put(sword, 13.2, 2.35, z, Math.PI / 2, 0.95, -0.5); put(sword, 13.95, 2.35, z, -Math.PI / 2, 0.95, -0.5); put(small, 10.55, 2.3, z, Math.PI / 2, 1.1);
  }
  // On the counter: scales, his ledger, a heap of coin and a bottle.
  const top = F + S.counter.high, cx = (S.counter.x0 + S.counter.x1) / 2;
  b.color(BRASS); b.spin([cx, top, 1.3], [0, 1, 0], [[0, 0.13], [0.03, 0.11], [0.05, 0.02], [0.5, 0.016]], 9); b.bar([cx, top + 0.47, 1.0], [cx, top + 0.51, 1.6], 0.013, 0.013, 5);
  for (const [z, y] of [[1.0, 0.17], [1.6, 0.21]]) { b.spin([cx, top + y, z], [0, 1, 0], [[0, 0.04], [0.04, 0.13]], 9); b.disc([cx, top + y + 0.03, z], [0, 1, 0], 0, 0.12, 9); for (const o of [-0.11, 0.11]) b.bar([cx + o, top + y + 0.04, z], [cx, top + y + 0.3, z], 0.005, 0.005, 3, false); }
  b.color(0x5b2c22); b.boxAt(0.36, 0.035, 0.5, cx, top + 0.02, -1.1, 0.15, 0.008); b.color(0xf0e2c0); for (const o of [-0.12, 0.12]) b.boxAt(0.31, 0.03, 0.22, cx, top + 0.05, -1.1 + o, 0.15, 0.01);
  b.color(0xf2b93c); for (let i = 0; i < 9; i++) b.spin([cx - 0.12 + (i % 3) * 0.1, top, 2.3 + Math.floor(i / 3) * 0.1], [0, 1, 0], [[0, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0]], 8);
  bottle(cx - 0.05, top, -2.2, 0x3f7d4a, 1.15); jar(cx, top, -2.75, 0xb8663c); coil(cx, top, 3.1);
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
