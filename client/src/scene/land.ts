import * as THREE from 'three';
import { BASKETS, ISLANDS, PIER, clamp, groundHeight, inland, lerp, rng, smoothstep, wrapAngle, type Island } from '@dreadmates/shared';
import { bakeLamps } from './bake.ts';
import { Builder } from './build.ts';
import { gardens, type Patch } from './garden.ts';
import { Heap, type Kit } from './kit.ts';
import { SEAM, embers, lairPiece } from './lair.ts';
import { grotto, tidePiece } from './tollwater.ts';
import { lava } from './volcano.ts';
import { shoreLamps, type Lamp } from './lamps.ts';
import { lantern } from './shipmesh.ts';
import { lattice } from './textures.ts';

/** The shapes of one island, ready to be drawn: its ground from near and from far, and all that stands on it. */
export interface Isle { near: THREE.BufferGeometry; far: THREE.BufferGeometry; props: THREE.BufferGeometry; small: THREE.BufferGeometry; pier?: THREE.BufferGeometry }
export interface Land { isles: Isle[]; gardens: Patch[] }

/** Ready to mix. Turning a paint's number into light for every corner took longer than the mixing. */
const mix = (hex: number): THREE.Color => new THREE.Color(hex);
const DRY = 0xf4d79a, DAMP = 0xb98f5c, PALE = 0xffe9b8, GRASS = [0x74a83e, 0x4f8a36, 0x97b04c], EARTH = 0xa9774c, WEED = 0x4f7a5a;
/** The same places on a bleak island: black sand, ash and scorched earth. */
const BLACK = { dry: 0x5a4f55, pale: 0x857a7c, damp: 0x2b252b, grass: [0x4b4440, 0x3a3335, 0x5b5348], earth: 0x2f282e, weed: 0x2c3a3c };
/** Corners round an island, and rows from its middle to the waterline and on down under the sea. */
const ROUND = 160, LAND = 36, DROP = 18;
/** The directions its corners lie in. */
function spokes(i: Island): number[] {
  const out = Array.from({ length: ROUND }, (_, k) => (k / ROUND) * Math.PI * 2);
  if (!i.shoals) return out;
  for (let k = 0; k < ROUND; k++) { const g = (k + 0.5) / ROUND * Math.PI * 2; if (i.shoals.some((b) => Math.abs(wrapAngle(Math.atan2(b.x1, b.z1) - g)) < (b.r + 4) / Math.hypot(b.x1, b.z1) + 0.03)) out.push(g); }
  if (out.length % 2) out.push(Math.PI * 2 * (1 - 0.5 / ROUND));
  return out.sort((a, b) => a - b);
}
const paint = (c: THREE.Color, r: number, g: number, b: number, k: number, out: number[]): void => { out[0] = lerp(r, c.r, k); out[1] = lerp(g, c.g, k); out[2] = lerp(b, c.b, k); };

/** The burning cracks of the black island light the ground at their feet. They are no lanterns: nothing shows of them from afar. */
const fires = (i: Island): Lamp[] => shoreLamps(i).concat(i.props.filter((o) => o.kind === 'spire').map((o) => {
  const x = i.x + o.x + Math.sin(o.yaw) * SEAM.z * o.size, z = i.z + o.z + Math.cos(o.yaw) * SEAM.z * o.size;
  return { x, y: groundHeight(i.x + o.x, i.z + o.z) + SEAM.y * o.size, z, size: 0.75 };
  // And what falls back from the lit smoke over a crater, on the rim and down the slopes about it.
}), i.fire ? [{ x: i.x + i.fire.x, y: groundHeight(i.x + i.fire.x, i.z + i.fire.z) + 40, z: i.z + i.fire.z, size: 14 }] : []);

/** Everything that never moves and takes long to work out: the islands, and what grows under the sea. In the order of `ISLANDS`. */
export function raise(kit: Kit): Land {
  return { gardens: gardens(), isles: ISLANDS.map((isle) => {
    const lamps = isle.bleak ? fires(isle) : shoreLamps(isle), lit = (g: THREE.BufferGeometry) => (lamps.length ? bakeLamps(g, lamps) : g), [near, far] = ground(isle);
    if (lamps.length) far.setAttribute('lamp', lit(near).getAttribute('lamp'));
    const big = new Heap(), little = new Heap();
    props(isle, kit, big, little);
    if (isle.fire) big.add(lava(isle), new THREE.Matrix4(), (r, g, b, _y, out) => { out[0] = r; out[1] = g; out[2] = b; });
    if (isle.cave) big.add(grotto(isle), new THREE.Matrix4(), (r, g, b, _y, out) => { out[0] = r; out[1] = g; out[2] = b; });
    return { near, far, props: isle.bleak ? embers(lit(big.build())) : lit(big.build()), small: lit(little.build()), pier: isle.pier ? lit(pier(isle, lamps)) : undefined };
  }) };
}

function ground(isle: Island): [THREE.BufferGeometry, THREE.BufferGeometry] {
  // The tide island has more to show below the waterline: finer rows, and more of them where the sand bars run out.
  const B = isle.bleak, SEA = isle.shoals ? 40 : DROP, turns = spokes(isle), SEG = turns.length, rows = LAND + SEA, pos: number[] = [], col: number[] = [], c = new THREE.Color(), d = new THREE.Color(), n1 = lattice(16, 60 + isle.id), n2 = lattice(32, 70 + isle.id);
  const dry = mix(B ? BLACK.dry : DRY), pale = mix(B ? BLACK.pale : PALE), grass = (B ? BLACK.grass : GRASS).map(mix), earth = mix(B ? BLACK.earth : EARTH), damp = mix(B ? BLACK.damp : DAMP), weed = mix(B ? BLACK.weed : WEED), palms = isle.props.filter((o) => o.kind.startsWith('palm'));
  for (let j = 0; j <= rows; j++) for (let i = 0; i < SEG; i++) {
    const g = turns[i], dx = Math.sin(g), dz = Math.cos(g), edge = inland(isle, isle.x + dx, isle.z + dz) + 1;
    const out = j <= LAND ? edge * Math.pow(j / LAND, 0.85) : isle.shoals ? edge + 1.1 * (j - LAND) + 0.022 * (j - LAND) ** 2 : edge + 1.4 * (j - LAND) + 0.16 * (j - LAND) ** 2;
    const x = isle.x + dx * out, z = isle.z + dz * out, y = groundHeight(x, z), s = edge - out;
    // It ends just under the floor of the open sea.
    pos.push(x, j === rows ? y - 1 : y, z);
    const a = n1(x * 0.16 + 40, z * 0.16 + 40), b = n2(x * 0.5 + 90, z * 0.5 + 90), slope = Math.hypot(groundHeight(x + 0.6, z) - groundHeight(x - 0.6, z), groundHeight(x, z + 0.6) - groundHeight(x, z - 0.6)) / 1.2;
    c.copy(dry).lerp(pale, a * 0.6);
    // Green inland, thinning to sand at the edges and on levelled ground.
    let green = smoothstep(9, 14, s + (a - 0.5) * 9);
    for (const f of isle.flats) green *= smoothstep(f.r * 0.7, f.r + 3, Math.hypot(x - isle.x - f.x, z - isle.z - f.z) + (b - 0.5) * 2);
    // A trodden path up from the landing.
    if ((x - isle.x) * isle.side > 0) green *= smoothstep(1.2, 3, Math.abs(z - isle.z + Math.sin(x * 0.3) * 0.8) + (b - 0.5));
    d.copy(grass[a > 0.55 ? 0 : 1]).lerp(grass[2], b * 0.5);
    c.lerp(d, green);
    c.lerp(earth, smoothstep(0.55, 0.85, slope) * 0.8);
    c.lerp(damp, 1 - smoothstep(-0.2, 1.6, s + (b - 0.5) * 0.8));
    // On a flat the sea leaves, weed grows in patches, and the bars between are clean sand.
    c.lerp(weed, isle.shoals ? smoothstep(-1.9, -2.7, y + (a - 0.5) * 1.6) * 0.75 : smoothstep(-7, -14, s) * 0.7);
    // Lie in the shade of the palms.
    let shade = 1;
    for (const o of palms) shade = Math.min(shade, 0.72 + 0.28 * smoothstep(0, 2.6 * o.size, Math.hypot(x - isle.x - o.x, z - isle.z - o.z)));
    c.multiplyScalar(shade);
    col.push(c.r, c.g, c.b);
  }
  const index = (step: number): number[] => {
    const idx: number[] = [];
    for (let j = 0; j < rows; j += step) for (let i = 0; i < SEG; i += step) {
      const k = (i + step) % SEG, p = j * SEG + i, q = j * SEG + k, r = (j + step) * SEG + i, s = (j + step) * SEG + k;
      idx.push(p, r, q, q, r, s);
    }
    return idx;
  };
  const near = new THREE.BufferGeometry();
  near.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  near.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  near.setIndex(index(1));
  near.computeVertexNormals();
  near.computeBoundingSphere();
  const far = new THREE.BufferGeometry();
  for (const k of ['position', 'color', 'normal']) far.setAttribute(k, near.getAttribute(k));
  far.setIndex(index(2));
  far.boundingSphere = near.boundingSphere;
  return [near, far];
}

function props(isle: Island, kit: Kit, big: Heap, little: Heap): void {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), r = rng(isle.id + 400);
  const LEAF = new THREE.Color(0x4f8f2f), TIMBER = new THREE.Color(0x8c6a48), TRUNK = new THREE.Color(0x967a5a), STONE = new THREE.Color(0xa07a62), FOAM = new THREE.Color(0xfff2d6), RED = new THREE.Color(0xb5362a), STRAW = new THREE.Color(0xdcae5a);
  if (isle.bleak) { STONE.setHex(0x3f3841); TIMBER.setHex(0x54443c); FOAM.setHex(0x8d8480); }
  /** The kit is brighter and cooler than our world, so its paint is warmed towards ours. */
  const warm = (kind: string, lift: number) => {
    const is = (name: string) => kind.startsWith(name), own = lairPiece(kind) !== undefined || tidePiece(kind) !== undefined, rocks = is('rocks'), flag = is('flag-high'), roof = kind === 'structure-roof', bark = is('palm') ? TRUNK : TIMBER;
    return (cr: number, cg: number, cb: number, y: number, out: number[]) => {
      const shade = lift * (0.78 + 0.22 * clamp(y / 1.5, 0, 1));
      if (own) { out[0] = cr; out[1] = cg; out[2] = cb; }
      else if (rocks) paint(STONE, cr, cg, cb, isle.bleak ? 0.9 : 0.75, out);
      else if (cg > cr * 1.4) paint(LEAF, cr, cg, cb, 0.7, out);
      else if (flag && cb > cr * 0.85) paint(RED, cr, cg, cb, 0.9, out);
      else if (roof && y > 2.1) paint(STRAW, cr, cg, cb, 0.6, out);
      else if (cb > 0.55 && cr > 0.55) paint(FOAM, cr, cg, cb, 0.6, out);
      else if (cr > cb * 1.5) paint(bark, cr, cg, cb, 0.84, out);
      else { out[0] = cr; out[1] = cg; out[2] = cb; }
      for (let k = 0; k < 3; k++) out[k] *= shade;
    };
  };
  const put = (h: Heap, kind: string, x: number, y: number, z: number, yaw: number, s: number, tilt = 0): void => {
    const piece = lairPiece(kind) ?? tidePiece(kind) ?? kit.get(kind);
    if (!piece) return;
    const palm = kind.startsWith('palm'), grass = kind.startsWith('grass');
    m.compose(at.set(x, y, z), q.setFromEuler(e.set(tilt, yaw, tilt * 0.6)), size.setScalar(s));
    h.add(piece, m, warm(kind, 0.9 + r() * 0.2), palm ? (v, green) => Math.max(0, v / 4.2) ** 2 * (green ? 0.34 : 0.2) : grass ? (v) => v * 0.12 : kind.startsWith('flag') ? (v, _g) => (v > 2.4 ? 0.08 : 0) : undefined);
  };
  for (const o of isle.props) {
    const x = isle.x + o.x, z = isle.z + o.z, y = groundHeight(x, z);
    if (o.kind === 'fire') { fire(little, x, y, z, put); continue; }
    const sunk = o.kind === 'ship-wreck' ? 0.4 : o.kind.startsWith('rocks') ? 0.35 : 0.06;
    put(o.size < 1 || o.kind.startsWith('crate') ? little : big, o.kind, x, y - sunk * o.size, z, o.yaw, o.size, o.kind === 'ship-wreck' ? 0.12 : o.kind.startsWith('boat') ? 0.08 : 0);
  }
  // Grass in drifts, and loose stones on the beach.
  for (let i = 0; i < 260; i++) {
    const g = r() * 6.283, far = isle.r * Math.sqrt(r()) * 0.97, x = isle.x + Math.sin(g) * far, z = isle.z + Math.cos(g) * far, s = inland(isle, x, z), bare = isle.flats.some((f) => Math.hypot(x - isle.x - f.x, z - isle.z - f.z) < f.r + 0.6) || (Math.abs(z - isle.z) < 2.6 && (x - isle.x) * isle.side > 0);
    if (bare || s < 1.5 || BASKETS.some((b) => Math.hypot(b.x - x, b.z - z) < 1.2)) continue;
    if (s > 9 && isle.bleak) { if (r() < 0.25) put(little, 'rocks-sand-c', x, groundHeight(x, z) - 0.12, z, r() * 6.28, 0.14 + r() * 0.3); }
    else if (s > 9) put(little, r() < 0.4 ? 'grass-plant' : 'grass', x, groundHeight(x, z) - 0.04, z, r() * 6.28, 0.9 + r() * 1.1);
    else if (r() < 0.12) put(little, 'rocks-sand-c', x, groundHeight(x, z) - 0.12, z, r() * 6.28, 0.12 + r() * 0.16);
  }
}
/** A ring of stones and a few charred logs. */
function fire(h: Heap, x: number, y: number, z: number, put: (h: Heap, kind: string, x: number, y: number, z: number, yaw: number, s: number, tilt?: number) => void): void {
  for (let i = 0; i < 8; i++) { const g = i * 0.785; put(h, 'rocks-sand-c', x + Math.sin(g) * 0.6, y - 0.1, z + Math.cos(g) * 0.6, i, 0.13); }
  const b = new Builder();
  b.color(0x2c211b); for (let i = 0; i < 4; i++) { const g = i * 1.6 + 0.3; b.bar([Math.sin(g) * 0.42, 0.06, Math.cos(g) * 0.42], [-Math.sin(g) * 0.1, 0.36, -Math.cos(g) * 0.1], 0.065, 0.05, 6); }
  const g = b.build(), a = (k: string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
  h.add({ pos: a('position'), nor: a('normal'), col: a('color') }, new THREE.Matrix4().makeTranslation(x, y, z), (cr, cg, cb, _y, out) => { out[0] = cr; out[1] = cg; out[2] = cb; });
}

/** Planks on posts, with rope between the bollards. Made from the same boxes you stand on. */
function pier(isle: Island, lamps: Lamp[]): THREE.BufferGeometry {
  const b = new Builder(), r = rng(isle.id + 90), OAK = 0xb98350, PINE = 0xcf9f66;
  isle.boxes.forEach((k) => {
    const along = k.x1 - k.x0 > k.z1 - k.z0, long = along ? k.x1 - k.x0 : k.z1 - k.z0, wide = along ? k.z1 - k.z0 : k.x1 - k.x0, n = Math.round(long / 0.36), cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2;
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) / n * long - long / 2, w = long / n - 0.035, slip = (r() - 0.5) * 0.12, over = 0.16;
      b.color(r() < 0.5 ? OAK : PINE, 0.82 + r() * 0.3);
      if (along) b.boxAt(w, 0.09, wide + over, cx + o, k.top - 0.045, cz + slip, 0, 0.015); else b.boxAt(wide + over, 0.09, w, cx + slip, k.top - 0.045, cz + o, 0, 0.015);
    }
    b.color(0x7d4f2c);
    for (const s of [1, -1]) if (along) b.boxAt(long, 0.2, 0.16, cx, k.top - 0.2, cz + s * (wide / 2 - 0.2)); else b.boxAt(0.16, 0.2, long, cx + s * (wide / 2 - 0.2), k.top - 0.2, cz);
  });
  isle.piers.posts.forEach((p, i) => {
    const deep = Math.max(-9, groundHeight(p.x, p.z)) - 0.6, quay = Math.abs(p.x - isle.quay.x) < 0.5, top = PIER.top + (quay ? 0.62 : i % 2 ? 0.5 : 0.42);
    b.color(0x8a5a34, 0.85 + r() * 0.25); b.bar([p.x, deep, p.z], [p.x, top, p.z], 0.17, 0.15, 8);
    b.color(0xd8b071); b.disc([p.x, top + 0.005, p.z], [0, 1, 0], 0, 0.15, 8);
    // Weed and wet at the waterline.
    b.color(0x3f4a34); b.bar([p.x, -0.9, p.z], [p.x, 0.25, p.z], 0.185, 0.178, 8, false);
    if (quay) { b.color(0xc9a86a); for (const y of [0.28, 0.35, 0.42]) b.bar([p.x, PIER.top + y - 0.03, p.z], [p.x, PIER.top + y + 0.03, p.z], 0.2, 0.2, 8, false); }
  });
  for (const l of lamps) if (!l.fire && !l.hung) {
    lantern(b, b, l.x, l.y - 0.36, l.z);
  }
  // Slack rope along the inland edges of the walkway.
  b.color(0xc9a86a);
  const w = isle.boxes[0];
  for (const z of [w.z0 + 0.05, w.z1 - 0.05]) {
    const xs = isle.piers.posts.filter((p) => Math.abs(p.z - z) < 0.2).map((p) => p.x).sort((x, y) => x - y);
    for (let i = 0; i + 1 < xs.length; i++) b.path(Array.from({ length: 7 }, (_, k): [number, number, number] => { const t = k / 6; return [lerp(xs[i], xs[i + 1], t), PIER.top + 0.36 - Math.sin(t * Math.PI) * 0.17, z]; }), 0.03);
  }
  return b.build();
}
