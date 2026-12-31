import * as THREE from 'three';
import { BODIES, DRAWN, FRAME, foeOf, onDeck, onFoe, LOOT, LOOT_SLOTS, PIT, clamp, digSite, groundHeight, rng, type Loot, type Sea } from '@dreadmates/shared';
import { coinGeometry } from './coin.ts';
import { Builder } from './build.ts';
import type { Env } from './env.ts';
import type { Kit } from './kit.ts';
import { barrel, itemMaterial, planks, powderKeg } from './models/index.ts';
import { pearls, relic, rum, silver, spice, opal } from './riches.ts';
import { woodTextures } from './textures.ts';
import { submerge } from './water.ts';

/** How much larger the rim round a thing is than the thing, about its middle. */
const RIM = new THREE.Matrix4().makeTranslation(0, -0.03, 0).multiply(new THREE.Matrix4().makeScale(1.09, 1.09, 1.09));
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0), COINS = 44, GULLS = 5;
/** Size of a small chest beside the great one. */
const SMALL = 0.68;
/** How high above our own feet a thing is held: its top and our knuckles just show at the foot of the picture, whatever its size, and the horizon stays clear. */
const NEAR: Record<number, number> = { [LOOT.CHEST]: 0.6, [LOOT.COFFER]: 0.62, [LOOT.HOARD]: 0.52, [LOOT.PLANKS]: 0.78, [LOOT.BARREL]: 0.46, [LOOT.POWDER]: 0.46, [LOOT.RUM]: 0.6, [LOOT.SPICE]: 0.62, [LOOT.SILVER]: 0.66, [LOOT.PEARLS]: 0.68, [LOOT.RELIC]: 0.62, [LOOT.OPAL]: 0.6 };
/** The great chest is held a hand to the right, or the health bar would lie over our left hand. */
const ASIDE: Record<number, number> = { [LOOT.CHEST]: -0.13 };
/** And in somebody else's arms: the same for all, but what is low is lifted until it lies in their hands. */
const FAR: Record<number, number> = { [LOOT.PLANKS]: 0.88, [LOOT.SILVER]: 0.86, [LOOT.PEARLS]: 0.82, [LOOT.RUM]: 0.7, [LOOT.SPICE]: 0.72, [LOOT.RELIC]: 0.72, [LOOT.OPAL]: 0.72, [LOOT.COFFER]: 0.7 };
/** Seconds a find takes to come up out of the pit. */
const RISE = 0.75;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), lift = new THREE.Vector3();

/** The two ends that close the arch of a lid, `x` out from the middle. */
function gable(b: Builder, x: number, y: number, rise: number, deep: number, hex: number): void {
  const at = (i: number): [number, number] => { const g = (i / 8 - 0.5) * Math.PI; return [y + Math.cos(g) * rise, Math.sin(g) * deep]; };
  b.color(hex); for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const [y0, z0] = at(i), [y1, z1] = at(i + 1); b.quad([s * x, y, z0], [s * x, y, z1], [s * x, y1, z1], [s * x, y0, z0], [s, 0, 0]); }
}
/** A bail on each side high up under the lid, where a bearer sees his own knuckles. `z` is half its length. */
function handles(b: Builder, x: number, y: number, z: number, hex: number): void {
  b.color(hex); for (const s of [1, -1]) { b.path([[s * (x - 0.01), y - 0.03, -z], [s * (x + 0.07), y, -z - 0.004], [s * (x + 0.105), y, -z + 0.04], [s * (x + 0.105), y, z - 0.04], [s * (x + 0.07), y, z + 0.004], [s * (x - 0.01), y - 0.03, z]], 0.017, 6); for (const e of [1, -1]) b.boxAt(0.02, 0.075, 0.06, s * (x + 0.012), y - 0.03, e * z, 0, 0.006); }
}
/** The full chest: planks, iron bands with rivets, a domed lid held ajar by the gold inside it, or `shut` to be carried. 0.95 m wide. */
export function chest(wood: Builder, metal: Builder, shut = false): void {
  const W = 0.94, D = 0.6, H = 0.4;
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { wood.color(0x84603c, 0.9 + (i % 2) * 0.16); wood.boxAt(W, H / 3 - 0.008, 0.05, 0, 0.03 + (i + 0.5) * H / 3, s * (D / 2 - 0.025), 0, 0.012); }
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { wood.color(0x755234, 0.95 + (i % 2) * 0.12); wood.boxAt(0.05, H / 3 - 0.008, D - 0.1, s * (W / 2 - 0.025), 0.03 + (i + 0.5) * H / 3, 0, 0, 0.012); }
  wood.color(0x5d3419); wood.boxAt(W - 0.04, 0.05, D - 0.04, 0, 0.04, 0);
  // Lid: seven staves in an arc, hinged at the back and tipped open a little.
  const tip = shut ? 0 : 0.3, hinge = new THREE.Vector3(0, H + 0.03, -D / 2), n = 7, turn = new THREE.Matrix4().makeRotationX(-tip).setPosition(hinge);
  const lid = (y: number, z: number, roll: number) => new THREE.Matrix4().makeRotationX(roll).setPosition(0, y, z + D / 2).premultiply(turn);
  for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n - 0.5) * Math.PI * 0.92, rr = D / 2 - 0.02; wood.color(0x8f6a42, 0.88 + (i % 2) * 0.18); wood.box(W, 0.045, 0.145, lid(Math.cos(g) * rr * 0.72, Math.sin(g) * rr, g), 0.012); }
  // Iron.
  metal.color(0x4a4d55);
  for (const x of [-0.31, 0.31]) {
    for (const s of [1, -1]) metal.boxAt(0.085, H + 0.02, 0.02, x, H / 2 + 0.02, s * (D / 2 + 0.004));
    for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n - 0.5) * Math.PI * 0.92, rr = D / 2 + 0.01, o = lid(Math.cos(g) * rr * 0.75, Math.sin(g) * rr, g); o.multiply(new THREE.Matrix4().makeTranslation(x, 0, 0)); metal.box(0.085, 0.022, 0.15, o, 0.004); }
    metal.color(0x858992); for (const y of [0.09, 0.32]) metal.ball([x, y, D / 2 + 0.017], 0.018, 0.018, 0.014, 6, 4); metal.color(0x4a4d55);
  }
  for (const s of [1, -1]) for (const x of [1, -1]) metal.boxAt(0.07, H + 0.02, 0.07, x * (W / 2 - 0.02), H / 2 + 0.02, s * (D / 2 - 0.02));
  metal.color(0xe0a43a); metal.boxAt(0.17, 0.17, 0.035, 0, H - 0.03, D / 2 + 0.02, 0, 0.015); metal.color(0x2b1c10); metal.boxAt(0.03, 0.07, 0.01, 0, H - 0.05, D / 2 + 0.04);
  handles(metal, W / 2, 0.36, 0.2, 0x5a5e66);
  if (shut) return gable(wood, W / 2 - 0.03, H + 0.01, 0.22, D / 2 - 0.03, 0x755234);
  // Gold, heaped to the brim.
  const r = rng(3);
  metal.color(0xe8a72e); metal.ball([0, H - 0.05, 0.02], W / 2 - 0.07, 0.13, D / 2 - 0.07, 12, 5, 0, 0.5);
  for (let i = 0; i < 46; i++) {
    const x = (r() - 0.5) * (W - 0.2), z = (r() - 0.45) * (D - 0.18), y = H + 0.06 * (1 - (x / 0.42) ** 2) + r() * 0.03, a: [number, number, number] = [(r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9];
    metal.color(r() < 0.5 ? 0xffc94d : 0xf0b035, 0.9 + r() * 0.3); metal.disc([x, y, z], a, 0, 0.045, 7);
  }
  metal.color(0xd3352c); metal.ball([0.2, H + 0.06, 0.13], 0.045, 0.04, 0.045, 6, 4); metal.color(0x2f9f8f); metal.ball([-0.17, H + 0.07, 0.15], 0.04, 0.035, 0.04, 6, 4);
}
/** The hoard: an iron-bound sea chest, burst open by what is in it, with a crown on top. Half as big again as an ordinary one. `shut`, it can be carried and seen over. */
export function hoard(wood: Builder, metal: Builder, shut = false): void {
  const W = 1.3, D = 0.86, H = 0.52, r = rng(31);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { wood.color(0x4a2c26, 0.9 + (i % 2) * 0.25); wood.boxAt(W, H / 3 - 0.01, 0.06, 0, 0.04 + (i + 0.5) * H / 3, s * (D / 2 - 0.03), 0, 0.012); wood.boxAt(0.06, H / 3 - 0.01, D - 0.12, s * (W / 2 - 0.03), 0.04 + (i + 0.5) * H / 3, 0, 0, 0.012); }
  handles(metal, W / 2, 0.45, 0.24, 0x4c4f58);
  if (shut) return hoardLid(wood, metal, W, D, H);
  // Lid thrown back.
  const lid = new THREE.Matrix4().makeRotationX(-1.25).setPosition(0, H + 0.1, -D / 2 - 0.02);
  for (let i = 0; i < 4; i++) { wood.color(0x573229, 0.9 + (i % 2) * 0.2); wood.box(W, 0.06, D / 4 - 0.01, new THREE.Matrix4().makeTranslation(0, 0.05 * Math.sin((i + 0.5) / 4 * Math.PI), (i + 0.5) * D / 4).premultiply(lid), 0.012); }
  metal.color(0x2f3138);
  for (const x of [-0.46, 0, 0.46]) { for (const s of [1, -1]) metal.boxAt(0.09, H + 0.03, 0.025, x, H / 2 + 0.03, s * (D / 2 + 0.008)); metal.box(0.09, 0.03, D, new THREE.Matrix4().makeTranslation(x, 0.09, D / 2).premultiply(lid), 0.004); }
  for (const s of [1, -1]) for (const x of [1, -1]) metal.boxAt(0.1, H + 0.04, 0.1, x * (W / 2 - 0.03), H / 2 + 0.02, s * (D / 2 - 0.03));
  metal.color(0xe8a72e); metal.ball([0, H - 0.08, 0.03], W / 2 - 0.08, 0.34, D / 2 - 0.08, 12, 5, 0, 0.5);
  for (let i = 0; i < 60; i++) {
    const spill = i > 46, g = r() * 6.28, k = Math.sqrt(r()), x = spill ? (r() - 0.5) * 1.5 : Math.cos(g) * k * (W / 2 - 0.1), z = spill ? D / 2 + 0.08 + r() * 0.35 : Math.sin(g) * k * (D / 2 - 0.1), y = spill ? 0.02 + r() * 0.02 : H - 0.06 + 0.34 * Math.sqrt(Math.max(0, 1 - k * k)), a: [number, number, number] = [(r() - 0.5) * (spill ? 0.3 : 1.1), 1, (r() - 0.5) * (spill ? 0.3 : 1.1)];
    metal.color(r() < 0.5 ? 0xffc94d : 0xf0b035, 0.9 + r() * 0.35); metal.disc([x, y, z], a, 0, 0.055, 7);
  }
  for (const [x, y, z, c] of [[0.36, H + 0.14, 0.2, 0xd3352c], [-0.4, H + 0.12, 0.16, 0x2f9f8f], [-0.12, H + 0.21, 0.3, 0x7a3fc0], [0.5, H + 0.04, -0.05, 0x2f9f8f]]) { metal.color(c); metal.ball([x, y, z], 0.07, 0.06, 0.07, 6, 4); }
  // The crown.
  metal.color(0xffd257); metal.bar([0.04, H + 0.25, 0], [0.05, H + 0.35, 0.01], 0.19, 0.2, 10, false);
  for (let i = 0; i < 7; i++) { const g = i / 7 * 6.283, c = Math.cos(g) * 0.195, s = Math.sin(g) * 0.195; metal.color(0xffd257); metal.bar([0.05 + c, H + 0.34, 0.01 + s], [0.05 + c * 1.12, H + 0.49, 0.01 + s * 1.12], 0.045, 0.006, 4); if (i % 2) { metal.color(0xd3352c); metal.ball([0.05 + c * 1.04, H + 0.31, 0.01 + s * 1.04], 0.032, 0.032, 0.032, 5, 3); } }
}
/** The hoard's lid brought down: a low arch of staves with its three bands, corners and hasp. */
function hoardLid(wood: Builder, metal: Builder, W: number, D: number, H: number): void {
  const n = 7, rise = 0.16, stave = (i: number, out: number): THREE.Matrix4 => { const g = ((i + 0.5) / n - 0.5) * Math.PI * 0.94, s = Math.sin(g), c = Math.cos(g); return new THREE.Matrix4().makeRotationX(Math.atan2(rise * s, (D / 2) * c)).setPosition(0, H + 0.05 + c * (rise + out), s * (D / 2 - 0.03 + out)); };
  wood.color(0x4a2c26); wood.boxAt(W, 0.07, D, 0, H + 0.045, 0, 0, 0.012);
  gable(wood, W / 2 - 0.04, H + 0.04, rise + 0.01, D / 2 - 0.04, 0x4a2c26);
  for (let i = 0; i < n; i++) { wood.color(0x573229, 0.9 + (i % 2) * 0.22); wood.box(W, 0.05, 0.185, stave(i, 0), 0.012); }
  metal.color(0x2f3138);
  for (const x of [-0.46, 0, 0.46]) { for (let i = 0; i < n; i++) metal.box(0.09, 0.024, 0.2, stave(i, 0.034).multiply(new THREE.Matrix4().makeTranslation(x, 0, 0)), 0.004); for (const s of [1, -1]) metal.boxAt(0.09, H + 0.1, 0.025, x, H / 2 + 0.05, s * (D / 2 + 0.008)); }
  for (const s of [1, -1]) for (const x of [1, -1]) metal.boxAt(0.1, H + 0.1, 0.1, x * (W / 2 - 0.03), H / 2 + 0.05, s * (D / 2 - 0.03));
  metal.color(0xe0a43a); metal.boxAt(0.2, 0.2, 0.04, 0, H, D / 2 + 0.03, 0, 0.015); metal.color(0x1c1410); metal.boxAt(0.035, 0.08, 0.012, 0, H - 0.02, D / 2 + 0.052);
}
/** A half barrel of fruit. Afloat or ashore, you can tell what it is by the colours. */
function basket(b: Builder): void {
  for (let i = 0; i < 12; i++) { const g = i / 12 * 6.283, c = Math.cos(g), s = Math.sin(g); b.color(0xa06a3a, 0.85 + (i % 3) * 0.12); b.quad([c * 0.27, 0, s * 0.27], [Math.cos(g + 0.5) * 0.27, 0, Math.sin(g + 0.5) * 0.27], [Math.cos(g + 0.5) * 0.36, 0.4, Math.sin(g + 0.5) * 0.36], [c * 0.36, 0.4, s * 0.36], [c, 0, s]); }
  b.color(0x4a4d55); b.bar([0, 0.09, 0], [0, 0.14, 0], 0.303, 0.314, 12, false); b.bar([0, 0.3, 0], [0, 0.35, 0], 0.35, 0.361, 12, false);
  b.color(0x5b3a20); b.disc([0, 0.32, 0], [0, 1, 0], 0, 0.34, 12);
  const r = rng(12), hues = [0xffa62b, 0xf2542d, 0xffd23f, 0x8cb83a, 0xff8b3d];
  for (let i = 0; i < 15; i++) { const g = i * 2.4, f = 0.27 * Math.sqrt(i / 15); b.color(hues[i % 5]); b.ball([Math.cos(g) * f, 0.4 + (1 - f / 0.27) * 0.1 + r() * 0.03, Math.sin(g) * f], 0.092, 0.088, 0.092, 7, 5); }
  b.color(0x4f8f2f); for (let i = 0; i < 4; i++) { const g = i * 1.7; b.bar([Math.cos(g) * 0.08, 0.5, Math.sin(g) * 0.08], [Math.cos(g) * 0.24, 0.63, Math.sin(g) * 0.24], 0.035, 0.006, 4); }
}

/** Where something lies in our own arms, in the world: low and well forward, so we see where we are going. */
export function inArms(kind: number, body: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  return out.compose(at.copy(body.position).add(lift.set(ASIDE[kind] ?? 0, NEAR[kind] ?? 0.36, 1.02).applyQuaternion(body.quaternion)), body.quaternion, size.setScalar(1));
}

/** Everything drawn with the same shapes, and how many there are this frame. */
interface Stack { meshes: THREE.InstancedMesh[]; n: number }
export interface Holder { group: THREE.Object3D; mine: boolean; /** The camera is inside them, so neither they nor their load are drawn. */ within: boolean }

/** What of a broken ship's cargo is worth pointing out, the best first. */
const PRIZES: readonly number[] = [LOOT.HOARD, LOOT.CHEST, LOOT.OPAL, LOOT.COFFER, LOOT.RELIC, LOOT.SILVER, LOOT.PEARLS];
/** Draws everything that can be carried, and the marks that show where to look for it. All pooled: nothing is made while playing. */
export class LootView {
  readonly group = new THREE.Group();
  private stacks: Stack[] = []; private stackOf: Record<number, Stack> = {}; private shutOf: Record<number, Stack> = {};
  private mark: THREE.Mesh; private hole: THREE.Mesh; private marked = -1; private pit = digSite(0);
  private coins: THREE.InstancedMesh; private coin = Array.from({ length: COINS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 })); private flying = 0;
  private gulls: THREE.InstancedMesh; private gullAt = new THREE.Vector3(NaN); private wing = { value: 0 };
  /** The piece a mate would be sent for, by its slot, or -1: it is drawn with a bright rim. */
  lit = -1;
  private rim: THREE.Mesh;
  /** How far off things can be seen, and how dark it is. */
  sight = 1e3; dark = 0;
  /** And how far off things afloat are worth drawing: further through the spyglass. */
  far: number = DRAWN.afloat;
  /** How high above where it will lie a sinking thing still is, or -1 for one that is not in the depths. A new one falls from the surface. */
  private fall = new Float32Array(LOOT_SLOTS).fill(-1); private begun = false;
  /** Where a sunk chest lies, or undefined. */
  sunk: Loot | undefined;

  constructor(env: Env, kit: Kit) {
    const tex = woodTextures();
    const wood = submerge(new THREE.MeshStandardMaterial({ ...tex, vertexColors: true, roughness: 0.8, normalScale: new THREE.Vector2(0.6, 0.6) }), env);
    const metal = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.45, emissive: 0x3a2205, emissiveIntensity: 0.5 }), env), soft = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), env);
    // The models' own wood and metal, which must also look right half under water.
    const item = submerge(itemMaterial().clone(), env);
    const many = (shape: Builder | THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = true): THREE.InstancedMesh => {
      const o = new THREE.InstancedMesh(shape instanceof Builder ? shape.build() : shape, mat, n);
      for (let i = 0; i < n; i++) o.setMatrixAt(i, NOWHERE);
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true;
      this.group.add(o);
      return o;
    };
    const cw = new Builder(), cm = new Builder(), bk = new Builder(), hw = new Builder(), hm = new Builder();
    chest(cw, cm); basket(bk); hoard(hw, hm);
    const chests = { meshes: [many(cw, wood, LOOT_SLOTS), many(cm, metal, LOOT_SLOTS)], n: 0 }, one = (g: Builder | THREE.BufferGeometry, mat: THREE.Material) => ({ meshes: [many(g, mat, LOOT_SLOTS)], n: 0 });
    // A small chest is the same chest, smaller, so both draw in one call.
    this.stacks = [chests, one(bk, soft), one(barrel(), item), one(powderKeg(), item), { meshes: [many(hw, wood, 1), many(hm, metal, 1)], n: 0 }, one(planks(), item)];
    // Shut while they are carried, or nobody could see over the lid.
    const sw = new Builder(), sm = new Builder(), tw = new Builder(), tm = new Builder();
    chest(sw, sm, true); hoard(tw, tm, true);
    const shut = { meshes: [many(sw, wood, BODIES), many(sm, metal, BODIES)], n: 0 }, shutHoard = { meshes: [many(tw, wood, 1), many(tm, metal, 1)], n: 0 };
    this.stacks.push(shut, shutHoard);
    this.shutOf = { [LOOT.CHEST]: shut, [LOOT.COFFER]: shut, [LOOT.HOARD]: shutHoard };
    const made = (draw: (b: Builder) => void, mat: THREE.Material): Stack => { const b = new Builder(); draw(b); const s = one(b, mat); this.stacks.push(s); return s; };
    // Bright enough to catch the eye from across a beach.
    const shine = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.35, emissive: 0x20262a, emissiveIntensity: 0.6 }), env);
    // Lit from within, by day and by night.
    const ember = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.1, emissive: 0xc8420a, emissiveIntensity: 0.9 }), env);
    this.stackOf = { [LOOT.CHEST]: chests, [LOOT.COFFER]: chests, [LOOT.FRUIT]: this.stacks[1], [LOOT.BARREL]: this.stacks[2], [LOOT.POWDER]: this.stacks[3], [LOOT.HOARD]: this.stacks[4], [LOOT.PLANKS]: this.stacks[5],
      [LOOT.RUM]: made(rum, soft), [LOOT.SPICE]: made(spice, soft), [LOOT.SILVER]: made(silver, shine), [LOOT.PEARLS]: made(pearls, shine), [LOOT.RELIC]: made(relic, metal), [LOOT.OPAL]: made(opal, ember) };

    // X marks the spot: two strokes of red paint that follow the ground.
    const g = new THREE.PlaneGeometry(1, 1, 12, 5);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2 * 3), 3));
    const uv = g.attributes.uv as THREE.BufferAttribute, n = uv.count, uvs = new Float32Array(n * 4), idx = [...g.index!.array], nor = new Float32Array(n * 6);
    for (let i = 0; i < n * 2; i++) { uvs[i * 2] = i >= n ? 1 - uv.getX(i % n) : uv.getX(i); uvs[i * 2 + 1] = uv.getY(i % n); nor[i * 3 + 1] = 1; }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex([...idx, ...idx.map((i) => i + n)]);
    this.mark = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc4231a, roughness: 0.9, transparent: true, alphaMap: strokes(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
    this.mark.receiveShadow = true; this.mark.frustumCulled = false; this.mark.renderOrder = 1;
    const h = kit.get('hole')!, hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(h.pos, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(h.nor, 3)); hg.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(h.col, (_, i) => { const k = i - i % 3, l = (h.col[k] + h.col[k + 1] + h.col[k + 2]) / 3; return (0.25 + l * 1.3) * [0.62, 0.44, 0.26][i % 3]; }), 3));
    this.hole = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    this.hole.receiveShadow = true;
    this.group.add(this.mark, this.hole);

    this.coins = new THREE.InstancedMesh(coinGeometry(), new THREE.MeshStandardMaterial({ color: 0xffc23c, vertexColors: true, roughness: 0.3, metalness: 0.6, emissive: 0x8a5200, emissiveIntensity: 0.35 }), COINS);
    for (let i = 0; i < COINS; i++) this.coins.setMatrixAt(i, NOWHERE);
    this.coins.frustumCulled = false;
    this.gulls = this.birds();
    // The same shape a little larger, only its far side drawn, so that a rim of it shows round the thing itself.
    this.rim = new THREE.Mesh(this.stacks[2].meshes[0].geometry, new THREE.MeshBasicMaterial({ color: 0xffd98a, side: THREE.BackSide, fog: false }));
    this.rim.matrixAutoUpdate = false; this.rim.visible = false; this.rim.frustumCulled = false;
    this.group.add(this.coins, this.gulls, this.rim);
  }

  private birds(): THREE.InstancedMesh {
    const b = new Builder();
    b.color(0xf4efe2); b.ball([0, 0, 0], 0.11, 0.1, 0.3, 7, 5); b.ball([0, 0.06, 0.28], 0.075, 0.075, 0.09, 6, 4);
    b.color(0xf0a030); b.bar([0, 0.05, 0.35], [0, 0.03, 0.47], 0.025, 0.006, 4);
    for (const s of [1, -1]) {
      b.color(0xf4efe2); b.quad([s * 0.06, 0.04, 0.14], [s * 0.06, 0.04, -0.14], [s * 0.55, 0.08, -0.12], [s * 0.55, 0.08, 0.13], [0, 1, 0]);
      b.color(0xa9b0b5); b.quad([s * 0.55, 0.08, 0.13], [s * 0.55, 0.08, -0.12], [s * 1.02, 0.02, -0.2], [s * 1, 0.02, -0.08], [0, 1, 0]);
    }
    b.color(0xd9d5ca); b.quad([-0.05, 0.02, -0.24], [0.05, 0.02, -0.24], [0.13, 0.02, -0.46], [-0.13, 0.02, -0.46], [0, 1, 0]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWing = this.wing;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWing;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat out1 = max(0.0, abs(position.x) - 0.06); transformed.y += out1 * sin(uWing + float(gl_InstanceID) * 1.7) * 0.55 * smoothstep(-0.3, 0.5, sin(uWing * 0.13 + float(gl_InstanceID)));');
    };
    const o = new THREE.InstancedMesh(b.build(), mat, GULLS);
    o.frustumCulled = false;
    return o;
  }

  /** Seconds since each find in the pit came up, and what it was before, to know when one does. */
  private rise = new Float32Array(PIT).fill(9); private hid: boolean[] = Array(PIT).fill(false);
  /** A find has broken the surface here. */
  onFind: (x: number, y: number, z: number) => void = () => {};
  /** A keg's fuse is burning here. */
  onSpark: (x: number, y: number, z: number) => void = () => {};
  /** Where a find is drawn as it heaves up out of the pit and tumbles to where it will lie. */
  private heave(a: Loot, i: number, site: { x: number; z: number }, big: number): void {
    const t = this.rise[i] / RISE, k = t * t * (3 - 2 * t), y0 = groundHeight(site.x, site.z) - 0.7, hop = Math.sin(Math.PI * Math.min(1, t * 1.08)) * 1.15;
    m.compose(at.set(site.x + (a.x - site.x) * k, y0 + (a.y - y0) * k + Math.max(0, hop), site.z + (a.z - site.z) * k), q.setFromEuler(e.set((1 - k) * 0.5, a.yaw + (1 - k) * 2.6, Math.sin(t * 9) * (1 - t) * 0.3)), size.setScalar(big));
  }

  /** Coins leap up from the trader's counter, or a chest. */
  burst(x: number, y: number, z: number, n = COINS): void {
    const r = Math.random;
    for (const c of this.coin.slice(0, n)) Object.assign(c, { life: 1.3 + r() * 0.7, x, y, z, vx: (r() - 0.5) * 3.4, vy: 3.2 + r() * 3.6, vz: (r() - 0.5) * 3.4, spin: r() * 18 });
    this.flying = 2.2;
  }

  /** Seconds until each comes down out of the air, how long that takes, and from where: the cargo of a ship the tornado has broken. */
  private falls = new Float32Array(LOOT_SLOTS); private takes = new Float32Array(LOOT_SLOTS).fill(1); private broke = { x: 0, y: 0, z: 0 };
  /** The best of it, which is what they will swim for: it falls last, turning slowly, glinting, and larger than life until it is nearly down. */
  private prize = new Uint8Array(LOOT_SLOTS);
  /** Gives the best of it, as places in the loot. */
  rain(m: { x: number; y: number; z: number; fell: number[] }, loot: ArrayLike<Loot>): number[] {
    this.broke = { x: m.x, y: m.y, z: m.z }; this.prize.fill(0);
    const best = m.fell.filter((i) => PRIZES.includes(loot[i]?.kind)).sort((a, b) => PRIZES.indexOf(loot[a].kind) - PRIZES.indexOf(loot[b].kind)).slice(0, 3);
    m.fell.forEach((i, n) => { this.falls[i] = this.takes[i] = 2.4 + (n % 9) * 0.32; });
    best.forEach((i, n) => { this.prize[i] = 1; this.falls[i] = this.takes[i] = 4.6 + n * 0.7; });
    return best;
  }
  /** Something of worth is falling here, and catches the light. */
  onGlint: (x: number, y: number, z: number) => void = () => {};
  /** Something heavy has struck the sea. */
  onSplash: (x: number, y: number, z: number) => void = () => {};
  /** `holders` are the crew by slot. `ship` places what lies on our own deck, and `hers` what lies in a raider, unless nobody could see it. */
  update(loot: ArrayLike<Loot>, site: number, holders: Holder[], ship: THREE.Matrix4, hers: (id: number, y: number) => THREE.Matrix4 | undefined, sea: Sea, eye: THREE.Vector3, close: boolean, bubble: (x: number, y: number, z: number) => void, dt: number): void {
    for (const k of this.stacks) k.n = 0;
    this.rim.visible = false;
    if (this.marked !== site) this.pit = digSite(site);
    const s = this.pit;
    for (let i = 0; i < PIT; i++) {
      const a = loot[i], deep = a.deep && a.frame === FRAME.LAND;
      this.rise[i] += dt;
      if (this.hid[i] && !deep && a.frame === FRAME.LAND && !a.by && Math.hypot(a.x - s.x, a.z - s.z) < 3) {
        this.rise[i] = 0;
        this.onFind(s.x, a.y, s.z);
        if (a.kind === LOOT.CHEST || a.kind === LOOT.COFFER) this.burst(s.x, a.y + 0.3, s.z, a.kind === LOOT.CHEST ? COINS : 12);
      }
      this.hid[i] = deep;
    }
    this.sunk = undefined;
    for (let i = 0; i < loot.length; i++) {
      const a = loot[i], k = (a.by ? this.shutOf[a.kind] : undefined) ?? this.stackOf[a.kind];
      if (!k || a.by || !a.deep || a.frame !== FRAME.WATER) this.fall[i] = -1;
      if (!k) continue;
      if (!a.by && !onDeck(a.frame) && !(a.deep && a.frame === FRAME.WATER) && Math.hypot(a.x - eye.x, a.z - eye.z) > Math.min(this.sight, this.far)) continue;
      const big = a.kind === LOOT.COFFER ? SMALL : 1;
      if (this.falls[i] > 0) {
        this.falls[i] -= dt; this.fall[i] = -1;
        if (a.frame === FRAME.WATER && !a.by) {
          const u = Math.max(0, this.falls[i]) / this.takes[i], y = sea.height(a.x, a.z), b = this.broke, rich = this.prize[i], turn = rich ? 0.45 : 1;
          if (this.falls[i] <= 0) this.onSplash(a.x, y, a.z);
          m.compose(at.set(a.x + (b.x - a.x) * u, y + (b.y - y) * u + (rich ? 60 : 34) * u * (1 - u), a.z + (b.z - a.z) * u), q.setFromEuler(e.set(u * 9 * turn, a.yaw + u * 7 * turn, u * 5 * turn)), size.setScalar(big * (rich ? 1 + 1.7 * Math.min(1, u * 4) : 1)));
          if (rich && Math.random() < dt * 30) this.onGlint(at.x, at.y, at.z);
          for (const o of k.meshes) o.setMatrixAt(k.n, m);
          k.n++;
          continue;
        }
        this.falls[i] = 0;
      }
      if (a.by) {
        const h = holders[a.by - 1];
        if (h.within) continue;
        // Held low and well forward in your own hands, so you see where you are going.
        const near = h.mine && close;
        if (near) inArms(a.kind, h.group, m).scale(size.setScalar(big));
        else { lift.set(0, FAR[a.kind] ?? 0.62, a.kind === LOOT.CHEST || a.kind === LOOT.HOARD ? 0.56 : 0.5).applyQuaternion(h.group.quaternion); m.compose(at.copy(h.group.position).add(lift), h.group.quaternion, size.setScalar(big)); }
      } else if (a.frame === FRAME.SHIP) { m.compose(at.set(a.x, a.y, a.z), q.setFromEuler(e.set(0, a.yaw, 0)), size.setScalar(big)); m.premultiply(ship); }
      else if (onFoe(a.frame)) { const on = hers(foeOf(a.frame), a.y); if (!on) continue; m.compose(at.set(a.x, a.y, a.z), q.setFromEuler(e.set(0, a.yaw, 0)), size.setScalar(big)); m.premultiply(on); }
      else if (a.frame === FRAME.LAND) {
        if (a.deep && a.work <= 0.02) continue;
        if (i < PIT && this.rise[i] < RISE) this.heave(a, i, s, big);
        else m.compose(at.set(a.x, a.y - (a.deep ? 0.85 * (1 - a.work) : 0), a.z), q.setFromEuler(e.set(a.deep ? 0.25 : 0, a.yaw, 0)), size.setScalar(big));
      } else if (a.deep) {
        // Bubbles over every sunk chest. The gulls prefer the great one, then whatever lies nearest to you: that is how a wreck is found.
        const far = Math.hypot(a.x - eye.x, a.z - eye.z), best = this.sunk;
        if (a.kind === LOOT.CHEST || (far < 260 && (!best || (best.kind !== LOOT.CHEST && far < Math.hypot(best.x - eye.x, best.z - eye.z))))) this.sunk = a;
        // Down it goes, turning over slowly, and lies at a slant in the sand.
        if (this.fall[i] < 0) this.fall[i] = this.begun ? Math.max(0, sea.height(a.x, a.z) - a.y) : 0;
        this.fall[i] = Math.max(0, this.fall[i] - dt * 3.2);
        const up = this.fall[i], k2 = Math.min(1, up / 2);
        if (far < 120 && Math.random() < dt * (up > 0 ? 24 : 9)) bubble(a.x + (Math.random() - 0.5) * 1.2, a.y + up + 0.4, a.z + (Math.random() - 0.5) * 1.2);
        if (far > Math.min(this.sight, 70)) continue;
        m.compose(at.set(a.x, a.y + up - 0.05, a.z), q.setFromEuler(e.set(0.16 + Math.sin(up * 0.7) * 0.5 * k2, a.yaw + up * 0.25, 0.12 + Math.cos(up * 0.55) * 0.4 * k2)), size.setScalar(big));
      }
      else {
        const y = sea.height(a.x, a.z), s = Math.sin(sea.t * 1.3 + i * 2), c = Math.cos(sea.t * 0.9 + i);
        m.compose(at.set(a.x, y - (a.kind === LOOT.PLANKS ? 0.07 : 0.26) + s * 0.04, a.z), q.setFromEuler(e.set(s * 0.16, a.yaw + sea.t * 0.05, c * 0.2)), size.setScalar(big));
      }
      if (a.kind === LOOT.POWDER && !a.deep && a.work > 0) { at.set(0, 0.92, 0).applyMatrix4(m); this.onSpark(at.x, at.y, at.z); }
      for (const o of k.meshes) o.setMatrixAt(k.n, m);
      k.n++;
      if (i === this.lit) { this.rim.visible = true; this.rim.geometry = k.meshes[0].geometry; this.rim.matrix.copy(m).multiply(RIM); this.rim.matrixWorldNeedsUpdate = true; }
    }
    this.begun = true;
    // Only the slots in use are drawn.
    for (const k of this.stacks) for (const o of k.meshes) { o.count = k.n; o.instanceMatrix.needsUpdate = true; o.visible = k.n > 0; }

    const c = loot[0], buried = c.kind === LOOT.CHEST && c.deep && c.frame === FRAME.LAND;
    if (this.marked !== site) { this.marked = site; this.stroke(s.x, s.z); this.hole.position.set(s.x, groundHeight(s.x, s.z) - 0.05, s.z); this.hole.scale.setScalar(0.72); }
    const near = Math.hypot(eye.x - s.x, eye.z - s.z) < Math.min(this.sight, 260);
    this.mark.visible = near && buried && c.work < 0.35;
    this.hole.visible = near && (!buried || c.work >= 0.35);

    // Gulls wheel above a sunk chest. Otherwise they keep to the nearest shore.
    this.fly(sea, eye, dt);

    if (this.flying > 0) {
      this.flying -= dt;
      this.coin.forEach((o, i) => {
        if (o.life <= 0) return;
        o.life -= dt; o.vy -= 11 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        const g = groundHeight(o.x, o.z) + 0.02;
        if (o.y < g) { o.y = g; o.vy *= -0.4; o.vx *= 0.6; o.vz *= 0.6; }
        this.coins.setMatrixAt(i, o.life <= 0 ? NOWHERE : m.compose(at.set(o.x, o.y, o.z), q.setFromEuler(e.set(o.spin * o.life, o.spin, 0)), size.setScalar(clamp(o.life * 4, 0, 1))));
      });
      this.coins.instanceMatrix.needsUpdate = true;
    }
    this.coins.visible = this.flying > 0;
  }
  private home = new THREE.Vector3();
  /** Where the gulls gather when there is nothing in the water to interest them. */
  roost(x: number, z: number): void { this.home.set(x, 0, z); }
  private fly(sea: Sea, eye: THREE.Vector3, dt: number): void {
    const to = this.sunk ? at.set(this.sunk.x, 0, this.sunk.z) : at.copy(this.home), t = sea.t;
    if (Number.isNaN(this.gullAt.x) || this.gullAt.distanceTo(to) > 250) this.gullAt.copy(to); else this.gullAt.lerp(to, 1 - Math.exp(-dt * 0.6));
    this.wing.value += dt * 8.5;
    // By dark they have gone to roost, unless something in the water keeps them up.
    const awake = this.sunk ? 1 : 1 - this.dark;
    this.gulls.visible = awake > 0.05 && Math.hypot(eye.x - this.gullAt.x, eye.z - this.gullAt.z) < Math.min(this.sight + 20, DRAWN.gulls);
    if (!this.gulls.visible) return;
    const wide = this.sunk ? 7 : 24, high = this.sunk ? 7 : 17;
    for (let i = 0; i < GULLS; i++) {
      const g = t * (0.5 - i * 0.04) * (i % 2 ? -1 : 1) * (this.sunk ? 1 : 0.5) + i * 1.3, r = wide * (0.7 + (i % 3) * 0.28), way = i % 2 ? -1 : 1;
      this.gulls.setMatrixAt(i, m.compose(at.set(this.gullAt.x + Math.sin(g) * r, high + i * 0.9 + Math.sin(t * 0.7 + i) * 0.8, this.gullAt.z + Math.cos(g) * r), q.setFromEuler(e.set(0, g + way * Math.PI / 2, -way * 0.35)), size.setScalar(1.15 * Math.min(1, awake * 1.6))));
    }
    this.gulls.instanceMatrix.needsUpdate = true;
  }
  private stroke(x: number, z: number): void {
    const p = this.mark.geometry.attributes.position as THREE.BufferAttribute, n = p.count / 2;
    for (let i = 0; i < p.count; i++) {
      const k = i % n, u = (k % 13) / 12 - 0.5, v = Math.floor(k / 13) / 5 - 0.5, g = i < n ? 0.75 : 2.3, lx = u * 2.7, lz = v * 0.55;
      const wx = x + Math.cos(g) * lx + Math.sin(g) * lz, wz = z - Math.sin(g) * lx + Math.cos(g) * lz;
      p.setXYZ(i, wx, groundHeight(wx, wz) + 0.05, wz);
    }
    p.needsUpdate = true;
  }
  all(): void { this.group.traverse((o) => { o.visible = true; }); }
}

/** A dry brush stroke, ragged at both ends. */
function strokes(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!, r = rng(8);
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 60; i++) { const y = 6 + r() * 52, edge = Math.abs(y - 32) * 0.7; g.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`; g.lineWidth = 2 + r() * 4; g.beginPath(); g.moveTo(4 + edge + r() * 22, y); g.lineTo(252 - edge - r() * 30, y + (r() - 0.5) * 4); g.stroke(); }
  return new THREE.CanvasTexture(c);
}
