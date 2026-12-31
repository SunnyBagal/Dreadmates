import * as THREE from 'three';
import { BLADE, CUT, FRAME, HAND, ITEM, STATION, isBucket, isClimbing, type Grip } from '@dreadmates/shared';
import { B, type Look } from './bones.ts';
import { Builder } from './build.ts';
import type { Env } from './env.ts';
import { mitt } from './models/hand.ts';
import { Fencer, layBlade, reachTo } from './fencer.ts';
import { BUILDS, LOOKS as NEW, NEWCOMERS, chest, crown, manner, pack } from './newcomers.ts';
import { submerge, surface } from './water.ts';

/** Joint positions in the standing pose, and each joint's parent. */
const JOINTS: [number, number, number, number][] = [
  [0, 0.7, 0, -1], [0, 0.78, 0, 0], [0, 1.2, 0, 1],
  [0.31, 1.13, 0, 1], [0.36, 0.86, 0, 3], [-0.31, 1.13, 0, 1], [-0.36, 0.86, 0, 5],
  [0.13, 0.68, 0, 0], [0.13, 0.37, 0, 7], [-0.13, 0.68, 0, 0], [-0.13, 0.37, 0, 9],
];

export const LOOKS: Look[] = [
  { skin: 0xd99a6c, coat: 0xa52e2b, trim: 0xe8b04a, legs: 0x2d3040, hair: 0x2a1a14, belly: 1 }, // Rook: long coat, wide hat
  { skin: 0x8d5534, coat: 0xe07b2a, trim: 0x3b2a22, legs: 0x5b4030, hair: 0xd8481f, belly: 0.95 }, // Ember: apron, goggles, wild hair
  { skin: 0xe3b189, coat: 0x1d8f8c, trim: 0xf0dfb8, legs: 0x20474f, hair: 0x18222c, belly: 0.88 }, // Nix: striped shirt, scarf
  { skin: 0xc98560, coat: 0x55713a, trim: 0xc79a5c, legs: 0x6d4a30, hair: 0xe6e0d2, belly: 1.28 }, // Tully: big belly, beard, cap
  { skin: 0xc9956e, coat: 0x2b2430, trim: 0x8f1f1c, legs: 0x241c1c, hair: 0x15100f, belly: 1.05 }, // The raiders' captain
  { skin: 0x9a6a4a, coat: 0x6e2a26, trim: 0x2a2220, legs: 0x2e2826, hair: 0x201612, belly: 1.1 }, // A raider gunner
  { skin: 0xb9794f, coat: 0x2f5f8a, trim: 0xe9d3a4, legs: 0x3b3026, hair: 0xd8d2c4, belly: 1.12 }, // Bo, the helmsman
  { skin: 0xa8653f, coat: 0x6b3f7a, trim: 0xf0c35a, legs: 0x3a2b3f, hair: 0xf0e8da, belly: 1.35 }, // The trader of Penny Cay
  ...NEW,
];

/** Slots 0 to 3 are the crew. 4 and 5 are raiders, who borrow the wide hat and the scarf. 6 is Bo, in goggles, and 7 the trader. From 8 on see newcomers.ts. */
function model(who: number): THREE.BufferGeometry {
  const L = LOOKS[who % LOOKS.length], b = new Builder(), slot = [0, 1, 2, 3, 0, 2, 1, 3][who], fresh = who - NEWCOMERS;
  const w = L.belly;
  // Legs and boots.
  for (const s of [1, -1]) {
    b.currentBone = s > 0 ? B.legL : B.legR; b.color(L.legs); b.bar([s * 0.13, 0.72, 0], [s * 0.13, 0.36, 0], 0.13, 0.11, 8);
    b.currentBone = s > 0 ? B.footL : B.footR;
    b.color(0x3a271c); b.bar([s * 0.13, 0.38, 0], [s * 0.13, 0.05, 0], 0.115, 0.1, 8); b.ball([s * 0.13, 0.07, 0.06], 0.11, 0.08, 0.18, 8, 4);
    b.color(0x6b4a30); b.bar([s * 0.13, 0.33, 0], [s * 0.13, 0.4, 0], 0.13, 0.135, 8);
  }
  // Body.
  b.currentBone = B.torso;
  b.color(L.coat); b.spin([0, 0.66, 0], [0, 1, 0], [[0, 0.24 * w], [0.12, 0.27 * w], [0.3, 0.27 * w], [0.46, 0.25], [0.55, 0.13]], 10);
  b.color(0x33231a); b.bar([0, 0.74, 0], [0, 0.82, 0], 0.285 * w, 0.285 * w, 10);
  b.color(0xe8b04a); b.boxAt(0.12, 0.1, 0.04, 0, 0.78, 0.285 * w, 0, 0.01);
  if (fresh >= 0) chest(b, fresh, L);
  else if (slot === 0) {
    b.currentBone = B.hips; b.color(L.coat, 0.85); b.spin([0, 0.76, -0.02], [0, -1, 0], [[0, 0.27], [0.36, 0.36]], 10);
    b.currentBone = B.torso; b.color(L.trim); for (const s of [1, -1]) { b.boxAt(0.05, 0.36, 0.03, s * 0.09, 1, 0.262); b.ball([s * 0.31, 1.18, 0], 0.13, 0.05, 0.13, 8, 4); }
  } else if (slot === 1) { b.color(L.trim); b.boxAt(0.32, 0.5, 0.05, 0, 0.9, 0.25, 0, 0.02); }
  else if (slot === 2) {
    b.color(L.trim); for (const y of [0.88, 0.98, 1.08]) b.bar([0, y, 0], [0, y + 0.045, 0], 0.255, 0.25, 10, false);
    b.color(0xd5472f); b.spin([0, 1.13, 0], [0, 1, 0], [[0, 0.17], [0.05, 0.2], [0.1, 0.14]], 10); b.boxAt(0.09, 0.3, 0.04, 0.1, 1.02, -0.26, 0.2);
  } else { b.color(L.trim); for (const s of [1, -1]) b.boxAt(0.06, 0.4, 0.04, s * 0.13, 0.98, 0.27); }
  // Arms.
  for (const s of [1, -1]) {
    b.currentBone = s > 0 ? B.armL : B.armR; b.color(L.coat, 0.93); b.ball([s * 0.31, 1.12, 0], 0.115, 0.115, 0.115, 8, 5); b.bar([s * 0.31, 1.13, 0], [s * 0.36, 0.86, 0], 0.1, 0.085, 8);
    b.currentBone = s > 0 ? B.handL : B.handR; b.color(slot === 0 ? L.trim : L.coat, slot === 0 ? 1 : 0.8); b.bar([s * 0.36, 0.88, 0], [s * 0.38, 0.68, 0], 0.09, 0.1, 8);
    b.color(L.skin); mitt(b, s as 1 | -1, [s * 0.385, 0.6, 0.012]);
  }
  // Head: big and friendly.
  b.currentBone = B.head;
  b.color(L.skin); b.ball([0, 1.42, 0], 0.235, 0.245, 0.225, 12, 8); b.ball([0, 1.39, 0.23], 0.05, 0.045, 0.06, 6, 4);
  for (const s of [1, -1]) {
    b.color(L.skin, 0.92); b.ball([s * 0.235, 1.41, 0], 0.04, 0.06, 0.04, 6, 4);
    b.color(0xfff8ea); b.ball([s * 0.088, 1.455, 0.19], 0.05, 0.055, 0.04, 7, 5);
    b.color(0x1b1512); b.ball([s * 0.085, 1.45, 0.222], 0.024, 0.03, 0.02, 6, 4);
    b.color(L.hair); b.boxAt(0.11, 0.03, 0.04, s * 0.09, 1.54, 0.2, 0, 0.005);
  }
  b.color(L.hair);
  if (fresh >= 0) { crown(b, fresh, L); pack(b, fresh, L); }
  else if (slot === 0) {
    b.ball([0, 1.43, -0.05], 0.245, 0.24, 0.215, 10, 6); b.color(0x2b2028); b.disc([0, 1.585, 0], [0, 1, 0], 0, 0.43, 14); b.disc([0, 1.575, 0], [0, -1, 0], 0, 0.43, 14); b.bar([0, 1.56, 0], [0, 1.6, 0], 0.43, 0.43, 14, false);
    b.spin([0, 1.59, 0], [0, 1, 0], [[0, 0.25], [0.17, 0.21], [0.2, 0.14], [0.2, 0]], 12); b.color(L.trim); b.bar([0, 1.6, 0], [0, 1.65, 0], 0.255, 0.25, 12, false);
    b.color(0xf3ead6); b.bar([-0.24, 1.66, 0], [-0.42, 1.95, -0.2], 0.05, 0.015, 5);
  } else if (slot === 1) {
    for (let i = 0; i < 13; i++) { const a = i * 2.4, h = i / 13; b.ball([Math.cos(a) * 0.17 * (1.1 - h * 0.6), 1.53 + h * 0.2, Math.sin(a) * 0.17 * (1.1 - h * 0.6) - 0.05], 0.12, 0.12, 0.12, 6, 4); }
    b.color(0x3b2a22); b.bar([0, 1.56, 0], [0, 1.61, 0], 0.235, 0.225, 12, false); for (const s of [1, -1]) { b.color(0xe0a43a); b.bar([s * 0.09, 1.585, 0.19], [s * 0.09, 1.59, 0.27], 0.075, 0.07, 9); b.color(0x8fe0dc); b.disc([s * 0.09, 1.59, 0.273], [0, 0, 1], 0, 0.052, 9); }
  } else if (slot === 2) {
    b.ball([0, 1.45, -0.03], 0.25, 0.25, 0.23, 10, 6, 0, 0.55); b.bar([0, 1.46, -0.2], [0, 1.1, -0.29], 0.09, 0.035, 7); b.color(0xd5472f); b.bar([0, 1.54, 0], [0, 1.6, 0], 0.247, 0.222, 12, false);
  } else {
    b.ball([0, 1.3, 0.1], 0.215, 0.2, 0.17, 10, 6); b.ball([0.08, 1.355, 0.225], 0.09, 0.035, 0.05, 6, 4); b.ball([-0.08, 1.355, 0.225], 0.09, 0.035, 0.05, 6, 4);
    b.color(0xb5512c); b.ball([0, 1.5, -0.02], 0.255, 0.24, 0.245, 10, 6, 0, 0.5); b.color(0xd98a4a); b.bar([0, 1.49, -0.02], [0, 1.55, -0.02], 0.265, 0.26, 12, false);
  }
  if (who < 4) gear(b, who);
  return b.build(true);
}

/** How tall and how wide each hero stands, against the others. */
const BUILD: readonly [number, number][] = [[1, 1.05], [1, 0.98], [0.9, 0.97], [1.14, 0.9]];
/** What each hero wears on their back and hip. It shows their trade, and tells them apart by outline alone from the far end of the ship. */
function gear(b: Builder, who: number): void {
  b.currentBone = B.torso;
  if (who === 0) {
    // Rook: a coil of rope over the shoulder with the grapple hanging from it, and tails to the coat.
    b.color(0xc9a466);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const p = (n: number): [number, number, number] => { const a = n * 0.5236, r = 0.23 + k * 0.045; return [Math.cos(a) * r * 0.9 - 0.02, 0.98 + Math.sin(a) * r * 1.15, -0.3 - k * 0.03]; }; b.bar(p(i), p(i + 1), 0.03, 0.03, 5, false); }
    b.color(0x4a4b52); b.bar([-0.02, 0.8, -0.38], [-0.02, 0.52, -0.38], 0.022, 0.022, 5);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, x = Math.sin(a), z = Math.cos(a); b.bar([-0.02, 0.52, -0.38], [-0.02 + x * 0.13, 0.55, -0.38 + z * 0.13], 0.022, 0.018, 5); b.bar([-0.02 + x * 0.13, 0.55, -0.38 + z * 0.13], [-0.02 + x * 0.15, 0.65, -0.38 + z * 0.15], 0.018, 0.004, 5); }
    b.color(LOOKS[0].coat, 0.72);
    for (const s of [1, -1]) { b.currentBone = s > 0 ? B.legL : B.legR; b.boxAt(0.2, 0.42, 0.035, s * 0.13, 0.42, -0.25, 0, 0.012); }
  } else if (who === 1) {
    // Ember: a gunner's rammer slung across the back, a powder horn at the hip.
    b.color(0x9a6a3c); b.bar([-0.46, 0.5, -0.3], [0.42, 1.72, -0.3], 0.028, 0.028, 6);
    b.color(0xe6d7b4); b.bar([0.4, 1.69, -0.3], [0.53, 1.87, -0.3], 0.1, 0.1, 9); b.color(0x3b2a22); b.bar([-0.44, 0.53, -0.3], [-0.5, 0.45, -0.3], 0.055, 0.055, 7);
    b.color(0xe8d9b8); b.bar([0.3, 0.72, 0.02], [0.37, 0.6, 0.1], 0.075, 0.05, 7); b.bar([0.37, 0.6, 0.1], [0.36, 0.52, 0.22], 0.05, 0.016, 7);
  } else if (who === 2) {
    // Nix: two wooden swimming fins strapped across the back, and the tail of the scarf flying.
    for (const s of [1, -1]) {
      b.color(0xe8c98e); b.bar([s * -0.08, 0.72, -0.27], [s * 0.2, 1.24, -0.29], 0.05, 0.075, 6);
      b.color(0xf08a3c); b.bar([s * 0.2, 1.24, -0.29], [s * 0.4, 1.62, -0.3], 0.08, 0.15, 6);
    }
    b.color(0xd5472f); b.bar([0.08, 1.12, -0.2], [0.02, 0.78, -0.42], 0.07, 0.09, 5); b.bar([0.02, 0.78, -0.42], [-0.05, 0.5, -0.56], 0.09, 0.03, 5);
  } else {
    // Tully: a great mallet over the shoulder and planks under the strap.
    b.color(0x8a5c30); b.bar([0.34, 0.62, -0.36], [-0.3, 1.56, -0.34], 0.034, 0.034, 6);
    b.color(0xb07a42); b.bar([-0.52, 1.46, -0.34], [-0.1, 1.75, -0.34], 0.135, 0.135, 9); b.color(0x54483e); b.bar([-0.46, 1.5, -0.34], [-0.41, 1.535, -0.34], 0.143, 0.143, 9, false); b.bar([-0.21, 1.675, -0.34], [-0.16, 1.71, -0.34], 0.143, 0.143, 9, false);
    b.color(0xd8b27a); b.boxAt(0.13, 0.66, 0.045, 0.16, 0.98, -0.39, 0, 0.01); b.color(0xc49a5e); b.boxAt(0.13, 0.58, 0.045, 0.02, 0.94, -0.4, 0, 0.01);
    b.color(0x4a2f1c); b.bar([0.3, 1.16, 0.12], [-0.2, 0.8, 0.33], 0.035, 0.035, 5);
  }
}

export interface CrewView { frame: number; speed: number; forward: number; station: number; grounded: boolean; ctl: number; pitch: number; time: number; y: number; /** What the hands are busy with, and carrying. */ busy: number; load: number;
  /** The weapon in hand, seconds since its last blow, how far along loading is, and whether a gun is levelled or at rest. */
  item?: number; blow?: number; charge?: number; aim?: boolean;
  /** Which stroke the last blow was, whether the blade is raised, and whether he cuts as raiders do. */ cut?: number; guard?: number; raider?: boolean;
  /** Metres a second upwards, for a swimmer, and how far under they are: 0 with the head out, 1 swimming free. */ rise?: number; under?: number;
  /** Which hero this is, one of HERO, for the way they carry themselves. */
  hero?: number }

/** Where the head turns, how high a face is above that when it lies on its back, and how far out from the middle a hat still counts: a feather does not. */
const NECK = JOINTS[B.head][1], FACE = 0.24, HATTED = 0.27;
const crowns = new Map<THREE.BufferGeometry, number>();
/** How high a model's hat or hair stands above its feet. */
export function crownOf(g: THREE.BufferGeometry): number {
  let top = crowns.get(g);
  if (top === undefined) {
    const p = g.getAttribute('position'), b = g.getAttribute('skinIndex');
    top = 0;
    for (let i = 0; i < p.count; i++) if (b.getX(i) === B.head && Math.hypot(p.getX(i), p.getZ(i)) < HATTED) top = Math.max(top, p.getY(i));
    crowns.set(g, top);
  }
  return top;
}

const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));
/** Each look is built once, however many wear it. */
const models = new Map<number, THREE.BufferGeometry>();
const modelOf = (who: number): THREE.BufferGeometry => { let g = models.get(who); if (!g) models.set(who, (g = model(who))); return g; };

export class CrewMesh {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  /** Moves with the right hand. */
  readonly hand = new THREE.Group();
  private bones: THREE.Bone[];
  /** Their cutlass, drawn or not. */
  readonly fencer = new Fencer();
  private rot = new Float32Array(33);
  private want = new Float32Array(33);
  private stride = 0;
  /** How far forward a swimmer lies. */
  private lean = 0;
  /** Where the arms are in a swimming stroke. Added up frame by frame: worked out from the clock, any change of speed threw them forward by whole strokes. */
  private stroke = 0;
  /** Dry on deck and in the hold; wet fades into the sea. */
  private static dry: THREE.MeshStandardMaterial | undefined;
  private static wet: THREE.MeshStandardMaterial | undefined;

  /** `lamp` is the colour of lantern light painted on someone who stands under lanterns that are not real lights, and `fired` how far the flash of their guns shows them. */
  constructor(slot: number, env: Env, lamp?: THREE.IUniform, fired?: THREE.IUniform) {
    CrewMesh.dry ??= surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), env, { folk: true });
    CrewMesh.wet ??= submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), env, { key: 'folk', folk: true });
    this.bones = JOINTS.map(() => new THREE.Bone());
    JOINTS.forEach(([x, y, z, parent], i) => {
      const p = parent >= 0 ? JOINTS[parent] : [0, 0, 0];
      this.bones[i].position.set(x - p[0], y - p[1], z - p[2]);
      if (parent >= 0) this.bones[parent].add(this.bones[i]);
    });
    this.mesh = new THREE.SkinnedMesh(modelOf(slot), lamp ? surface(CrewMesh.dry.clone(), env, { lamp, above: true, folk: true, fired }) : CrewMesh.dry);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // One ball round every pose there is, so whoever is out of the picture is not drawn. Their shadow is asked about by itself.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.9);
    this.group.add(this.mesh);
    this.stand(slot);
    this.bones[B.handR].add(this.hand);
  }

  /** Struck: the body gives at the waist and the head goes with it. Call after `animate`. */
  recoil(by: number): void { if (by < 0.02) return; this.bones[B.torso].rotation.x -= by * 0.42; this.bones[B.torso].rotation.y += by * 0.3; this.bones[B.head].rotation.x -= by * 0.3; }

  /** Look like someone else. */
  wear(who: number): void { const g = modelOf(who); if (this.mesh.geometry !== g) { this.mesh.geometry = g; this.stand(who); } }
  private stand(who: number): void { const [wide, tall] = BUILD[who] ?? BUILDS[who - NEWCOMERS] ?? [1, 1]; this.mesh.scale.set(wide, tall, wide); }
  /** The top of the head as it is posed now, hat and all, in the world: standing, lying in the water, or flat on the deck. Call after `animate`. */
  crest(out: THREE.Vector3): THREE.Vector3 {
    const h = this.bones[B.head], tall = crownOf(this.mesh.geometry) - NECK;
    h.updateWorldMatrix(true, false);
    const e = h.matrixWorld.elements, up = Math.max(0, e[5] / Math.hypot(e[4], e[5], e[6]));
    // Lying down, the hat points along the ground: then it is the height of a face that counts.
    return out.set(e[12] + e[4] * tall * 0.6, e[13] + Math.max(e[5] * tall, FACE * (1 - up)), e[14] + e[6] * tall * 0.6);
  }
  /** Where the right hand is, in the world, as last drawn. */
  grip(out: THREE.Vector3): THREE.Vector3 { return out.setFromMatrixPosition(this.hand.matrixWorld); }
  soak(on: boolean): void { this.mesh.material = (on ? CrewMesh.wet : CrewMesh.dry)!; }

  /** Arms for whatever weapon is in hand, over the top of standing or walking. An arm at -1.57 points straight ahead. */
  private wield(v: CrewView, w: Float32Array): void {
    const set = (bone: number, x: number, y = 0, z = 0) => { w[bone * 3] = x; w[bone * 3 + 1] = y; w[bone * 3 + 2] = z; };
    const since = v.blow ?? 9, level = -1.57 - v.pitch - (v.frame === FRAME.WATER ? this.lean : 0), kick = since < 0.25 ? 1 - since / 0.25 : 0, c = v.charge ?? 0;
    if (v.item === ITEM.SWORD) {
      // The arm itself is laid by `fence`. The body turns with the hand and sinks into the blow.
      const f = this.fencer, g = f.now.hand, turn = -(g[0] - 0.2) * 1.15, water = v.frame === FRAME.WATER, live = f.live;
      w[B.torso * 3] += 0.05 + (f.cut === CUT.CLEAVE ? live * (-g[1] * 0.75) : live * 0.1); w[B.torso * 3 + 1] += turn; w[B.head * 3 + 1] -= turn * 0.8;
      if (water) return;
      set(B.armL, 0.25 + live * 0.35, 0, 0.45 + live * 0.35); set(B.handL, -0.7);
      if (v.guard) { set(B.armL, 0.35, 0, 0.7); w[B.torso * 3] += 0.08; }
      if (v.grounded && v.speed < 1.5) {
        const lunge = f.cut === CUT.LUNGE ? live : 0, wide = Math.max(live, v.guard ? 0.7 : 0.35);
        set(B.legR, -0.3 * wide - lunge * 0.75, 0, -0.04); set(B.footR, 0.35 * wide + lunge * 0.5); set(B.legL, 0.3 * wide + lunge * 0.55, 0, 0.1); set(B.footL, 0.25 * wide);
      }
      return;
    }
    if (v.item === ITEM.GLASS) {
      // Up to the eye in the right hand, the left steadying the far end.
      set(B.armR, -1.42 - v.pitch, 0.62, -0.1); set(B.handR, -1.55); set(B.armL, -1.62 - v.pitch, -0.75); set(B.handL, -0.4);
      return;
    }
    if (c > 0) {
      // Loading: the gun upright by the hip, and the other hand working the rod.
      const ram = Math.max(0, Math.sin(c * Math.PI * 7));
      set(B.armR, -0.75, 0.35); set(B.handR, -1.75); set(B.armL, -1.15 - ram * 0.45, -0.5); set(B.handL, -0.8 + ram * 0.3);
      w[B.head * 3] += 0.25;
    } else if (v.item === ITEM.PISTOL) { set(B.armR, level + 0.12 - kick * 0.7, 0.12); set(B.handR, -0.12 - kick * 0.35); }
    else if (v.aim === false) { set(B.armR, -0.45, 0.25); set(B.handR, -0.55); set(B.armL, 0.05, 0, 0.1); set(B.handL, -0.25); }
    else { set(B.armR, level + 0.75 - kick * 0.12, 0.05, -0.12); set(B.handR, -0.75); set(B.armL, level + 0.2, -0.55); set(B.handL, -0.2); w[B.torso * 3] -= kick * 0.12; }
  }

  /** Pose from what they are doing. No animation files: every joint eases toward a target angle. */
  animate(v: CrewView, dt: number): void {
    const armed = v.item === ITEM.SWORD && v.station === STATION.NONE && !v.busy && !v.load;
    this.fencer.update(armed, v.cut ?? 0, v.blow ?? 9, v.guard ?? 0, v.raider ? HAND.RAIDER : v.frame === FRAME.WATER ? HAND.WET : HAND.DRY, dt);
    const w = this.want.fill(0);
    const set = (bone: number, x: number, y = 0, z = 0) => { w[bone * 3] = x; w[bone * 3 + 1] = y; w[bone * 3 + 2] = z; };
    const t = v.time, walk = Math.min(1, v.speed / 4.6);
    this.stride += dt * v.speed * 2.55 * (v.forward < -0.2 ? -1 : 1);
    const s = Math.sin(this.stride), c = Math.cos(this.stride);
    let bob = 0, tip = 0;
    if (v.frame === FRAME.WATER) {
      const rise = v.rise ?? 0, deep = v.station === STATION.DOWN ? 0 : v.under ?? 0, go = Math.min(1, Math.hypot(v.speed, rise) / 3.4);
      this.stroke += dt * (1.9 + (walk + (go - walk) * deep) * 2.3);
      const k = Math.sin(this.stroke), q = Math.cos(this.stroke);
      // On top they lean into it. Below they lie along whichever way they go, head first, down as well as up.
      const lie = go * (1.5 - Math.atan2(rise, Math.max(0.3, v.speed * (v.forward < -0.2 ? 0.2 : 1))));
      this.lean += ((walk * 1.05) * (1 - deep) + Math.max(0.12, lie) * deep - this.lean) * (1 - Math.exp(-dt * 7));
      tip = this.lean;
      set(B.head, -walk * 0.85 * (1 - deep) - Math.min(0.9, tip * 0.55) * deep);
      set(B.armL, -0.5 - walk * 1.9 + k * 0.7, 0, 0.95 + q * 0.4); set(B.armR, -0.5 - walk * 1.9 - k * 0.7, 0, -0.95 - q * 0.4);
      set(B.legL, k * 0.55); set(B.legR, -k * 0.55); set(B.footL, 0.35 + q * 0.2); set(B.footR, 0.35 - q * 0.2);
      if (deep > 0.5) {
        // Both arms reach, sweep wide and tuck in, while the feet flutter.
        const reach = 0.5 + 0.5 * k, f = Math.sin(this.stroke * 2.7) * (0.25 + 0.3 * go);
        for (const s of [1, -1]) { set(s > 0 ? B.armL : B.armR, -0.7 - reach * 2.1 * go - 0.2 * k, 0, s * (0.35 + (1 - reach) * 1.05 * go + (1 - go) * (0.5 + 0.2 * q))); set(s > 0 ? B.handL : B.handR, -0.15 - (1 - reach) * 0.8 * go); }
        set(B.legL, 0.05 + f); set(B.legR, 0.05 - f); set(B.footL, 0.25 + Math.max(0, -f) * 0.7); set(B.footR, 0.25 + Math.max(0, f) * 0.7);
      }
      if (v.station === STATION.DOWN) { set(B.armL, -0.4 + k * 0.1, 0, 1.2); set(B.armR, -0.4 - k * 0.1, 0, -1.2); set(B.legL, 0.25); set(B.legR, -0.1); set(B.head, 0.4); }
    } else if (v.station === STATION.ROPE) {
      // Hanging by both hands, one above the other, with the legs trailing after.
      const k = Math.sin(t * 2.6) * 0.12, back = clamp1(v.forward * 0.09);
      set(B.armR, -3.05, 0, 0.1); set(B.armL, -2.6, 0, -0.16); set(B.handL, -0.35); set(B.head, -0.3);
      set(B.torso, back * 0.35); set(B.legL, back * 0.8 + k); set(B.legR, back * 0.55 - k - 0.35); set(B.footL, 0.5); set(B.footR, 1);
    } else if (isClimbing(v.station)) {
      // On the mast, hands and feet move only as you do.
      const k = Math.sin(v.station === STATION.CLIMB_MAST ? v.y * 4.8 : t * 9);
      set(B.armL, -2.5 + k * 0.45); set(B.armR, -2.5 - k * 0.45); set(B.handL, -0.4); set(B.handR, -0.4);
      set(B.legL, -0.75 - k * 0.5); set(B.legR, -0.75 + k * 0.5); set(B.footL, 1.1); set(B.footR, 1.1); set(B.head, -0.4);
    } else if (v.station === STATION.HELM) {
      const k = Math.sin(v.ctl * 9.42), q = Math.cos(v.ctl * 9.42);
      set(B.armL, -1.35 - k * 0.32, -0.12, 0.1); set(B.armR, -1.35 + k * 0.32, 0.12, -0.1); set(B.handL, -0.25 - q * 0.12); set(B.handR, -0.25 + q * 0.12);
      set(B.torso, 0.06, v.ctl * 0.12, -v.ctl * 0.1); set(B.legL, -0.12, 0, 0.12); set(B.legR, 0.1, 0, -0.12);
    } else if (v.station === STATION.SAIL) {
      const k = Math.sin(v.ctl * 25);
      set(B.armL, -1.5 + k * 0.7, -0.2); set(B.armR, -1.5 - k * 0.7, 0.2); set(B.handL, -0.7); set(B.handR, -0.7); set(B.torso, 0.1 + Math.abs(k) * 0.12); set(B.legL, -0.25); set(B.legR, 0.25);
    } else if (v.station === STATION.CAPSTAN) {
      set(B.armL, -1.45); set(B.armR, -1.45); set(B.torso, 0.38 + Math.sin(t * 4) * 0.05 * walk); set(B.head, -0.3); set(B.legL, -0.4); set(B.legR, 0.45); set(B.footR, 0.2);
    } else if (v.station === STATION.DOWN) {
      // Flat on the back, limbs loose.
      set(B.hips, -1.5); set(B.armL, -0.3, 0, 1.3); set(B.armR, 0.1, 0, -1.1); set(B.legL, -0.15, 0, 0.25); set(B.legR, 0.1, 0, -0.2); set(B.footL, 0.4); set(B.head, 0.2 + Math.sin(t * 2) * 0.05, 0.3);
      bob = -0.54;
    } else if (v.station >= STATION.CANNON) {
      // Crouched behind the breech, one hand on the gun and one on the lanyard.
      set(B.armL, -1.25 - v.pitch * 0.4, -0.15, 0.1); set(B.armR, -0.95, 0.25, -0.2); set(B.handL, -0.3); set(B.handR, -0.9); set(B.torso, 0.3); set(B.head, -0.25);
      set(B.legL, -0.55); set(B.footL, 0.75); set(B.legR, 0.35); set(B.footR, 0.35); bob = -0.06;
    } else if (!v.grounded) {
      set(B.armL, -0.6, 0, 1.25); set(B.armR, -0.6, 0, -1.25); set(B.legL, -0.75); set(B.footL, 0.95); set(B.legR, 0.2); set(B.footR, 0.65);
    } else {
      const breathe = Math.sin(t * 2.1) * (1 - walk);
      set(B.legL, s * 0.8 * walk); set(B.legR, -s * 0.8 * walk);
      set(B.footL, Math.max(0, c) * 1.1 * walk); set(B.footR, Math.max(0, -c) * 1.1 * walk);
      set(B.armL, -s * 0.75 * walk, 0, 0.14 + breathe * 0.02); set(B.armR, s * 0.75 * walk, 0, -0.14 - breathe * 0.02);
      set(B.handL, -0.25 - walk * 0.5); set(B.handR, -0.25 - walk * 0.5);
      set(B.torso, 0.03 + walk * 0.12 + breathe * 0.015, -s * 0.12 * walk, s * 0.04 * walk);
      bob = Math.abs(c) * 0.05 * walk;
    }
    bob += manner(v, w, this.stride);
    if (v.busy === 1 && v.station === STATION.NONE) {
      // Digging: bend to it, drive the blade in, and throw the sand over a shoulder.
      const k = Math.sin(t * 5.2), up = Math.max(0, k);
      set(B.torso, 0.62 - up * 0.45, up * 0.5); set(B.head, -0.3); set(B.armL, -1.15 - up * 0.5, 0, -0.35); set(B.armR, -0.75 - up * 0.7, 0, 0.3); set(B.handL, -0.5); set(B.handR, -0.6 - up * 0.3);
      set(B.legL, -0.45); set(B.footL, 0.6); set(B.legR, 0.3); set(B.footR, 0.3); bob = -0.08;
    } else if (v.busy === 2) { const k = Math.sin(t * 6); set(B.armL, -1.5 + k * 0.6, -0.1); set(B.armR, -1.5 - k * 0.6, 0.1); set(B.handL, -0.6); set(B.handR, -0.6); }
    else if (v.busy === 3) { set(B.armR, -1.25, 0.55, 0.25); set(B.handR, -1.65 + Math.sin(t * 13) * 0.12); w[B.head * 3] += 0.08; }
    else if (v.busy === 5) {
      // Over the rail with a hammer: down on one knee, one hand holding the board and the other striking.
      const k = Math.max(0, Math.sin(t * 9));
      set(B.torso, 0.72 - k * 0.12, 0.15); set(B.head, -0.2); set(B.armL, -1.25, 0, -0.2); set(B.handL, -0.35); set(B.armR, -1.0 - k * 1.25, 0, 0.18); set(B.handR, -0.5 - k * 0.7);
      set(B.legL, -1.15); set(B.footL, 1.35); set(B.legR, 0.25); set(B.footR, 1.45); bob = -0.34;
    } else if (v.busy === 7) {
      // Down behind the rail with his head tucked in.
      set(B.torso, 0.95); set(B.head, 0.35); set(B.armL, -1.1, 0, -0.35); set(B.armR, -1.1, 0, 0.35); set(B.handL, -1.4); set(B.handR, -1.4);
      set(B.legL, -1.5); set(B.footL, 1.9); set(B.legR, -1.1); set(B.footR, 2.1); bob = -0.52;
    } else if (v.busy === 6) {
      // At the pump: both arms on the bar, and his whole back in it.
      const k = Math.sin(t * 5);
      set(B.torso, 0.34 + k * 0.3); set(B.head, -0.25); set(B.armL, -1.2 + k * 0.45, 0, -0.12); set(B.armR, -1.2 + k * 0.45, 0, 0.12); set(B.handL, -0.3); set(B.handR, -0.3);
      set(B.legL, -0.4); set(B.footL, 0.45); set(B.legR, 0.3); set(B.footR, 0.25); bob = -0.05 - k * 0.04;
    } else if (v.busy === 4) set(B.armR, -2.5, 0, 0.35 + Math.sin(t * 5.5) * 0.35);
    else if (isBucket(v.load) && v.station === STATION.NONE && v.frame !== FRAME.WATER) { set(B.armR, -0.42, 0, 0.04); set(B.handR, -0.25); w[B.torso * 3 + 2] += v.load === 7 ? 0.1 : 0.03; } // The bucket, in one hand.
    else if (v.load && v.station === STATION.NONE) {
      // Both arms under it, leaning back against the weight.
      const swim = v.frame === FRAME.WATER; set(B.armL, swim ? -1.6 : -0.95, 0, -0.12); set(B.armR, swim ? -1.6 : -0.95, 0, 0.12); set(B.handL, -0.75); set(B.handR, -0.75);
      if (!swim) w[B.torso * 3] -= v.load === 1 ? 0.2 : 0.12;
    }
    else if (v.item && v.station === STATION.NONE) this.wield(v, w);
    if (v.frame !== FRAME.WATER) w[B.head * 3] += -v.pitch * 0.65;
    // A swing or a kick has to snap.
    const k = 1 - Math.exp(-dt * 16), quick = 1 - Math.exp(-dt * 34);
    for (let i = 0; i < 33; i++) this.rot[i] += (w[i] - this.rot[i]) * (v.item && (v.blow ?? 9) < 0.5 ? quick : k);
    for (let i = 0; i < 11; i++) this.bones[i].rotation.set(this.rot[i * 3], this.rot[i * 3 + 1], this.rot[i * 3 + 2]);
    this.bones[0].position.y += (0.7 + bob - this.bones[0].position.y) * k;
    this.bones[0].rotation.x += tip;
    // A gun hangs in the fist along the arm, unless it is a rifle brought up to the shoulder.
    if (v.item === ITEM.PISTOL || v.item === ITEM.RIFLE) { this.hand.position.copy(HANG); this.hand.quaternion.copy(HANGS); }
    // A spyglass lies across the raised fist, and points where they look.
    else if (v.item === ITEM.GLASS) { this.hand.position.set(0, -0.27, -0.03); this.hand.rotation.set(Math.PI / 2 + 1.42, 0, 0); } else { this.hand.position.set(0, 0, 0); this.hand.quaternion.identity(); }
    const levelled = v.item === ITEM.RIFLE && v.station === STATION.NONE && !v.busy && !v.load && !v.charge && v.aim !== false && v.frame !== FRAME.WATER;
    this.raised += ((levelled ? 1 : 0) - this.raised) * (1 - Math.exp(-dt * 12));
    if (armed || this.fencer.out > 0) this.fence(v); else if (v.item === ITEM.RIFLE && this.raised > 0.01) this.shoulder(v);
  }
  /** How far a rifle is up at the shoulder. */
  private raised = 0;
  /** Lay both arms on a levelled rifle: the right fist at its wrist, close in, and the left under the fore-end. */
  private shoulder(v: CrewView): void {
    const { hips, torso, armL, handL, armR, handR } = B, b = this.bones, kick = Math.exp(-(v.blow ?? 9) * 9), up = this.raised, pitch = v.pitch + kick * 0.12, c = Math.cos(pitch), s = Math.sin(pitch);
    // The left shoulder comes round toward the gun, and the face stays on whatever is aimed at.
    b[torso].rotation.y -= 0.62 * up; b[B.head].rotation.y += 0.55 * up; b[B.head].rotation.z -= 0.1 * up;
    b[hips].updateMatrix(); b[torso].updateMatrix();
    trunk.multiplyMatrices(b[hips].matrix, b[torso].matrix); back.copy(trunk).invert();
    steel.set(0, s, c); keen.set(0, -c, s);
    // In at the right breast, with the butt just before the shoulder.
    gun.set(-0.2, 1.17 + s * 0.3, c * 0.42 - kick * 0.05);
    this.reach(b[armR], b[handR], -1, palm.copy(gun).applyMatrix4(back), up);
    // The gun is square to the aim whatever the arm does.
    turn.multiplyQuaternions(b[armR].quaternion, b[handR].quaternion).invert();
    layBlade(steel.transformDirection(back).applyQuaternion(turn), keen.transformDirection(back).applyQuaternion(turn), held);
    this.hand.position.lerp(LOW, up); this.hand.quaternion.slerp(held, up);
    palm.copy(gun); palm.y += s * 0.3 + c * 0.03; palm.z += c * 0.3 - s * 0.03;
    this.reach(b[armL], b[handL], 1, palm.applyMatrix4(back), up);
  }
  /** Bring one fist to a point beside the trunk, `by` of the way from where it was. */
  private reach(arm: THREE.Bone, fore: THREE.Bone, side: 1 | -1, to: THREE.Vector3, by: number): void {
    const high = away.copy(HIGH), a = this.was.copy(arm.quaternion), f = this.wasFore.copy(fore.quaternion);
    high.x *= -side; joint.copy(arm.position);
    reachTo(joint, to, HIGH.length(), LOW.length(), bend.set(side * 0.45, -1, -0.25), knee);
    upper.subVectors(knee, joint).normalize(); lower.subVectors(to, knee).normalize();
    arm.quaternion.setFromUnitVectors(high.normalize(), upper); turn.copy(arm.quaternion).invert();
    fore.quaternion.setFromUnitVectors(high.set(LOW.x * -side, LOW.y, LOW.z).normalize(), lower.applyQuaternion(turn));
    a.slerp(arm.quaternion, by); f.slerp(fore.quaternion, by); arm.quaternion.copy(a); fore.quaternion.copy(f);
  }
  private was = new THREE.Quaternion(); private wasFore = new THREE.Quaternion();

  /** Where the eyes' [right, up, forward] is on this body, from its feet: the arms are short, so everything is drawn in toward the shoulder. */
  private onBody(h: readonly number[], pitch: number, out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(pitch), c = Math.cos(pitch);
    out.set(-h[0] - 0.02, 1.36 + h[1] * c + h[2] * s, h[2] * c - h[1] * s);
    out.sub(HOME);
    const far = out.length();
    return out.multiplyScalar(ARM * (1 - Math.exp(-far * 2.6 / ARM)) / (far || 1)).add(HOME);
  }
  private static along(d: readonly number[], pitch: number, out: THREE.Vector3): THREE.Vector3 { const s = Math.sin(pitch), c = Math.cos(pitch); return out.set(-d[0], d[1] * c + d[2] * s, d[2] * c - d[1] * s); }
  private leanNow = 0;
  /** Lay the sword arm: shoulder and elbow turned so that the fist is where the fencer has it, and the blade in the fist. */
  private fence(v: CrewView): void {
    const f = this.fencer, hips = this.bones[B.hips], torso = this.bones[B.torso], arm = this.bones[B.armR], fore = this.bones[B.handR], pitch = v.pitch * 0.8;
    this.leanNow = pitch;
    hips.updateMatrix(); torso.updateMatrix();
    trunk.multiplyMatrices(hips.matrix, torso.matrix); back.copy(trunk).invert();
    this.onBody(f.now.hand, pitch, palm).applyMatrix4(back);
    CrewMesh.along(f.now.dir, pitch, steel).transformDirection(back); CrewMesh.along(f.edge, pitch, keen).transformDirection(back);
    joint.copy(arm.position);
    reachTo(joint, palm, HIGH.length(), LOW.length(), bend.set(-0.7, -0.8, -0.35), knee);
    upper.subVectors(knee, joint).normalize(); lower.subVectors(palm, knee).normalize();
    arm.quaternion.setFromUnitVectors(away.copy(HIGH).normalize(), upper);
    turn.copy(arm.quaternion).invert();
    fore.quaternion.setFromUnitVectors(away.copy(LOW).normalize(), lower.applyQuaternion(turn));
    turn.multiplyQuaternions(arm.quaternion, fore.quaternion).invert();
    this.hand.position.copy(LOW);
    layBlade(steel.applyQuaternion(turn), keen.applyQuaternion(turn), this.hand.quaternion);
  }
  /** The bright part of this body's blade in the world, for the line it leaves in the air. */
  readonly place = (g: Grip, near: THREE.Vector3, tip: THREE.Vector3): void => {
    this.onBody(g.hand, this.leanNow, palm); CrewMesh.along(g.dir, this.leanNow, steel);
    near.copy(palm).addScaledVector(steel, BLADE * 0.7).applyMatrix4(this.group.matrixWorld); tip.copy(palm).addScaledVector(steel, BLADE).applyMatrix4(this.group.matrixWorld);
  };
}
/** Shoulder to elbow and elbow to palm, as the model hangs, the reach of both, and the right shoulder from the feet. */
const HIGH = new THREE.Vector3(-0.05, -0.27, 0), LOW = new THREE.Vector3(-0.025, -0.25, 0.01), ARM = 0.5, HOME = new THREE.Vector3(-0.31, 1.13, 0);
/** How a gun lies in a fist whose arm it carries on from. */
const HANG = new THREE.Vector3(-0.025, -0.25, 0.02), HANGS = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), held = new THREE.Quaternion(), gun = new THREE.Vector3();
const trunk = new THREE.Matrix4(), back = new THREE.Matrix4(), turn = new THREE.Quaternion();
const palm = new THREE.Vector3(), steel = new THREE.Vector3(), keen = new THREE.Vector3(), joint = new THREE.Vector3(), knee = new THREE.Vector3(), bend = new THREE.Vector3(), upper = new THREE.Vector3(), lower = new THREE.Vector3(), away = new THREE.Vector3();
