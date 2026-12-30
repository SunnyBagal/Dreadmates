import * as THREE from 'three';
import { ACT, GUARD, GUARDS, SWEEP, anchorOut, blowOf, clamp, leap, rng, smoothstep, type Blow } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import type { Env } from './env.ts';

/**
 * The guardians of the black island, modelled and animated in code like the crew: every joint eases toward a target angle.
 * One mesh each, painted in its corners. Eyes and embers glow by themselves, and their light says how awake it is.
 */
/** Added to a bone's number while building: those corners glow. Twice or three times over, only once the fight has come to its second part, or its third. */
const GLOW = 100;
type Joint = [number, number, number, number];

// --- The Skullback: a crab that has made its home in the skull of something far bigger than a man. ---

const S = { root: 0, skull: 1, jaw: 2, armL: 3, clawL: 4, tipL: 5, armR: 6, clawR: 7, tipR: 8, leg: 9 } as const;
/** Three legs a side, each a thigh and a shin. */
const LEGS = [[0.62, 0.42, 0.75], [0.74, 0, 0.1], [0.62, -0.42, -0.6]] as const;
const SKULL_JOINTS: Joint[] = [
  [0, 0.62, 0, -1], [0, 0.66, -0.05, 0], [0, 0.55, 0.42, 0],
  [0.55, 0.6, 0.55, 0], [1.02, 0.55, 1.05, 3], [0.98, 0.6, 1.42, 4], [-0.55, 0.6, 0.55, 0], [-1.02, 0.55, 1.05, 6], [-0.98, 0.6, 1.42, 7],
  ...[1, -1].flatMap((s) => LEGS.flatMap(([x, z], i): Joint[] => [[s * x, 0.6, z, 0], [s * (x + 0.72), 0.98, z * 1.9, S.leg + (s > 0 ? 0 : 6) + i * 2]])),
];

function skullback(): THREE.BufferGeometry {
  const b = new Builder(), r = rng(9), BONE = 0xd9cba6, OLD = 0xa8926a, SHELL = 0x7c2130, DARK = 0x43131f, SPIKE = 0xc56a52;
  // Bone darkens toward the ground, as if stained by it.
  b.light = (_x, y) => { const k = 0.55 + 0.45 * smoothstep(0.25, 1.1, y); return [k, k * 0.97, k * 0.93]; };
  b.currentBone = S.skull;
  b.color(BONE); b.ball([0, 1.12, -0.24], 0.84, 0.74, 1.04, 13, 8, 0, 0.78);
  b.color(BONE, 0.92); b.ball([0, 0.9, 0.56], 0.56, 0.44, 0.46, 10, 6);
  // A ridge along the top.
  b.color(BONE, 1.1); b.path([[0, 1.42, 0.68], [0, 1.72, 0.36], [0, 1.88, -0.15], [0, 1.78, -0.75]], 0.1, 5);
  // Brow: heavy, and angled down to the middle, so it scowls.
  for (const s of [1, -1]) {
    b.color(BONE, 1.05); b.bar([s * 0.02, 1.2, 0.93], [s * 0.42, 1.36, 0.86], 0.16, 0.2, 7); b.bar([s * 0.4, 1.36, 0.86], [s * 0.76, 1.42, 0.5], 0.2, 0.13, 7);
    // Sockets, with a light far back in each.
    b.color(0x0f0809); b.ball([s * 0.32, 1.03, 0.82], 0.25, 0.22, 0.2, 9, 5);
    b.currentBone = S.skull + GLOW; b.color(0xff7a1e); b.ball([s * 0.3, 1.03, 0.98], 0.085, 0.07, 0.06, 7, 4); b.currentBone = S.skull;
    // Cheekbones and a broken horn.
    b.color(BONE, 0.95); b.bar([s * 0.55, 0.93, 0.62], [s * 0.72, 0.98, 0.1], 0.1, 0.07, 6);
    const long = s > 0 ? 1 : 0.5;
    b.color(OLD); b.bar([s * 0.55, 1.6, 0.12], [s * (0.55 + 0.42 * long), 1.6 + 0.35 * long, 0.02], 0.17, 0.12, 7); if (s > 0) { b.bar([s * 0.95, 1.94, 0.02], [s * 1.02, 2.3, 0.26], 0.12, 0.015, 7); } else b.color(0x6d5a3e).disc([s * 0.765, 1.78, 0.02], [s, 0.8, 0], 0, 0.13, 7);
  }
  b.color(0x140b0b); b.bar([0, 0.98, 0.92], [0, 0.76, 1.01], 0.12, 0.05, 4);
  // Upper teeth, a few of them missing.
  for (let i = -4; i <= 4; i++) { if (i === 2 || i === -3) continue; const g = i * 0.21, x = Math.sin(g) * 0.52, z = 0.5 + Math.cos(g) * 0.42; b.color(BONE, 0.9 + r() * 0.2); b.bar([x, 0.7, z], [x * 1.04, 0.47 - (i % 2 ? 0.13 : 0), z + 0.03], 0.072, i % 2 ? 0.012 : 0.034, 5); }
  // Cracks, and barnacles in clusters.
  b.color(0x3a2a20); b.path([[0.05, 1.86, -0.1], [0.2, 1.8, 0.15], [0.12, 1.72, 0.36], [0.28, 1.6, 0.5]], 0.018, 3);
  for (const [x, y, z] of [[-0.62, 1.55, -0.45], [-0.5, 1.68, -0.5], [-0.7, 1.4, -0.35], [0.7, 1.25, -0.65], [0.62, 1.42, -0.62]] as V[]) { b.color(0x9aa79a); b.bar([x, y, z], [x * 1.13, y + 0.06, z * 1.1], 0.09, 0.05, 6); }
  // The crab itself: a soft dark body under the bone.
  b.light = undefined;
  b.currentBone = S.root; b.color(DARK); b.ball([0, 0.6, 0], 0.68, 0.26, 0.74, 10, 6);
  b.currentBone = S.jaw; for (const s of [1, -1]) { b.color(SHELL); b.bar([s * 0.2, 0.52, 0.55], [s * 0.1, 0.38, 0.95], 0.1, 0.05, 6); b.color(SPIKE); b.bar([s * 0.1, 0.38, 0.95], [s * -0.02, 0.36, 1.12], 0.05, 0.01, 5); }
  // Claws: one is far bigger than the other.
  for (const s of [1, -1]) {
    const big = s > 0 ? 1.28 : 0.82, arm = s > 0 ? S.armL : S.armR, claw = arm + 1, tip = arm + 2, X = s * 1.02, Z = 1.05;
    b.currentBone = arm; b.color(SHELL); b.bar([s * 0.5, 0.6, 0.5], [X, 0.55, Z], 0.13, 0.15 * big, 7); b.color(SPIKE); b.bar([s * 0.85, 0.68, 0.85], [s * 0.95, 0.9, 0.82], 0.06, 0.005, 5);
    b.currentBone = claw; b.color(SHELL, 1.12); b.ball([X, 0.56, Z + 0.24], 0.23 * big, 0.2 * big, 0.34 * big, 9, 6);
    b.color(BONE, 0.95); b.bar([X - s * 0.13 * big, 0.5, Z + 0.45], [X - s * 0.02, 0.46, Z + 0.45 + 0.55 * big], 0.1 * big, 0.015, 6);
    for (let i = 0; i < 3; i++) { b.color(SPIKE); b.bar([X + s * 0.16 * big, 0.66, Z + 0.1 + i * 0.16], [X + s * 0.28 * big, 0.8, Z + 0.1 + i * 0.16], 0.045, 0.004, 4); }
    b.currentBone = tip; b.color(BONE, 0.95); b.bar([X, 0.64, Z + 0.4], [X + s * 0.07, 0.66, Z + 0.4 + 0.58 * big], 0.12 * big, 0.015, 6);
  }
  for (const s of [1, -1]) LEGS.forEach(([x, z], i) => {
    const bone = S.leg + (s > 0 ? 0 : 6) + i * 2, kx = s * (x + 0.72), kz = z * 1.9;
    b.currentBone = bone; b.color(SHELL, 0.9); b.bar([s * x * 0.8, 0.6, z * 0.85], [kx, 0.98, kz], 0.12, 0.09, 6); b.color(SPIKE); b.bar([kx * 0.93, 0.98, kz], [kx * 1.02, 1.22, kz], 0.05, 0.004, 4);
    b.currentBone = bone + 1; b.color(SHELL, 1.1); b.ball([kx, 0.98, kz], 0.1, 0.1, 0.1, 6, 4); b.bar([kx, 0.98, kz], [s * (x + 1.02), 0.42, kz * 1.18], 0.09, 0.055, 6); b.color(0x1d1014); b.bar([s * (x + 1.02), 0.42, kz * 1.18], [s * (x + 1.1), 0, kz * 1.22], 0.055, 0.008, 5);
  });
  return finish(b);
}

// --- The Bellwarden: a drowned ship that got up, with her own bell for a head and her anchor in its fist. ---

const W = { hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10, anchor: 11, chain: 12, clapper: 13 } as const;
const HAND: V = [-1.02, 0.78, 0.42];
const WARDEN_JOINTS: Joint[] = [
  [0, 1.45, 0, -1], [0, 1.62, 0, 0], [0, 2.72, 0.5, 1],
  [0.85, 2.62, 0.08, 1], [1.12, 1.66, 0.12, 3], [-0.85, 2.62, 0.08, 1], [-1.12, 1.66, 0.12, 5],
  [0.38, 1.42, 0, 0], [0.44, 0.74, 0.06, 7], [-0.38, 1.42, 0, 0], [-0.44, 0.74, 0.06, 9],
  // The anchor and its chain are laid out in the world's own terms, from the ground at its feet.
  [0, 0, 0, -1], [0, 0, 0, -1], [0, 2.75, 0.5, 2],
];

function bellwarden(): THREE.BufferGeometry {
  const b = new Builder(), r = rng(21), OAK = 0x6b4a33, WET = 0x3f2d24, PALE = 0x9a7a58, IRON = 0x3d4046, RUST = 0x8a4526, WEED = 0x3f5b3c;
  const plank = (a: V, c: V, w: number, hex: number) => { b.color(hex, 0.8 + r() * 0.4); b.bar(a, c, w, w * (0.8 + r() * 0.25), 4); };
  // Hips: a cross-beam wrapped in rope.
  b.currentBone = W.hips; b.color(WET); b.bar([-0.62, 1.45, 0], [0.62, 1.45, 0], 0.27, 0.27, 6); b.color(0xa58a5c); for (const x of [-0.16, 0, 0.16]) b.bar([x - 0.06, 1.45, 0], [x + 0.06, 1.45, 0], 0.3, 0.3, 8, false);
  for (let i = 0; i < 5; i++) plank([(i - 2) * 0.23, 1.4, 0.2], [(i - 2) * 0.25, 0.86 - r() * 0.25, 0.26], 0.09, i % 2 ? WET : 0x5e2c22);
  // Chest: a keel for a spine, ribs with the fire showing between them, and hull planks over the back.
  b.currentBone = W.chest;
  b.color(OAK); b.path([[0, 1.45, -0.32], [0, 2.05, -0.55], [0, 2.7, -0.5], [0, 3.2, -0.12]], 0.17, 6); b.bar([0, 3.18, -0.15], [0, 3.72, 0.18], 0.16, 0.05, 6);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const y = 1.72 + i * 0.27, w = 0.62 + i * 0.09 - (i === 3 ? 0.08 : 0); b.color(i % 2 ? PALE : OAK, 0.95); b.path([[0, y + 0.08, -0.48], [s * w, y + 0.02, -0.22], [s * w * 0.96, y - 0.05, 0.28], [s * 0.2, y - 0.14, 0.56]],  0.085, 4); }
  b.currentBone = W.chest + GLOW; b.color(0xff5a14); b.ball([0, 2.12, 0.02], 0.33, 0.42, 0.28, 6, 4); b.color(0xffb347); b.ball([0, 2.1, 0.14], 0.19, 0.26, 0.2, 6, 4);
  b.currentBone = W.chest;
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.26; plank([x, 1.62 + r() * 0.2, -0.62 + Math.abs(x) * 0.28], [x * 1.18, 2.95 + r() * 0.35, -0.52 + Math.abs(x) * 0.22], 0.15, i % 3 === 1 ? 0x5e2c22 : i % 2 ? OAK : WET); }
  // Shoulders: broken bow planking, with barnacles and weed.
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) plank([s * 0.35, 2.98 - i * 0.1, -0.3 + i * 0.22], [s * (1.28 + r() * 0.14), 2.86 - i * 0.09 + (i === 1 ? 0.16 : 0), -0.32 + i * 0.25], 0.13, i % 2 ? OAK : 0x5e2c22);
    for (let i = 0; i < 4; i++) { const x = s * (0.6 + r() * 0.5), z = -0.3 + r() * 0.6; b.color(0xa9b3a4, 0.8 + r() * 0.3); b.bar([x, 2.98, z], [x + 0.02, 3.15, z], 0.1, 0.055, 4); }
    b.color(WEED); for (let i = 0; i < 3; i++) { const x = s * (0.75 + i * 0.2); b.bar([x, 2.7, 0.4], [x + 0.04, 2.05 - r() * 0.25, 0.48], 0.06, 0.01, 4); }
  }
  // Head: the bell, hung from the bowed neck, with two holes burnt through it.
  b.currentBone = W.head; b.color(OAK); b.path([[0, 3.05, -0.05], [0, 3.32, 0.28], [0, 3.36, 0.5]], 0.12, 5);
  b.color(0x6f7f57); b.spin([0, 3.3, 0.5], [0, -1, 0], [[0, 0.1], [0.06, 0.24], [0.22, 0.33], [0.5, 0.38], [0.64, 0.45], [0.72, 0.54]], 12, [1.2, 1.1, 1, 0.9, 1.15]);
  b.color(0xb08a3c); b.bar([0, 2.94, 0.5], [0, 2.89, 0.5], 0.375, 0.382, 12, false); b.bar([0, 2.62, 0.5], [0, 2.575, 0.5], 0.535, 0.55, 12, false);
  b.color(0x120a08); b.disc([0, 2.62, 0.5], [0, -1, 0], 0, 0.5, 10);
  for (const s of [1, -1]) {
    b.color(0x120a08); b.ball([s * 0.17, 2.98, 0.82], 0.105, 0.085, 0.05, 6, 3);
    b.currentBone = W.head + GLOW; b.color(0xffa030); b.ball([s * 0.165, 2.98, 0.855], 0.065, 0.045, 0.035, 6, 3); b.currentBone = W.head;
    b.color(0x55633f); b.bar([s * 0.06, 3.05, 0.86], [s * 0.3, 3.15, 0.79], 0.05, 0.04, 5);
  }
  // A mouth broken out of the bronze, with the fire behind it.
  const lip = (x: number, y: number, out: number): V => [x, y, 0.5 + Math.sqrt(Math.max(0.01, (0.37 + (2.9 - y) * 0.25) ** 2 - x * x)) + out], jag = [2.77, 2.7, 2.79, 2.68, 2.78, 2.69, 2.79, 2.71, 2.76];
  for (let i = 0; i < 8; i++) {
    const x0 = (i - 4) * 0.074, x1 = x0 + 0.074;
    b.color(0x160c08); b.quad(lip(x0, jag[i] + 0.075, 0.012), lip(x1, jag[i + 1] + 0.075, 0.012), lip(x1, jag[i + 1] - 0.045, 0.014), lip(x0, jag[i] - 0.045, 0.014), [0, 0, 1]);
    b.currentBone = W.head + GLOW; b.color(0xff6a1a); b.quad(lip(x0, jag[i] + 0.035, 0.022), lip(x1, jag[i + 1] + 0.035, 0.022), lip(x1, jag[i + 1] - 0.012, 0.024), lip(x0, jag[i] - 0.012, 0.024), [0, 0, 1]); b.currentBone = W.head;
  }
  // The bell cracks as the fight goes on, and burns through the cracks.
  const on = (a: number, y: number): V => { const q = 3.3 - y, R = (q < 0.22 ? 0.24 + (q - 0.06) * 0.56 : q < 0.5 ? 0.33 + (q - 0.22) * 0.18 : q < 0.64 ? 0.38 + (q - 0.5) * 0.5 : 0.45 + (q - 0.64) * 1.1) + 0.012; return [Math.sin(a) * R, y, 0.5 + Math.cos(a) * R]; };
  const crack = (part: number, a: number, ys: number[], wide: number): void => {
    b.currentBone = W.head + GLOW * (part + 1);
    for (let i = 0; i + 1 < ys.length; i++) { const x = a + (i % 2 ? 0.16 : -0.1), y = a + (i % 2 ? -0.1 : 0.16), w = wide * (1 - i / ys.length * 0.6); b.color(i % 2 ? 0xffa030 : 0xff6a1a); b.bar(on(x, ys[i]), on(y, ys[i + 1]), w, w * 0.7, 3); }
  };
  crack(1, 0.95, [2.6, 2.74, 2.87, 3.0, 3.13], 0.034); crack(1, -1.9, [2.6, 2.76, 2.92, 3.05], 0.03);
  crack(2, -0.75, [2.6, 2.72, 2.85, 2.97, 3.1, 3.2], 0.042); crack(2, 2.5, [2.6, 2.78, 2.95, 3.12], 0.038); crack(2, 1.7, [2.62, 2.8, 2.94], 0.034);
  // In his last part fire stands out of the crown of it.
  for (let i = 0; i < 5; i++) { const a = i * 1.26, x = Math.sin(a) * 0.17, z = 0.5 + Math.cos(a) * 0.17; b.currentBone = W.head + GLOW * 3; b.color(i % 2 ? 0xffb347 : 0xff5a14); b.bar([x, 3.2, z], [x * 1.5, 3.52 + (i % 3) * 0.12, z - 0.1], 0.1, 0.01, 3); }
  b.currentBone = W.clapper; b.color(IRON); b.bar([0, 2.7, 0.5], [0, 2.42, 0.5], 0.035, 0.05, 5); b.ball([0, 2.38, 0.5], 0.12, 0.12, 0.12, 6, 4);
  // Arms: spars. The left ends in a fist of broken timber, the right in a great iron hook that holds the chain.
  for (const s of [1, -1]) {
    b.currentBone = s > 0 ? W.armL : W.armR; b.color(OAK, 0.9); b.bar([s * 0.85, 2.7, 0.05], [s * 1.12, 1.62, 0.12], 0.2, 0.16, 6); b.color(0xa58a5c); b.bar([s * 0.97, 2.25, 0.08], [s * 1.02, 2.04, 0.1], 0.21, 0.205, 8, false);
    b.currentBone = s > 0 ? W.foreL : W.foreR; b.color(IRON); b.ball([s * 1.12, 1.66, 0.12], 0.2, 0.2, 0.2, 6, 4); b.color(PALE, 0.8); b.bar([s * 1.12, 1.66, 0.12], [s * 1.06, 0.95, 0.38], 0.17, 0.2, 6);
    b.color(IRON); b.bar([s * 1.075, 1.14, 0.31], [s * 1.065, 1.0, 0.36], 0.225, 0.23, 8);
    if (s > 0) { for (let i = 0; i < 4; i++) plank([s * (0.92 + i * 0.1), 0.98, 0.34 + (i % 2) * 0.12], [s * (0.86 + i * 0.12), 0.56 - (i % 2) * 0.1, 0.5 + (i % 2) * 0.12], 0.1, i % 2 ? PALE : WET); }
    else { b.color(RUST); b.ball([HAND[0], HAND[1] + 0.1, HAND[2]], 0.19, 0.19, 0.19, 6, 4); }
  }
  // Legs: stumps of mast, splayed at the foot.
  for (const s of [1, -1]) {
    b.currentBone = s > 0 ? W.legL : W.legR; b.color(OAK, 0.85); b.bar([s * 0.38, 1.45, 0], [s * 0.44, 0.72, 0.06], 0.22, 0.19, 6);
    b.currentBone = s > 0 ? W.shinL : W.shinR; b.color(WET, 1.2); b.bar([s * 0.44, 0.78, 0.06], [s * 0.46, 0.08, 0.02], 0.2, 0.26, 6); b.color(IRON); b.bar([s * 0.445, 0.6, 0.05], [s * 0.45, 0.48, 0.045], 0.225, 0.235, 8, false);
    for (let i = 0; i < 3; i++) plank([s * 0.46 + (i - 1) * 0.15, 0.12, 0.05], [s * 0.47 + (i - 1) * 0.22, 0.06, 0.48], 0.09, i === 1 ? PALE : OAK);
  }
  // The anchor, its ring at the origin and its flukes down and forward along +z, so it can be thrown straight ahead.
  b.currentBone = W.anchor; b.color(IRON, 1.15); b.bar([0, 0, 0.1], [0, 0, 1.25], 0.085, 0.105, 6); b.color(PALE, 0.8); b.bar([-0.42, 0, 0.3], [0.42, 0, 0.3], 0.08, 0.08, 5);
  b.color(IRON, 1.15); for (const s of [1, -1]) { b.path([[0, 0, 1.28], [s * 0.36, 0, 1.14], [s * 0.6, 0, 0.84]], 0.095, 6); b.color(RUST, 1.1); b.quad([s * 0.42, 0, 0.92], [s * 0.6, 0.14, 0.78], [s * 0.72, 0, 0.5], [s * 0.6, -0.14, 0.78], [s, 0, 0]); b.quad([s * 0.42, 0, 0.92], [s * 0.6, 0.14, 0.78], [s * 0.72, 0, 0.5], [s * 0.6, -0.14, 0.78], [-s, 0, 0]); b.color(IRON, 1.15); }
  b.color(RUST); b.path([[0, 0.11, 0.02], [0, 0, -0.1], [0, -0.11, 0.02], [0, 0, 0.12], [0, 0.11, 0.02]], 0.035, 4);
  // One metre of chain along +z, stretched to fit. Flat links, turned a quarter each time.
  b.currentBone = W.chain; for (let i = 0; i < 8; i++) { b.color(i % 2 ? RUST : IRON, 1.1); const z = i / 8; if (i % 2) b.boxAt(0.12, 0.035, 0.15, 0, 0, z + 0.0625, 0, 0); else b.boxAt(0.035, 0.12, 0.15, 0, 0, z + 0.0625, 0, 0); }
  return finish(b);
}

/** Split the glowing corners out into an attribute of their own. */
function finish(b: Builder): THREE.BufferGeometry {
  const g = b.build(true), bone = g.getAttribute('skinIndex') as THREE.BufferAttribute, glow = new Float32Array(bone.count);
  for (let i = 0; i < bone.count; i++) if (bone.getX(i) >= GLOW) { glow[i] = Math.floor(bone.getX(i) / GLOW); bone.setX(i, bone.getX(i) % GLOW); }
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
  g.deleteAttribute('uv');
  return g;
}

export interface GuardView {
  act: number; /** Seconds into the act, on the shared clock. */ age: number; speed: number; hp: number; time: number;
  /** Which part of the fight he is in, how many seconds this warning is drawn out, how far his leap goes or his chain is out, and whether somebody is on the end of it. */
  part?: number; hold?: number; out?: number; caught?: boolean;
}
/** A warning drawn out hangs at its height, and then goes on as ever. */
const paced = (age: number, wind: number, hold: number): number => (age < wind * 0.8 ? age : Math.max(wind * 0.8, age - hold));

const kinds: { geometry: THREE.BufferGeometry; joints: Joint[] }[] = [];
const ease = (t: number): number => smoothstep(0, 1, t);
/** Up while `t` runs from a to b, held, and down again from c to d. */
const hump = (t: number, a: number, b: number, c: number, d: number): number => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));

export class GuardMesh {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly kind: number;
  /** Where the anchor's head is, in the guardian's own space, for the dust it throws up. */
  readonly anchorAt = new THREE.Vector3();
  private bones: THREE.Bone[];
  private rest: THREE.Vector3[];
  private rot: Float32Array; private want: Float32Array;
  private lift = 0; private tilt = 0; private stride = 0; private light = 0; private flash = 0; private was = 1; private sunk = 0;
  private u = { uGlow: { value: 0 }, uHurt: { value: 0 }, uPart: { value: 0 } };
  /** Turned right round on the spot, on top of the way it faces. And where a blow holds the anchor: how far out, which way and how high. */
  private spun = 0; private swing: { out: number; way: number; high: number } | undefined; private ring3 = { out: 0, way: 0, high: 0 };
  private low = 0; private sag = 0;
  private held = new THREE.Vector3(); private hand = new THREE.Vector3(); private to = new THREE.Vector3();

  constructor(kind: number, env: Env) {
    this.kind = kind;
    kinds[kind] ??= kind === GUARD.SKULLBACK ? { geometry: skullback(), joints: SKULL_JOINTS } : { geometry: bellwarden(), joints: WARDEN_JOINTS };
    const { geometry, joints } = kinds[kind];
    this.bones = joints.map(() => new THREE.Bone());
    this.rest = joints.map(([x, y, z, parent]) => { const p = parent >= 0 ? joints[parent] : [0, 0, 0]; return new THREE.Vector3(x - p[0], y - p[1], z - p[2]); });
    joints.forEach(([, , , parent], i) => { this.bones[i].position.copy(this.rest[i]); if (parent >= 0) this.bones[parent].add(this.bones[i]); });
    this.rot = new Float32Array(joints.length * 3); this.want = new Float32Array(joints.length * 3);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { uTime: env.u.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vRest; uniform float uPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = step(0.5, glow); vRest = position;\nif (glow > uPart + 1.5) transformed = vec3(0.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec3 vRest; uniform float uGlow, uHurt, uTime;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float flick = 0.86 + 0.14 * sin(uTime * 11.0 + vRest.x * 9.0 + vRest.y * 7.0) * sin(uTime * 6.3 + vRest.z * 8.0);
          totalEmissiveRadiance += vColor.rgb * vGlow * uGlow * 3.4 * flick + vec3(1.0, 0.45, 0.25) * uHurt * 0.55;
          diffuseColor.rgb *= mix(1.0, 0.16, vGlow);`);
    };
    mat.customProgramCacheKey = () => 'guard';
    this.mesh = new THREE.SkinnedMesh(geometry, mat);
    for (const b of this.bones) if (!b.parent) this.mesh.add(b);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Wide enough for the thrown anchor, and set once so it is never worked out from the bones.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), kind === GUARD.SKULLBACK ? 3.2 : SWEEP.pull + 2);
    this.group.add(this.mesh);
  }
  get triangles(): number { return this.mesh.geometry.getAttribute('position').count / 3; }

  animate(v: GuardView, dt: number): void {
    this.want.fill(0);
    const part = v.part ?? 0, b = blowOf(v.act, part), k = GUARDS[this.kind], real = v.age, awake = v.act === ACT.COVER ? 0.35 : v.act >= ACT.HUNTING && v.act !== ACT.DEAD ? 1 : v.act === ACT.WAKING ? smoothstep(0.1, 0.9, v.age / k.wake) : 0;
    // A blow is timed exactly; everything else is eased.
    if (b && v.hold) v.age = paced(v.age, b.wind, v.hold);
    this.spun = 0; this.swing = undefined; this.u.uPart.value = part;
    let snap = v.act === ACT.WAKING ? 7 : 11;
    if (b) snap = v.age > b.wind - 0.05 && v.age < b.wind + b.strike + 0.12 ? 38 : 16;
    this.stride += dt * v.speed;
    if (this.kind === GUARD.SKULLBACK) this.crab(v, awake, b); else this.warden(v, awake, dt, b);

    // The light in it: out, a flicker, steady, and blazing before a blow.
    const breath = 0.5 + 0.5 * Math.sin(v.time * 1.4);
    const glow = v.act === ACT.DEAD ? Math.max(0, 0.7 - v.age * 0.8) : v.act === ACT.ASLEEP ? (this.kind === GUARD.BELLWARDEN ? 0.05 + breath * 0.05 : 0.015) : v.act === ACT.STIRRING ? 0.3 + 0.25 * Math.sin(v.time * 9) * Math.sin(v.time * 5.3) : v.act === ACT.COVER ? 0.35 : 0.75 + awake * 0.35 + part * 0.25 + this.sag * (0.9 + 0.5 * Math.sin(v.time * 6)) + (b ? hump(v.age, 0, b.wind * 0.7, b.wind + b.strike, b.wind + b.strike + 0.4) * 1.5 : 0);
    this.light += (glow - this.light) * (1 - Math.exp(-dt * (b ? 14 : 7)));
    this.u.uGlow.value = this.light;
    if (v.hp < this.was - 0.003) this.flash = 1;
    this.was = v.hp;
    this.flash *= Math.exp(-dt * 11);
    this.u.uHurt.value = this.flash;

    const e = 1 - Math.exp(-dt * snap);
    for (let i = 0; i < this.rot.length; i++) this.rot[i] += (this.want[i] - this.rot[i]) * e;
    for (let i = 0; i < this.bones.length; i++) { if (this.kind === GUARD.BELLWARDEN && (i === W.anchor || i === W.chain)) continue; this.bones[i].rotation.set(this.rot[i * 3], this.rot[i * 3 + 1], this.rot[i * 3 + 2]); }
    const root = this.bones[0];
    root.position.y += (this.rest[0].y + this.lift - root.position.y) * e;
    root.rotation.x += this.tilt; root.rotation.y += this.spun;
    // Jolted by a hit.
    root.position.z = this.rest[0].z - this.flash * 0.14;
    if (this.kind === GUARD.BELLWARDEN) this.haul(v, dt, b, part);
    v.age = real;
    // Dead, it lies a while and then sinks into the ash.
    this.sunk = v.act === ACT.DEAD ? smoothstep(14, 22, v.age) : 0;
    this.mesh.position.y = -this.sunk * 1.8;
    this.group.visible = this.sunk < 1;
  }
  private set(bone: number, x: number, y = 0, z = 0): void { this.want[bone * 3] = x; this.want[bone * 3 + 1] = y; this.want[bone * 3 + 2] = z; }

  private crab(v: GuardView, awake: number, b: Blow | undefined): void {
    const t = v.time, go = clamp(v.speed / 5, 0, 1), dead = v.act === ACT.DEAD ? ease(v.age / 0.5) : 0;
    const down = 1 - awake;
    // Asleep, the skull lies on the ash with everything folded under it.
    this.lift = -0.6 * down * (1 - dead) + Math.abs(Math.sin(this.stride * 2.4)) * 0.06 * go + (awake ? Math.sin(t * 2.6) * 0.02 : 0) - dead * 0.6;
    this.tilt = 0;
    let rear = 0, reachOut = 0, open = 0.25 + 0.12 * Math.sin(t * 3), chomp = 0.15 + 0.12 * Math.sin(t * 7) * awake, roll = Math.sin(this.stride * 2.4) * 0.07 * go;
    if (v.act === ACT.STIRRING) { roll = Math.sin(t * 21) * 0.025; this.lift += 0.05; }
    if (v.act === ACT.WAKING) { rear = hump(v.age, 0.5, 0.8, 0.95, 1.2) * 0.35; open = 0.9; reachOut = hump(v.age, 0.5, 0.8, 0.95, 1.2) * 0.8; }
    if (b && v.act === ACT.SNAP) {
      // Claws drawn wide and high, then clapped together in front.
      const up = hump(v.age, 0, b.wind * 0.7, b.wind - 0.04, b.wind + 0.06), hit = hump(v.age, b.wind - 0.02, b.wind + 0.08, b.wind + b.strike + 0.15, b.wind + b.strike + 0.5);
      rear = up * 0.3 - hit * 0.2; reachOut = up * 1.05 - hit * 0.65; open = up * 1 - hit * 0.3; chomp += hit * 0.5;
    } else if (b && v.act === ACT.RAKE) {
      // Gathers itself the wrong way round, both claws out level, and goes right round on the spot.
      const coil = hump(v.age, 0, b.wind * 0.6, b.wind - 0.04, b.wind + 0.05), s = clamp((v.age - b.wind) / b.strike, 0, 1), out = hump(v.age, b.wind * 0.3, b.wind * 0.8, b.wind + b.strike, b.wind + b.strike + 0.3);
      this.spun = -coil * 0.9 + leap(s) * Math.PI * 2 * (v.age < b.wind + b.strike + 0.3 ? 1 : 0); this.lift -= coil * 0.2; reachOut = out * 1.25; open = 1; roll += coil * 0.16;
    } else if (b && v.act === ACT.BALK) {
      // Up on its back legs, claws wide, and away from you.
      const up = hump(v.age, 0, b.wind * 0.6, b.wind, b.wind + b.strike), hop = Math.sin(Math.PI * clamp((v.age - b.wind) / b.strike, 0, 1));
      rear = up * 0.55; reachOut = up * 1.2; open = 1; chomp += up * 0.6; this.lift += hop * 0.35 + up * 0.12;
    } else if (b) {
      // Sinks low and shivers, then flies.
      const s = (v.age - b.wind) / b.strike, coil = hump(v.age, 0, b.wind * 0.6, b.wind - 0.05, b.wind), air = s > 0 && s < 1 ? Math.sin(Math.PI * leap(s)) : 0, flat = hump(v.age, b.wind + b.strike * 0.9, b.wind + b.strike + 0.06, b.wind + b.strike + 0.6, b.wind + b.strike + b.rest);
      this.lift += -coil * 0.32 + air * 1.15 - flat * 0.34; rear = coil * -0.14 + air * 0.5 - flat * 0.1; roll += coil * Math.sin(t * 46) * 0.03;
      reachOut = coil * 0.6 + air * 0.9 - flat * 0.1; open = 0.3 + air * 0.9;
    }
    if (dead) { rear = 0; reachOut = -0.3; open = 0; chomp = 0; roll = 0.42 * dead; }
    this.set(S.root, -rear, 0, roll);
    this.set(S.skull, v.act === ACT.HUNTING || b ? 0.06 + Math.sin(t * 3.1) * 0.025 : 0.02 * Math.sin(t * 1.4) - down * 0.07, awake && !b ? Math.sin(t * 1.3) * 0.08 : 0);
    this.set(S.jaw, -chomp);
    // Folded right away under the bone while it sleeps.
    const fold = down * (1 - dead), small = 1 - fold * 0.72;
    for (const i of [S.armL, S.armR]) this.bones[i].scale.setScalar(small);
    for (let i = 0; i < 6; i++) this.bones[S.leg + i * 2].scale.setScalar(small);
    // Positive turns about y carry the left claw outward.
    this.set(S.armL, -0.12 - reachOut * 0.75 + fold * 0.25, reachOut * 0.55 - 0.1 - fold * 0.9, 0); this.set(S.armR, -0.12 - reachOut * 0.75 + fold * 0.25, -(reachOut * 0.55 - 0.1 - fold * 0.9), 0);
    this.set(S.clawL, -reachOut * 0.4, -0.35 - reachOut * 0.25 - fold * 0.6); this.set(S.clawR, -reachOut * 0.4, 0.35 + reachOut * 0.25 + fold * 0.6);
    this.set(S.tipL, -open * 0.75); this.set(S.tipR, -open * 0.75);
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? 1 : -1, n = i % 3, bone = S.leg + (s > 0 ? 0 : 6) + n * 2, ph = this.stride * 2.4 + (n + (s > 0 ? 0 : 1)) * Math.PI, sw = Math.sin(ph) * 0.42 * go, up = Math.max(0, Math.cos(ph)) * 0.4 * go;
      // Legs reach further down as the body rises, and curl under as it sinks.
      const bend = clamp(-this.lift, -1.2, 0.6);
      this.set(bone, 0, -s * sw + fold * s * (n - 1) * 0.3, s * (up + bend * 0.75 - dead * 0.7 - rear * (n === 0 ? 0.7 : -0.3)));
      this.set(bone + 1, 0, 0, s * (-up * 0.6 - bend * 0.55 - fold * 0.75 - dead * 1.2));
    }
  }

  private warden(v: GuardView, awake: number, dt: number, b: Blow | undefined): void {
    let go = clamp(v.speed / 3.6, 0, 1);
    const t = v.time, down = 1 - awake, dead = v.act === ACT.DEAD ? ease(v.age / 0.9) : 0, ph = this.stride * 1.55, s = Math.sin(ph), c = Math.cos(ph);
    // Asleep it kneels in a heap, bell bowed to the ground: a wreck like any other.
    this.lift = -0.92 * down * (1 - dead) - dead * 1.12 - Math.abs(s) * 0.1 * go; this.tilt = 0;
    let bow = 0.12 + down * 0.62 + go * 0.12 + Math.sin(t * 1.3) * 0.02, twist = -s * 0.13 * go, armL = s * 0.45 * go, armR = -s * 0.18 * go, outL = 0.16, outR = -0.18, foreL = -0.35, foreR = -0.3, nod = 0.1 + down * 0.45 + Math.sin(t * 2.6) * 0.03, sway = c * 0.05 * go, ring = Math.sin(ph * 2) * 0.35 * go;
    if (v.act === ACT.STIRRING) { nod += Math.sin(t * 13) * 0.05; ring = Math.sin(t * 13) * 0.3; }
    if (v.act === ACT.WAKING) { const roar = hump(v.age, 1.1, 1.5, 1.9, 2.2); bow -= roar * 0.5; nod -= roar * 0.5; outL += roar * 0.7; outR -= roar * 0.7; ring = Math.sin(v.age * 15) * 0.8; }
    if (v.act === ACT.SEARCHING) nod = 0.05, twist = Math.sin(v.age * 1.9) * 0.5;
    this.sag += ((v.act === ACT.REELING || (b?.open && v.age > b.wind + b.strike + 0.1 && v.age < b.wind + b.strike + b.rest - 0.35) ? 1 : 0) - this.sag) * (1 - Math.exp(-dt * 11)); this.low = 0;
    const T = b ? v.age - b.wind : 0, S = b?.strike ?? 1, beat = b?.beat ?? 1, after = b ? hump(v.age, b.wind + S - 0.02, b.wind + S + 0.08, b.wind + S + b.rest * 0.55, b.wind + S + b.rest) : 0, hold = this.ring3;
    if (b && v.act === ACT.SMASH) {
      // The anchor goes up over its head in both hands, hangs there, and comes down.
      const up = hump(v.age, 0, b.wind * 0.62, b.wind - 0.06, b.wind + 0.05), hit = hump(v.age, b.wind - 0.04, b.wind + 0.08, b.wind + b.strike + 0.55, b.wind + b.strike + b.rest);
      bow += -up * 0.52 + hit * 0.62; nod += up * 0.2 - hit * 0.3; armR = -up * 2.85 - hit * 1.02; armL = -up * 2.6 - hit * 0.95; outL = 0.16 - up * 0.5; outR = -0.18 + up * 0.42; foreR = -0.3 - up * 0.35 + hit * 0.2; foreL = -0.35 - up * 0.4 + hit * 0.2; this.lift -= hit * 0.34; ring = hit * Math.sin(v.age * 30);
    } else if (b && v.act === ACT.FEINT) {
      // Up it goes as if to fall, and he thinks better of it.
      const up = hump(v.age, 0, b.wind * 0.8, b.wind, b.wind + S);
      bow -= up * 0.42; nod += up * 0.2; armR = -up * 2.4; armL = -up * 2.1; outL = 0.16 - up * 0.5; outR = -0.18 + up * 0.42; foreR = -0.3 - up * 0.35; foreL = -0.35 - up * 0.4;
    } else if (b && v.act === ACT.REAP) {
      // Low and wound right round to his left, and then level, all the way about him.
      const wind = hump(v.age, 0, b.wind * 0.7, b.wind - 0.04, b.wind + 0.05), k = clamp(T / S, 0, 1);
      this.spun = -wind * 1.3 + (T > 0 && T < S + 0.4 ? leap(k) * Math.PI * 2 : 0); bow += wind * 0.35 + after * 0.2; armR = -0.95; outR = -0.75; foreR = -0.1; armL = 0.5 * wind; this.low = -0.28 * Math.max(wind, T > 0 && T < S ? 1 : 0); sway += wind * 0.12;
      if (v.age > b.wind * 0.35 && T < S + 0.15) { hold.out = T < 0 ? 2.2 : 3.6; hold.way = -0.5; hold.high = 0.42; this.swing = hold; }
    } else if (b && v.act === ACT.RUSH) {
      // Bell down like a bull, one foot scraping. Then the whole weight of him.
      const crouch = hump(v.age, 0, b.wind * 0.5, b.wind, b.wind + 0.1), run = hump(T, -0.02, 0.06, S, S + 0.25);
      if (run > 0.5) this.stride += dt * 12;
      const ph2 = this.stride * 1.55; bow += crouch * 0.62 + run * 0.85; nod += 0.25 * (crouch + run); armL = 0.95 * (crouch * 0.6 + run); armR = 1.05 * (crouch * 0.6 + run); outL = 0.5; outR = -0.5; this.low = -crouch * 0.3 - Math.abs(Math.sin(ph2)) * 0.12 * run; ring = Math.sin(v.age * 26) * 0.7 * Math.max(run, crouch * 0.4); twist = crouch * Math.sin(v.age * 14) * 0.07; go = Math.max(go, run);
    } else if (b && v.act === ACT.RAMPAGE) {
      // Both hands on the shank. Roars, and then stamps after you: left, right, left, each swing drawn back before it comes.
      const up = hump(v.age, 0, b.wind * 0.6, b.wind - 0.05, b.wind + 0.1), n = Math.floor(Math.max(0, T) / beat), q = (Math.max(0, T) % beat) / beat, side = n % 2 ? 1 : -1, busy = T > 0 && T < S ? 1 : 0;
      const across = side * (q < 0.62 ? -1 + 0.15 * q : -0.9 + 2 * leap((q - 0.62) / 0.38));
      bow += -up * 0.5 + busy * 0.3; nod -= up * 0.4; twist = busy * across * 0.85; armR = -up * 2.7 - busy * 1.25; armL = -up * 2.5 - busy * 1.2; outL = 0.16 - (up + busy) * 0.45; outR = -0.18 + (up + busy) * 0.45; foreR = -0.45; foreL = -0.5; ring = Math.sin(v.age * 24) * 0.6; this.low = -busy * 0.18 - busy * Math.abs(Math.sin(q * Math.PI)) * 0.1;
      if (busy) { this.stride += dt * 4.5; go = 0.8; hold.way = across * 1.5; hold.out = 2.5 + 0.7 * Math.sin(Math.PI * clamp((q - 0.62) / 0.38, 0, 1)); hold.high = q < 0.62 ? 1.9 : 1.9 - 1.3 * Math.sin(Math.PI * (q - 0.62) / 0.38); this.swing = hold; }
    } else if (b && v.act === ACT.LEAP) {
      // Down on his haunches, up out of sight, and down with both feet and the anchor.
      const coil = hump(v.age, 0, b.wind * 0.7, b.wind - 0.05, b.wind + 0.05), k = clamp(T / S, 0, 1), air = T > 0 && T < S ? Math.sin(Math.PI * k) : 0;
      this.low = -coil * 0.75 + air * 4.4 - after * 0.55; bow += coil * 0.5 + air * -0.3 + after * 0.6; armR = coil * 0.9 - air * 2.7 - after * 0.9; armL = coil * 0.9 - air * 2.5 - after * 0.9; outL = 0.4; outR = -0.4; nod -= air * 0.2; ring = Math.sin(v.age * 20) * air;
    } else if (b && v.act === ACT.WHIRL) {
      // Leans back against the weight of it and turns, faster and faster, with all his chain out.
      const up = smoothstep(0, b.wind, v.age);
      this.spun = up * up * Math.PI * 2 + Math.max(0, T) / beat * Math.PI * 2; bow += -0.12 + 0.1 * Math.sin(t * 3); armR = -1.25 * up; armL = -1.15 * up; outL = 0.16 - up * 0.4; outR = -0.18 + up * 0.4; foreR = foreL = -0.12; ring = 0.7 * up; this.low = -0.24 * up; go = 0;
      hold.out = 1.2 + 3.1 * up; hold.way = 0; hold.high = 0.35 + 0.95 * up; this.swing = hold;
    } else if (b && v.act === ACT.FLING) {
      // One more time round, high, and let it all go.
      const wind = clamp(v.age / b.wind, 0, 1), k = clamp(T / S, 0, 1), on = T < S + 0.1;
      this.spun = (wind + leap(k)) * Math.PI * 2; armR = -1.25 - wind * (on ? 0.8 : 0); armL = -1.15 - wind * (on ? 0.8 : 0); outL = -0.2; outR = 0.2; bow -= on ? wind * 0.25 : 0; ring = 0.8;
      if (on) { hold.out = 4.3 + 1.6 * k; hold.way = 0; hold.high = T < 0 ? 1.3 + 1.7 * wind : 3 - 2.6 * k; this.swing = hold; }
    } else if (b && v.act === ACT.RING) {
      // The anchor straight up by its ring in both hands, held there, and driven down into the ground before his feet.
      const up = hump(v.age, 0, b.wind * 0.6, b.wind - 0.05, b.wind + 0.03), hit = hump(T, -0.03, 0.05, 0.9, S + b.rest);
      bow += -up * 0.45 + hit * 0.7; nod += up * -0.25; armR = -up * 2.95 - hit * 0.7; armL = -up * 2.95 - hit * 0.7; outL = 0.16 - (up + hit) * 0.5; outR = -0.18 + (up + hit) * 0.5; this.low = up * 0.12 - hit * 0.5; ring = hit * Math.sin(v.age * 34) * 0.8;
    } else if (b && v.act === ACT.TURN) {
      // Something gives inside the bell. He folds round it, shaking, and then throws his head back and his arms wide.
      const pain = hump(v.age, 0, 0.25, b.wind * 0.72, b.wind - 0.05), roar = hump(v.age, b.wind - 0.12, b.wind + 0.03, b.wind + 0.45, b.wind + b.rest);
      bow += pain * 0.75 - roar * 0.75; nod += pain * 0.5 - roar * 0.7; armL = -pain * 1.9 - roar * 0.5; armR = -pain * 1.7 - roar * 0.5; outL = 0.16 - pain * 0.5 + roar * 1.35; outR = -0.18 + pain * 0.5 - roar * 1.35; foreL = -0.35 - pain * 1.5; foreR = -0.3 - pain * 1.4; this.low = -pain * 0.55 + roar * 0.12; sway += Math.sin(t * 47) * 0.04 * pain; ring = Math.sin(v.age * 40);
    } else if (b) {
      // Winds right round, slings, and hauls it back hand over hand.
      const back = hump(v.age, 0, b.wind * 0.65, b.wind - 0.08, b.wind + 0.04), out = hump(v.age, b.wind - 0.05, b.wind + 0.1, b.wind + b.strike + 0.35, b.wind + b.strike + b.rest), pull = out * Math.max(0, Math.sin(v.age * 9)) * (v.age > b.wind + b.strike + 0.3 ? 1 : 0);
      twist = -back * 0.95 + out * 0.55 - pull * 0.3; armR = back * 0.7 - out * 1.45 + pull * 0.4; outR = -0.18 - back * 0.9 + out * 0.1; foreR = -0.2 - back * 0.3 + out * 0.15; armL = -back * 0.9 + out * 0.3; bow += out * 0.22; nod -= back * 0.15; sway -= back * 0.08; ring = Math.sin(v.age * 12) * 0.4;
    }
    // Opened: on his knees with his head hung out before him, and the fire showing.
    const g = this.sag;
    if (g > 0.01) { this.low -= g * 0.62; bow += (0.78 + Math.sin(t * 2.2) * 0.04 - bow) * g; nod += (0.28 - nod) * g; armL += (-0.55 - armL) * g; armR += (-0.45 - armR) * g; outL += (0.35 - outL) * g; outR += (-0.35 - outR) * g; twist *= 1 - g; ring = Math.sin(t * 3) * 0.5 * g; }
    if (v.act === ACT.COVER) { armL = armR = -1.9; foreL = foreR = -1.5; outL = -0.3; outR = 0.3; bow = 0.95; nod = 0.5; }
    this.lift += this.low;
    if (dead) { bow = 1.15 * dead; nod = 0.5; armL = -0.4; armR = -0.5; outL = 0.7; outR = -0.7; twist = 0.2; ring = 0; sway = 0.12 * dead; }
    this.set(W.hips, 0, twist * 0.35, sway); this.set(W.chest, bow, twist * 0.65); this.set(W.head, nod - bow * 0.55, twist * -0.5, 0); this.set(W.clapper, ring, 0, ring * 0.4);
    this.set(W.armL, armL - bow * 0.5, 0, outL); this.set(W.armR, armR - bow * 0.5, 0, outR); this.set(W.foreL, foreL); this.set(W.foreR, foreR);
    const kneel = Math.max(down, dead, g * 0.8, clamp(-this.low * 0.9, 0, 0.7)), hit = b && v.act === ACT.SMASH ? hump(v.age, b.wind - 0.04, b.wind + 0.08, b.wind + b.strike + 0.55, b.wind + b.strike + b.rest) : 0, brace = b ? 0.2 : 0, s2 = Math.sin(this.stride * 1.55), c2 = Math.cos(this.stride * 1.55);
    this.set(W.legL, -s2 * 0.55 * go - kneel * 1.35 - hit * 0.6 - brace, 0, 0.05 + kneel * 0.2); this.set(W.legR, s2 * 0.55 * go - kneel * 0.5 - hit * 0.25 + brace, 0, -0.05 - kneel * 0.2);
    this.set(W.shinL, Math.max(0, c2) * 0.75 * go + kneel * 1.7 + hit * 0.85); this.set(W.shinR, Math.max(0, -c2) * 0.75 * go + kneel * 1.9 + hit * 0.75);
  }

  /** The anchor hangs from the hand, goes where a blow sends it, and the chain is drawn tight between. */
  private haul(v: GuardView, dt: number, b: Blow | undefined, part: number): void {
    const a = this.bones[W.anchor], c = this.bones[W.chain];
    this.mesh.updateWorldMatrix(true, false);
    this.bones[0].updateWorldMatrix(true, true);
    this.hand.set(HAND[0] - WARDEN_JOINTS[W.foreR][0], HAND[1] + 0.1 - WARDEN_JOINTS[W.foreR][1], HAND[2] - WARDEN_JOINTS[W.foreR][2]);
    this.mesh.worldToLocal(this.bones[W.foreR].localToWorld(this.hand));
    const pull = v.act === ACT.PULL, out = b && (v.act === ACT.THROW || pull) ? (v.caught && v.out ? v.out : anchorOut(v.age - b.wind, v.act, part)) : 0;
    let pitch = Math.PI / 2, yaw = 0, k = 1 - Math.exp(-dt * 16);
    this.to.copy(this.hand); this.to.y -= 0.12;
    if (this.swing) {
      // Held out from him, level: which way is measured from the way his body is turned just now.
      const w = this.swing, way = w.way + this.spun, reach = Math.max(0.3, w.out - 0.9);
      this.to.set(Math.sin(way) * reach, w.high, Math.cos(way) * reach); pitch = 0; yaw = way; k = 1;
    } else if (b && v.act === ACT.RUSH) { this.to.set(this.hand.x * 1.2, 0.2, -1.1); pitch = 0; yaw = Math.PI; k = 1 - Math.exp(-dt * 14); }
    else if (b && (v.act === ACT.RING || v.act === ACT.LEAP)) {
      const T = v.age - b.wind, land = v.act === ACT.RING ? 0 : b.strike, hit = smoothstep(land - 0.05, land + 0.04, T), done = smoothstep(b.strike + b.rest * 0.5, b.strike + b.rest, T);
      this.to.x *= 0.4; if (hit > 0.5 && done < 0.5) this.to.set(0, 1.25, 1.35);
      pitch = Math.PI / 2 - smoothstep(0, b.wind * 0.6, v.age) * Math.PI * 0.94 * (1 - hit); k = 1 - Math.exp(-dt * 34);
    } else if (b && out > 1.4) { const f = v.age - b.wind < b.strike; this.to.set(0, f ? 1 - 0.75 * (v.age - b.wind) / b.strike : 0.14, out - 1.2); pitch = f ? 0 : 0.12; yaw = f ? 0 : Math.PI; if (!f) this.to.z += 1.2; k = 1; }
    else if (v.act === ACT.SMASH && b) {
      const t = v.age, over = smoothstep(0.1, b.wind * 0.6, t), hit = smoothstep(b.wind - 0.02, b.wind + b.strike * 0.7, t) * (1 - smoothstep(b.wind + b.strike + 0.6, b.wind + b.strike + b.rest, t));
      // Straight up while it hangs over you, then flat out in front.
      pitch = Math.PI / 2 - over * 2.9 * (1 - smoothstep(b.wind + b.strike + 0.6, b.wind + b.strike + b.rest, t)) + hit * 1.75; k = 1 - Math.exp(-dt * 40);
    } else if (v.act === ACT.ASLEEP || v.act === ACT.STIRRING || v.act === ACT.DEAD) { this.to.set(this.hand.x * 0.9, 0.1, this.hand.z + 0.15); pitch = 0.06; yaw = -0.4; }
    // Never through the ground.
    const tip = this.to.y - Math.sin(pitch) * 1.3;
    if (tip < 0.05 && !(v.act === ACT.RING && b)) pitch = Math.asin(clamp((this.to.y - 0.05) / 1.3, -1, 1));
    this.held.lerp(this.to, this.held.lengthSq() ? k : 1);
    a.position.copy(this.held);
    a.rotation.order = 'YXZ';
    a.rotation.x += (pitch - a.rotation.x) * k; a.rotation.y = yaw;
    this.anchorAt.copy(this.held);
    const far = this.held.distanceTo(this.hand);
    c.position.copy(this.hand);
    c.rotation.order = 'YXZ';
    this.to.subVectors(this.held, this.hand);
    c.rotation.set(-Math.atan2(this.to.y, Math.hypot(this.to.x, this.to.z)), Math.atan2(this.to.x, this.to.z), 0);
    c.scale.z = Math.max(0.05, far);
  }
}
