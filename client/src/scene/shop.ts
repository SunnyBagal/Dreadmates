import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHOP, TRADER, groundHeight, rng } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import { bakeLamps } from './bake.ts';
import { Heap, plain, type Kit, type Piece } from './kit.ts';
import type { Env } from './env.ts';
import { lamplit } from './water.ts';
import { barrel, cutlass, itemMaterial, pistol, powderKeg, rifle } from './models/index.ts';

const S = SHOP, H = S.high, W = S.wall, WIDE = S.z1 - S.z0, MID = (S.x0 - S.eaves.back + S.x1 + S.eaves.front) / 2;
/** Bare weathered timber, old sailcloth, tarred rope and dull brass. Nothing is painted but the sign. */
const PLANK = 0x9c7a55, GREY = 0x857059, OAK = 0x8a6038, DARK = 0x5a3c24, SAIL = 0xcdbd98, PATCH = 0xb39d74, ROPE = 0xa88a5a, BRASS = 0xb08a42;
/** Lamps hang here. Their light is painted into the wood, so it costs nothing to draw. */
const LAMPS: V[] = [[10.75, 2.2, -1.35], [10.75, 2.2, 1.35]];
/** The same lamps, where they hang in the world. */
export const shopLamps = (): V[] => LAMPS.map(([x, y, z]) => [TRADER.x + x, groundHeight(TRADER.x + (S.x0 + S.x1) / 2, TRADER.z) + y, TRADER.z + z]);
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
 * The trader's stall on Penny Cay, knocked together from ship's timber: a counter, shelves behind it, a wall close on either side and an old sail for a roof.
 * It is drawn round the very walls you bump into. `shell` is what you see from the sea. `inner` is only drawn from close by.
 */
export class Shop {
  readonly group = new THREE.Group();
  private shell: THREE.Mesh[]; private inner: THREE.Object3D[];

  constructor(env: Env, wood: THREE.Material, paint: THREE.Material, kit: Kit) {
    const shell = new Builder(), cloth = new Builder(), fit = new Builder(), glow = new Builder();
    shell.light = cloth.light = fit.light = lamplight;
    walls(shell); canopy(cloth, shell); fittings(fit);
    for (const l of LAMPS) lamp(fit, glow, ...l);
    // After dark they light the stall itself.
    const lamps = LAMPS.map(([x, y, z]) => ({ x, y, z, size: 1 })), warm = (g: THREE.BufferGeometry) => bakeLamps(g, lamps);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = casts; o.receiveShadow = true; this.group.add(o); return o; };
    this.shell = [add(warm(shell.build()), wood, true), add(warm(cloth.build()), paint, true)];
    const face = new THREE.PlaneGeometry(BOARD.wide, BOARD.high), paper = new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.8 });
    // His name is lit from below, brightest at the lower edge, so it can be read from the pier.
    face.setAttribute('lamp', new THREE.BufferAttribute(Float32Array.from(face.attributes.uv.array.filter((_, i) => i % 2), (v) => 1.5 - v * 0.6), 1));
    paper.onBeforeCompile = (s) => lamplit(s, env); paper.customProgramCacheKey = () => 'lamplit';
    const board = add(face, paper, false);
    board.position.set(MID + 0.075, BOARD.y, 0); board.rotation.y = Math.PI / 2;
    const lit = add(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: true }), false);
    this.inner = [add(warm(fit.build()), wood, false), add(warm(wares(kit)), paint, false), add(stock(), itemMaterial(), false), lit];
    this.group.position.set(TRADER.x, groundHeight(TRADER.x + (S.x0 + S.x1) / 2, TRADER.z), TRADER.z);
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  update(eye: THREE.Vector3, sight: number): void {
    const far = Math.hypot(eye.x - TRADER.x - S.x1, eye.z - TRADER.z);
    this.group.visible = far < Math.min(600, sight + 5);
    for (const o of this.shell) o.castShadow = far < 95;
    for (const o of this.inner) o.visible = far < 80;
  }
  all(): void { this.group.visible = true; for (const o of this.shell) o.castShadow = true; for (const o of this.inner) o.visible = true; }
}

/** Rough upright boards on three sides, no two weathered alike. */
function walls(b: Builder): void {
  const r = rng(5), m = W / 2;
  const side = (u0: number, u1: number, along: 'x' | 'z', fixed: number): void => {
    const n = Math.round((u1 - u0) / 0.3), w = (u1 - u0) / n;
    const put = (u: number, y0: number, y1: number, wide: number, thick: number, bevel: number) => { const y = (y0 + y1) / 2; if (along === 'x') b.boxAt(wide, y1 - y0, thick, u, y, fixed, 0, bevel); else b.boxAt(thick, y1 - y0, wide, fixed, y, u, 0, bevel); };
    for (let i = 0; i < n; i++) for (const [lo, hi, hue] of [[-0.5, S.counter.high, GREY], [S.counter.high, H, PLANK]] as const) { b.color(r() < 0.25 ? GREY : hue, 0.72 + r() * 0.36); put(u0 + (i + 0.5) * w, lo, hi, w - 0.012, 0.1, 0.008); }
    b.color(DARK); put((u0 + u1) / 2, S.counter.high - 0.05, S.counter.high + 0.04, u1 - u0, W + 0.02, 0.012); put((u0 + u1) / 2, H - 0.12, H, u1 - u0, W + 0.02, 0.012);
  };
  side(S.x0, S.x1, 'x', S.z0 + m); side(S.x0, S.x1, 'x', S.z1 - m); side(S.z0, S.z1, 'z', S.x0 + m);
  // Posts at the corners. Rope lashes the front pair to the beam and to the counter.
  for (const s of [1, -1]) {
    const z = s * (S.z1 - m), x = S.x1 - 0.02;
    b.color(DARK); b.boxAt(0.2, H + 0.5, 0.2, S.x0 + m, H / 2 - 0.25, z);
    b.color(DARK, 1.12); b.boxAt(0.19, H + 0.5, 0.19, x, H / 2 - 0.25, z, 0, 0.02);
    for (const [y, turns] of [[H - 0.36, 6], [S.counter.high - 0.1, 4]]) for (let i = 0; i < turns; i++) { b.color(ROPE, 0.85 + r() * 0.25); b.boxAt(0.235, 0.036, 0.235, x, y + i * 0.04, z, 0, 0.012); }
  }
  // A beam across the front for the canopy to rest on.
  b.color(DARK); b.boxAt(0.14, 0.16, WIDE, S.x1 - 0.02, H + 0.02, 0, 0, 0.015);
}

/** An old sail falling to the front and the back: sewn cloths, each faded its own way, a few patches, and a hem worn uneven. */
function canopy(b: Builder, wood: Builder): void {
  const e = S.eaves, r = rng(23), z0 = S.z0 - e.side, wide = WIDE + e.side * 2, half = (S.x1 + e.front - S.x0 + e.back) / 2, low = H - 0.02, rise = S.ridge - low, slope = Math.atan2(rise, half), run = Math.hypot(half, rise), n = 7, w = wide / n;
  /** One cloth's hanging edge, `la` and `lc` long at its two ends. */
  const hem = (x: number, z: number, nx: number, nz: number, wd: number, la: number, lc: number): void => {
    for (const s of [1, -1]) {
      const ox = x + nx * s * 0.012, oz = z + nz * s * 0.012, ax = Math.abs(nz) * wd / 2, az = Math.abs(nx) * wd / 2;
      b.quad([ox - ax, low + 0.03, oz - az], [ox + ax, low + 0.03, oz + az], [ox + ax, low - lc, oz + az], [ox - ax, low - la, oz - az], [nx * s, 0, nz * s]);
    }
  };
  const worn = (count: number): number[] => Array.from({ length: count }, () => 0.15 + r() * 0.12);
  /** A piece lying on slope `s`: `out` metres down from the ridge, `up` above the cloth. */
  const lay = (s: number, out: number, up: number, z: number, turn = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationZ(-s * slope).multiply(new THREE.Matrix4().makeRotationY(turn)).setPosition(MID + s * (out * Math.cos(slope) + up * Math.sin(slope)), S.ridge - out * Math.sin(slope) + up * Math.cos(slope), z);
  for (const s of [1, -1]) {
    const edge = worn(n * 2 + 1);
    for (let i = 0; i < n; i++) {
      const z = z0 + (i + 0.5) * w;
      b.color(SAIL, 0.86 + r() * 0.17); b.box(run, 0.035, w, lay(s, run / 2, 0, z), 0);
      for (const k of [0, 1]) hem(MID + s * half, z + (k - 0.5) * w / 2, s, 0, w / 2, edge[i * 2 + k], edge[i * 2 + k + 1]);
      if (i) { b.color(PATCH, 0.8); b.box(run, 0.012, 0.035, lay(s, run / 2, 0.02, z - w / 2), 0); }
    }
    for (const [out, z, a, c, turn] of [[0.95, -1.25, 0.44, 0.36, 0.12], [0.5, 0.75, 0.3, 0.4, -0.2], [1.3, 1.5, 0.32, 0.3, 0.3]]) { b.color(PATCH, 0.88 + r() * 0.2); b.box(a, 0.014, c, lay(s, out, 0.022, z * s, turn), 0); }
  }
  const m = 6, wx = half * 2 / m;
  for (const s of [1, -1]) {
    const z = s * wide / 2, edge = worn(m + 1);
    for (let i = 0; i < m; i++) {
      const a = MID - half + i * wx, c = a + wx, top = (x: number) => low + rise * (1 - Math.abs(x - MID) / half);
      b.color(SAIL, 0.8 + r() * 0.16);
      for (const o of [1, -1]) b.quad([a, low, z + o * 0.01], [c, low, z + o * 0.01], [c, top(c), z + o * 0.01], [a, top(a), z + o * 0.01], [0, 0, o]);
      hem(a + wx / 2, z, 0, s, wx, edge[i], edge[i + 1]);
    }
  }
  // The spar the sail hangs over, its ends showing.
  wood.color(DARK, 1.1); wood.bar([MID, S.ridge + 0.02, -wide / 2 - 0.16], [MID, S.ridge + 0.02, wide / 2 + 0.16], 0.06, 0.06, 8);
  wood.color(DARK, 1.15); wood.boxAt(0.12, BOARD.high + 0.18, BOARD.wide + 0.18, MID, BOARD.y, 0, 0, 0.03);
  for (const s of [1, -1]) wood.boxAt(0.1, 0.5, 0.12, MID, S.ridge + 0.05, s * 1.1, 0, 0.01);
}

/** Counter, shelves, and the boards he stands on. */
function fittings(b: Builder): void {
  const c = S.counter, r = rng(17), wide = WIDE - W * 2, top = c.high, [x0, x1, z0, z1, h] = S.shelves, cx = (x0 + x1) / 2;
  for (let i = 0, n = 11; i < n; i++) { const w = wide / n; b.color(r() < 0.3 ? GREY : OAK, 0.78 + r() * 0.34); b.boxAt(0.06, top - 0.08 + 0.3, w - 0.01, c.x1 - 0.07, top / 2 - 0.19, S.z0 + W + (i + 0.5) * w, 0, 0.01); }
  b.color(DARK); for (const y of [0.08, top - 0.14]) b.boxAt(0.08, 0.11, wide, c.x1 - 0.05, y, 0, 0, 0.01);
  b.color(0xa8794a); for (const k of [0, 1]) b.boxAt((c.x1 - c.x0) / 2 + 0.03, 0.07, wide, c.x0 + (c.x1 - c.x0) * (0.24 + k * 0.53), top - 0.035, 0, 0, 0.015);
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
  const books = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 5; i++) { b.color([0x6e3029, 0x35464d, 0x8f7040, 0x4a5638, 0x5a3c24][i]); const o = (i - 2) * 0.065, h = 0.2 + r() * 0.07; b.boxAt(ax ? 0.055 : 0.18, h, ax ? 0.18 : 0.055, x + (ax ? o : 0), y + h / 2, z + (ax ? 0 : o), 0, 0.006); } };
  const cloth = (x: number, y: number, z: number, ax: boolean) => { for (let i = 0; i < 3; i++) { b.color([0xb89a66, 0x7d3f34, 0x50636a][i], 0.95); b.boxAt(ax ? 0.42 : 0.3, 0.085, ax ? 0.3 : 0.42, x, y + 0.045 + i * 0.09, z, (r() - 0.5) * 0.12, 0.03); } };
  const shot = (x: number, y: number, z: number) => { b.color(0x34373d); for (const [i, j, k] of [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1], [0, 1, 0]]) b.ball([x + i * 0.085, y + 0.085 + j * 0.12, z + k * 0.085], 0.083, 0.083, 0.083, 8, 6); };
  const HUES = [0x3d5a3c, 0x6b4224, 0x46564f, 0x59331f, 0x56633a];

  // Behind him, above the casks: a bit of everything.
  const x = (S.shelves[0] + S.shelves[1]) / 2;
  for (let i = 1; i <= 4; i++) for (let k = 0; k < 6; k++) {
    const z = -1.5 + k * 0.6, y = shelf(i), what = (k * 3 + i * 5) % 8;
    if (what === 0) coil(x, y, z); else if (what === 1) books(x, y, z, false); else if (what === 2) { jar(x, y, z - 0.13, 0x96603f); jar(x, y, z + 0.13, 0x7f7a68); } else if (what === 3) cloth(x, y, z, false);
    else if (what === 4) put(kit.get('crate-bottles'), x, y, z, 0, 0.32); else if (what === 5) shot(x, y, z); else for (let j = 0; j < 4; j++) bottle(x + (j % 2 ? 0.05 : -0.04), y, z - 0.19 + j * 0.125, HUES[(i + j + k) % 5], 0.9 + r() * 0.15);
  }
  // On the counter: scales, his ledger, a heap of coin and a bottle. The middle is clear for what you bring.
  const top = S.counter.high, cx = (S.counter.x0 + S.counter.x1) / 2, sc = 1.2;
  b.color(BRASS); b.spin([cx, top, sc], [0, 1, 0], [[0, 0.13], [0.03, 0.11], [0.05, 0.02], [0.42, 0.016]], 9); b.bar([cx, top + 0.39, sc - 0.3], [cx, top + 0.43, sc + 0.3], 0.013, 0.013, 5);
  for (const [z, y] of [[sc - 0.3, 0.12], [sc + 0.3, 0.16]]) { b.spin([cx, top + y, z], [0, 1, 0], [[0, 0.04], [0.04, 0.13]], 9); b.disc([cx, top + y + 0.03, z], [0, 1, 0], 0, 0.12, 9); for (const o of [-0.11, 0.11]) b.bar([cx + o, top + y + 0.04, z], [cx, top + y + 0.27, z], 0.005, 0.005, 3, false); }
  b.color(0x5b2c22); b.boxAt(0.36, 0.035, 0.5, cx, top + 0.02, -0.95, 0.15, 0.008); b.color(0xf0e2c0); for (const o of [-0.12, 0.12]) b.boxAt(0.31, 0.03, 0.22, cx, top + 0.05, -0.95 + o, 0.15, 0.01);
  b.color(0xf2b93c); for (let i = 0; i < 9; i++) b.spin([cx + 0.02 + (i % 3) * 0.09, top, 0.52 + Math.floor(i / 3) * 0.09], [0, 1, 0], [[0, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0.04], [0.03 + ((i * 5) % 4) * 0.022, 0]], 8);
  bottle(cx - 0.05, top, -1.4, 0x3d5a3c, 1.1); jar(cx + 0.05, top, -1.65, 0x96603f);
  heap.add(piece(b.build()), new THREE.Matrix4(), plain);
  return heap.build();
}
/** The bare numbers of a shape, to copy into a bigger mesh. */
function piece(g: THREE.BufferGeometry): Piece {
  const f = g.index ? g.toNonIndexed() : g, a = (k: string) => (f.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
  return { pos: a('position'), nor: a('normal'), col: a('color') };
}

/** His name, lettered by hand on old planks, and worn by the weather. */
function sign(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 262;
  const g = c.getContext('2d')!, r = rng(4);
  // Three planks with the grain along them.
  for (let k = 0; k < 3; k++) {
    g.fillStyle = ['#5b422b', '#64492f', '#553c27'][k]; g.fillRect(0, k * 87.4, 1024, 88);
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${r() < 0.55 ? '28,17,9' : '150,120,85'},${0.08 + r() * 0.16})`; g.lineWidth = 1 + r() * 2.5; const y = k * 87.4 + r() * 87; g.beginPath(); g.moveTo(r() * 300, y); g.lineTo(500 + r() * 524, y + (r() - 0.5) * 8); g.stroke(); }
    g.fillStyle = 'rgba(18,10,5,.75)'; if (k) g.fillRect(0, k * 87.4 - 2, 1024, 4);
    for (const x of [22, 1002]) { g.fillStyle = '#231a14'; g.beginPath(); g.arc(x, k * 87.4 + 44, 6, 0, 7); g.fill(); }
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const write = (text: string, y: number, font: string) => { g.font = font; g.fillStyle = 'rgba(20,11,5,.5)'; g.fillText(text, 514, y + 3); g.fillStyle = '#d9c8a0'; g.fillText(text, 512, y); };
  write('PENNY CAY STORES', 100, 'bold 82px "Big Caslon", Baskerville, Georgia, "Times New Roman", serif');
  write('Treasure bought  ·  No questions asked', 190, 'italic 42px Baskerville, Georgia, "Times New Roman", serif');
  // Paint lost to salt and sun.
  for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(88,63,41,${0.35 + r() * 0.5})`; g.fillRect(r() * 1024, r() * 262, 2 + r() * 16, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
