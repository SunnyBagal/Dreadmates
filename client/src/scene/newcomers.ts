import { FRAME, HERO, STATION } from '@dreadmates/shared';
import { B, type Look } from './bones.ts';
import type { Builder, V } from './build.ts';
import type { CrewView } from './crew.ts';

/** Gale, Silk, Saffron, Juno, Marlow and Smoke: what sets each apart from the plain body every pirate has, and how each carries themselves. */

/** Their looks come after the raiders, Bo and the trader in the crew's own list. */
export const NEWCOMERS = 8;
/** Which look a hero wears. */
export const lookOf = (hero: number): number => (hero < HERO.GALE ? Math.max(0, hero - 1) : hero - HERO.GALE + NEWCOMERS);

/** And which hero wears a look, or 0 for a raider, Bo and the trader. */
export const wearerOf = (look: number): number => (look < 4 ? look + 1 : look < NEWCOMERS ? 0 : look - NEWCOMERS + HERO.GALE);

export const LOOKS: readonly Look[] = [
  { skin: 0xa36c49, coat: 0x20385a, trim: 0xe0a63c, legs: 0x1a2136, hair: 0xe9eef2, belly: 0.88 }, // Gale: hair and cloak blown to one side, the star of a compass behind her, lightning
  { skin: 0xe3c7ab, coat: 0x47245f, trim: 0xd9b64a, legs: 0x18121e, hair: 0x18121b, belly: 0.84 }, // Silk: a collar like bat's wings, a stovepipe hat, half a cracked mask
  { skin: 0x8a5436, coat: 0xeaa92c, trim: 0xf6ecdb, legs: 0x8f2f2c, hair: 0x2a1512, belly: 1 }, // Saffron: a mane of dark waves under a scarf, a laced bodice, swinging skirts, a copper pot
  { skin: 0xdba27a, coat: 0xc93f7c, trim: 0x5ec0a5, legs: 0x4a3b63, hair: 0x5f2c17, belly: 0.9 }, // Juno: a long swept ponytail, leather straps, somebody's carpet on her back
  { skin: 0xc48b68, coat: 0x2f4d52, trim: 0xe6dcc3, legs: 0x23282b, hair: 0x8e9092, belly: 1.16 }, // Marlow: the jaw of a whale over her shoulders, his ribs on her chest, irons on her back
  { skin: 0xc08a62, coat: 0x443f4c, trim: 0xff7a2a, legs: 0x131116, hair: 0x1a171c, belly: 0.86 }, // Smoke: a hood like a spearhead, a storm lantern for a face, a burnt coat with smoke climbing off it
];
/** How wide and how tall each stands. */
export const BUILDS: readonly (readonly [number, number])[] = [[0.98, 1.12], [0.93, 1.06], [1, 1.02], [0.95, 0.98], [1.12, 1.16], [0.96, 1.08]];

const GALE = 0, SILK = 1, SAFFRON = 2, MARLOW = 4;
const ring = (n: number, i: number, r: number): [number, number] => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r];

/** A sheet hung from one curved edge to another, seen from both sides. */
function cloth(b: Builder, top: V[], foot: V[], hex: number, lining: number): void {
  for (let i = 0; i + 1 < top.length; i++) {
    const mid: V = [(top[i][0] + foot[i + 1][0]) / 2, 0, (top[i][2] + foot[i + 1][2]) / 2], fold = i % 2 ? 0.86 : 1.06;
    b.color(hex, fold); b.quad(top[i], top[i + 1], foot[i + 1], foot[i], mid);
    const inn = (p: V): V => [p[0] * 0.975, p[1], p[2] * 0.975];
    b.color(lining, fold); b.quad(inn(top[i]), inn(top[i + 1]), inn(foot[i + 1]), inn(foot[i]), [-mid[0], 0, -mid[2]]);
  }
}
/** Points round the back of the body, from one shoulder to the other: `wide` and `deep` from the middle, at a height, the hem waving a little. */
const round = (n: number, wide: number, deep: number, y: number, wave = 0, from = 0.95, to = 2.05): V[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * (i / n)) * Math.PI; return [Math.cos(a) * wide, y + (i % 2 ? wave : -wave), Math.sin(a) * deep]; });

/** The clothes on the chest, under the arms. */
export function chest(b: Builder, n: number, L: Look): void {
  b.currentBone = B.torso; b.color(L.trim);
  if (n === GALE) {
    // A pale scarf wound high, and one row of big buttons.
    b.color(0xe8c95a); for (const y of [0.88, 0.99, 1.1]) b.ball([0.07, y, 0.25], 0.028, 0.028, 0.018, 6, 4);
    b.color(L.trim); b.spin([0, 1.11, 0], [0, 1, 0], [[0, 0.19], [0.07, 0.225], [0.14, 0.17]], 10);
  } else if (n === SILK) {
    // A waistcoat of many diamonds, and a white cravat.
    for (let r = 0; r < 3; r++) for (const s of [-1, 0, 1]) { b.color((r + s) & 1 ? 0xd9c25a : 0xf3ead6); const x = s * 0.09, y = 0.88 + r * 0.095, z = 0.245 - Math.abs(s) * 0.02; b.quad([x, y - 0.05, z], [x + 0.045, y, z], [x, y + 0.05, z], [x - 0.045, y, z], [0, 0, 1]); }
    b.color(0xf6f1e6); b.ball([0, 1.16, 0.15], 0.09, 0.07, 0.06, 7, 4); b.bar([0, 1.14, 0.2], [0, 1.0, 0.25], 0.05, 0.02, 5);
  } else if (n === SAFFRON) {
    // The apron, well used, with a ladle pushed through its string.
    const wrap = (y0: number, r0: number, y1: number, r1: number, half: number): void => {
      const up = round(5, r0, r0, y0, 0, 0.5 - half, 0.5 + half), down = round(5, r1, r1, y1, 0, 0.5 - half, 0.5 + half);
      for (let i = 0; i < 5; i++) { b.color(L.trim, i % 2 ? 0.94 : 1); b.quad(up[i], up[i + 1], down[i + 1], down[i], [up[i][0], 0, 1]); b.quad(up[i], up[i + 1], down[i + 1], down[i], [-up[i][0], 0, -1]); }
    };
    wrap(1.17, 0.275, 0.97, 0.365, 0.17); wrap(0.97, 0.365, 0.83, 0.378, 0.24); wrap(0.83, 0.385, 0.46, 0.42, 0.27);
    b.color(0xb5502c); b.ball([0.1, 0.66, 0.392], 0.05, 0.035, 0.012, 6, 4); b.ball([-0.1, 0.9, 0.36], 0.035, 0.045, 0.012, 6, 4);
  } else if (n === MARLOW) {
    // An oilskin smock laced up the front, a wide belt, and a coil of whale line at the hip.
    b.color(0x39535a); b.spin([0, 0.8, 0], [0, -1, 0], [[0, 0.33], [0.16, 0.37]], 10);
    b.color(L.trim); for (let i = 0; i < 4; i++) for (const s of [1, -1]) b.bar([s * 0.05, 0.9 + i * 0.075, 0.318 - i * 0.017], [-s * 0.05, 0.945 + i * 0.075, 0.314 - i * 0.017], 0.01, 0.01, 4);
    b.color(0xc09a5c); for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) { const [y, z] = ring(9, i, 0.13 - k * 0.012), [y1, z1] = ring(9, i + 1, 0.13 - k * 0.012), x = -0.36 - k * 0.035; b.bar([x, 0.66 + y, z], [x, 0.66 + y1, z1], 0.022, 0.022, 4, false); }
  } else {
    // A short waistcoat over a striped shirt.
    b.color(0xf6ead0); b.boxAt(0.2, 0.32, 0.04, 0, 0.98, 0.215, 0, 0.012);
    b.color(L.trim); for (const y of [0.88, 0.96, 1.04]) b.boxAt(0.205, 0.035, 0.045, 0, y, 0.217, 0, 0.004);
    b.color(0xf4c84a); b.bar([0, 0.72, 0], [0, 0.8, 0], 0.275, 0.27, 10, false); b.bar([-0.22, 0.76, 0.1], [-0.3, 0.42, 0.14], 0.06, 0.035, 5);
  }
}

/** Hair and hats. The plain head is there already. */
export function crown(b: Builder, n: number, L: Look): void {
  b.currentBone = B.head; b.color(L.hair);
  if (n === GALE) {
    // White hair blown back, under a sou'wester whose brim runs long behind.
    b.ball([0, 1.44, -0.05], 0.245, 0.24, 0.215, 10, 6);
    for (const [x, y, z, r] of [[0.1, 1.42, -0.32, 0.085], [-0.1, 1.36, -0.36, 0.09], [0, 1.45, -0.48, 0.07]] as const) b.bar([x * 0.8, y + 0.02, -0.15], [x, y, z], 0.1, r * 0.3, 6);
    b.color(0xe8b93a); b.ball([0, 1.53, -0.02], 0.262, 0.25, 0.262, 12, 6, 0, 0.5);
    const rim: V[] = [], edge: V[] = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2, back = Math.max(0, -Math.sin(a)); rim.push([Math.cos(a) * 0.255, 1.54, Math.sin(a) * 0.255 - 0.02]); edge.push([Math.cos(a) * 0.35, 1.52 - back * 0.13, Math.sin(a) * (0.33 + back * 0.17) - 0.02]); }
    for (let i = 0; i < 16; i++) { b.color(0xe8b93a); b.quad(rim[i], rim[i + 1], edge[i + 1], edge[i], [0, 1, 0]); b.color(0xa87d1f); b.quad(rim[i], rim[i + 1], edge[i + 1], edge[i], [0, -1, 0]); }
    b.color(0x2a3350); b.bar([0, 1.54, -0.02], [0, 1.585, -0.02], 0.266, 0.264, 12, false);
  } else if (n === SILK) {
    // Sleek hair in a tail, a stovepipe hat set crooked, and a mask over one half of the face.
    b.ball([0, 1.44, -0.04], 0.246, 0.24, 0.22, 10, 6); b.bar([0, 1.4, -0.22], [0.03, 1.05, -0.3], 0.065, 0.02, 6);
    const lean: V = [0.13, 1, -0.05], at: V = [0.02, 1.6, -0.01];
    b.color(0x241a2b); b.disc(at, lean, 0, 0.37, 14); b.disc([at[0], at[1] - 0.012, at[2]], [-lean[0], -1, -lean[2]], 0, 0.37, 14);
    b.spin(at, lean, [[0, 0.225], [0.22, 0.205], [0.46, 0.24], [0.46, 0]], 12);
    b.color(0xb5304a); b.spin([at[0], at[1] + 0.012, at[2]], lean, [[0, 0.232], [0.075, 0.226]], 12);
    b.color(0xf4efe4); b.bar([0.23, 1.68, 0.06], [0.33, 1.98, -0.02], 0.035, 0.05, 5); b.ball([0.33, 1.99, -0.02], 0.055, 0.075, 0.04, 6, 4);
    b.color(0xfaf6ec); b.boxAt(0.17, 0.15, 0.03, 0.098, 1.47, 0.232, 0.25, 0.015); b.color(0x18101c); b.ball([0.092, 1.47, 0.252], 0.034, 0.022, 0.014, 6, 4);
    b.color(L.hair); b.bar([-0.02, 1.345, 0.225], [-0.13, 1.375, 0.2], 0.014, 0.003, 4); b.bar([0.02, 1.345, 0.225], [0.13, 1.375, 0.2], 0.014, 0.003, 4);
  } else if (n === SAFFRON) {
    // A bright wrap knotted in front, big gold hoops, and a round face with a wide smile.
    b.ball([0, 1.44, -0.05], 0.245, 0.23, 0.21, 10, 6);
    b.color(0xe2542c); b.ball([0, 1.54, -0.04], 0.275, 0.24, 0.27, 12, 6, 0, 0.55); b.color(0xf6d25a); b.bar([0, 1.54, -0.02], [0, 1.6, -0.03], 0.275, 0.272, 12, false);
    b.color(0xe2542c); b.ball([0, 1.8, -0.08], 0.15, 0.13, 0.15, 9, 6); for (const s of [1, -1]) b.bar([0, 1.63, 0.21], [s * 0.17, 1.74, 0.24], 0.03, 0.055, 5);
    b.color(0xf0bd3c); for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const [y, z] = ring(6, i, 0.055), [y1, z1] = ring(6, i + 1, 0.055); b.bar([s * 0.262, 1.3 + y, z], [s * 0.262, 1.3 + y1, z1], 0.012, 0.012, 4, false); }
    b.color(0xfff6ea); b.boxAt(0.12, 0.032, 0.02, 0, 1.325, 0.21, 0, 0.004);
  } else if (n === MARLOW) {
    // Grey hair in one thick plait over the shoulder, a red watch cap rolled at the brow, and an old scar.
    b.ball([0, 1.44, -0.045], 0.25, 0.235, 0.215, 10, 6);
    const plait: V[] = [[0.17, 1.33, -0.12], [0.25, 1.2, 0.05], [0.24, 1.05, 0.2], [0.21, 0.9, 0.29], [0.2, 0.76, 0.33]]; for (let i = 0; i < 4; i++) { b.color(L.hair, i % 2 ? 0.88 : 1); b.bar(plait[i], plait[i + 1], 0.066 - i * 0.006, 0.05 - i * 0.006, 6); }
    b.color(0xc0392b); b.bar([0.2, 0.79, 0.325], [0.2, 0.73, 0.335], 0.046, 0.046, 6);
    b.color(0xb8382a); b.ball([0, 1.54, -0.03], 0.262, 0.26, 0.255, 12, 6, 0, 0.52); b.color(0x8f281e); b.bar([0, 1.53, -0.02], [0, 1.61, -0.03], 0.272, 0.268, 12, false);
    b.color(0xf0c8a8); b.bar([0.09, 1.5, 0.225], [0.17, 1.35, 0.2], 0.012, 0.009, 4);
  } else {
    // Two great buns with a band between them, and freckles.
    b.ball([0, 1.45, -0.045], 0.25, 0.25, 0.225, 10, 6);
    for (const s of [1, -1]) { b.color(L.hair); b.ball([s * 0.25, 1.68, -0.05], 0.155, 0.15, 0.15, 9, 6); b.color(0xf4c84a); b.bar([s * 0.17, 1.59, -0.04], [s * 0.2, 1.625, -0.045], 0.085, 0.09, 8, false); }
    b.color(L.hair); b.ball([0, 1.6, 0.1], 0.19, 0.075, 0.13, 8, 5);
    b.color(0x5ec0a5); b.bar([0, 1.53, -0.01], [0, 1.585, -0.02], 0.252, 0.243, 12, false);
    b.color(0xb8703f); for (const s of [1, -1]) for (const [x, y] of [[0.12, 1.39], [0.155, 1.405], [0.135, 1.365]]) b.ball([s * x, y, 0.19], 0.011, 0.011, 0.012, 4, 3);
  }
}

/** What each has on their back and at their hip: the outline to know them by from the far end of the sea. */
export function pack(b: Builder, n: number, L: Look): void {
  b.currentBone = B.torso;
  if (n === GALE) {
    // A cloak like a sail with the wind in it, and the navigator's ring standing over the shoulders.
    cloth(b, round(8, 0.27, 0.24, 1.17), round(8, 0.46, 0.46, 0.72, 0.012), L.coat, 0xb9d3e6);
    b.currentBone = B.hips; cloth(b, round(8, 0.46, 0.46, 0.74, 0.012), round(8, 0.66, 0.74, 0.2, 0.04), L.coat, 0xb9d3e6);
    b.currentBone = B.torso;
    b.color(0xe0ad3f); const at: V = [0, 1.34, -0.4];
    for (let i = 0; i < 18; i++) { const [x, y] = ring(18, i, 0.44), [x1, y1] = ring(18, i + 1, 0.44); b.bar([at[0] + x, at[1] + y, at[2]], [at[0] + x1, at[1] + y1, at[2]], 0.03, 0.03, 5, false); }
    b.color(0xb98328); for (let i = 0; i < 12; i++) { const [y, z] = ring(12, i, 0.37), [y1, z1] = ring(12, i + 1, 0.37), k = 0.32; b.bar([at[0] + z * k, at[1] + y, at[2] + z * 0.35], [at[0] + z1 * k, at[1] + y1, at[2] + z1 * 0.35], 0.018, 0.018, 4, false); }
    b.color(0xc9d6df); b.bar([-0.27, 1.07, -0.4], [0.3, 1.64, -0.4], 0.016, 0.016, 5); b.color(0xc93b2b); b.bar([0.25, 1.59, -0.4], [0.38, 1.72, -0.4], 0.055, 0.004, 5);
  } else if (n === SILK) {
    // Swallow tails that swing with the legs, a short cape off one shoulder, and a cane across the back.
    for (const s of [1, -1]) { b.currentBone = s > 0 ? B.legL : B.legR; b.color(L.coat, s > 0 ? 1 : 0.85); b.bar([s * 0.12, 0.76, -0.2], [s * 0.15, 0.12, -0.36], 0.12, 0.012, 5); }
    b.currentBone = B.torso;
    cloth(b, round(5, 0.27, 0.23, 1.18, 0, 1.35, 2.1), round(5, 0.66, 0.46, 0.6, 0.04, 1.35, 2.1), 0x2b1f36, 0xb5304a);
    b.color(L.trim); for (const s of [1, -1]) b.ball([s * 0.3, 1.19, 0], 0.125, 0.04, 0.12, 8, 4);
    b.color(0x1b1512); b.bar([0.44, 0.42, -0.32], [-0.5, 1.54, -0.32], 0.024, 0.028, 5); b.color(0xe8e2d2); b.ball([-0.53, 1.58, -0.32], 0.07, 0.07, 0.07, 7, 5);
  } else if (n === SAFFRON) {
    // The cauldron, mouth outward like a shell, her ladle over it, and a string of onions.
    b.color(0x34343a); b.spin([0, 0.98, -0.2], [0, 0.08, -1], [[0, 0.24], [0.1, 0.42], [0.26, 0.5], [0.36, 0.43], [0.4, 0.48], [0.44, 0.48], [0.44, 0.41]], 14);
    b.color(0x15151a); b.disc([0, 1.01, -0.6], [0, 0.08, -1], 0, 0.42, 14);
    b.color(0x4b4b53); for (const s of [1, -1]) b.bar([s * 0.46, 1.0, -0.42], [s * 0.6, 1.0, -0.42], 0.045, 0.045, 6);
    b.color(0xc9ccd0); b.bar([0.36, 0.7, -0.68], [-0.32, 1.62, -0.5], 0.022, 0.026, 6); b.ball([-0.38, 1.71, -0.48], 0.12, 0.1, 0.12, 9, 6);
    b.color(0xc9ab72); b.bar([0.3, 0.8, 0.12], [0.36, 0.5, 0.16], 0.012, 0.012, 4); for (let i = 0; i < 3; i++) { b.color(i & 1 ? 0xc98aa8 : 0xe0b060); b.ball([0.34 + (i & 1) * 0.03, 0.72 - i * 0.1, 0.16], 0.055, 0.05, 0.055, 6, 4); }
  } else if (n === MARLOW) {
    // The lower jaw of a whale, worn like a yoke: two long bones with teeth in them, rising past her head. And three irons slung across her back.
    for (const s of [1, -1]) {
      const bone: V[] = [[s * 0.09, 0.98, -0.27], [s * 0.36, 1.16, -0.25], [s * 0.55, 1.42, -0.17], [s * 0.55, 1.72, -0.06], [s * 0.4, 1.96, 0.02]];
      for (let i = 0; i < 4; i++) { b.color(L.trim, 1 - i * 0.02); b.bar(bone[i], bone[i + 1], 0.075 - i * 0.012, 0.063 - i * 0.012, 7); }
      b.color(0xfffaec); for (let i = 1; i < 4; i++) for (const k of [0.2, 0.7]) { const p = bone[i], q = bone[i + 1], at: V = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; b.bar(at, [at[0] - s * 0.1, at[1] + 0.045, at[2] + 0.02], 0.026, 0.004, 5); }
    }
    b.color(0x6b4a30); b.boxAt(0.3, 0.16, 0.07, 0, 0.96, -0.29, 0, 0.02); b.bar([-0.26, 1.18, 0.12], [0.24, 0.8, 0.27], 0.028, 0.028, 4);
    for (const [x, lean] of [[-0.1, -0.2], [0, -0.03], [0.1, 0.14]] as const) {
      b.color(0x9a6c3e); b.bar([x - lean, 0.42, -0.37], [x + lean * 1.4, 1.84, -0.39], 0.02, 0.02, 5); b.color(0xc9d2d6); b.bar([x + lean * 1.4, 1.84, -0.39], [x + lean * 1.65, 2.02, -0.39], 0.014, 0.012, 5);
      b.spin([x + lean * 1.65, 2.0, -0.39], [lean * 0.9, 1, 0], [[0, 0.004], [0.02, 0.058], [0.17, 0.002]], 4);
    }
  } else {
    // A pack nearly as big as she is, stuffed with other people's things, and a perch for Figs on the shoulder.
    b.color(0x8a6038); b.ball([0, 0.98, -0.34], 0.3, 0.31, 0.21, 10, 7); b.color(0x6d4727); b.boxAt(0.4, 0.09, 0.32, 0, 1.23, -0.34, 0, 0.03);
    // Somebody's carpet, rolled up and carried crosswise: it is what you see of her from far off.
    b.color(0xb5304a); b.bar([-0.66, 0.74, -0.42], [0.66, 0.74, -0.42], 0.135, 0.135, 10); b.color(0xf0c35a); for (const s of [1, -1]) { b.bar([s * 0.6, 0.74, -0.42], [s * 0.67, 0.74, -0.42], 0.14, 0.14, 10); b.bar([s * 0.24, 0.74, -0.42], [s * 0.29, 0.74, -0.42], 0.142, 0.142, 10, false); }
    b.color(0xb8854c); b.bar([0, 1.32, -0.34], [0, 1.4, -0.34], 0.2, 0.2, 10);
    b.color(0xc9ccd0); b.bar([0.2, 1.2, -0.38], [0.36, 1.56, -0.42], 0.02, 0.028, 6); b.color(0xe8c24a); b.ball([-0.17, 1.33, -0.42], 0.08, 0.1, 0.08, 7, 5); b.color(0xb5304a); b.bar([-0.05, 1.3, -0.5], [-0.14, 1.52, -0.54], 0.05, 0.015, 5);
    b.color(0x4a2f1c); for (const s of [1, -1]) b.bar([s * 0.17, 1.2, 0.16], [s * 0.2, 0.84, 0.22], 0.03, 0.03, 4);
    b.color(0x8a5a34); b.ball([0.33, 1.21, 0], 0.13, 0.045, 0.13, 8, 4);
  }
}

/**
 * How each stands and walks, laid over the common pose before the joints ease to it. Only in plain standing and walking with nothing
 * in hand, so it never fights with work or a weapon. `w` holds three angles a joint.
 */
export function manner(v: CrewView, w: Float32Array, stride: number): number {
  if (!v.hero || v.frame === FRAME.WATER || v.station !== STATION.NONE || !v.grounded || v.busy || v.load || v.item) return 0;
  const t = v.time, walk = Math.min(1, v.speed / 4.6), still = 1 - walk, s = Math.sin(stride), add = (bone: number, x: number, y = 0, z = 0): void => { w[bone * 3] += x; w[bone * 3 + 1] += y; w[bone * 3 + 2] += z; };
  // Now and then, for a couple of seconds, each does the thing they do. In from 0 and out again.
  const now = (every: number, long: number): number => { const u = (t % every) / long; return u < 1 ? Math.sin(u * Math.PI) ** 0.6 : 0; };
  if (v.hero === HERO.ROOK) {
    // On the balls of his feet, low and leaning, as if the rail were already under him. At rest he rolls a shoulder and looks up for something to hang from.
    const up = now(9, 2.4) * still;
    add(B.torso, 0.1 * still + 0.2 * walk - up * 0.12, 0.1 * still, 0.03 * Math.sin(t * 1.6) * still); add(B.head, -0.1 * still - 0.16 * walk - up * 0.28, -0.1 * still + up * 0.45);
    add(B.armL, 0.22 * still, 0, 0.2); add(B.handL, -0.6); add(B.armR, 0.22 * still - up * 0.2, 0, -0.2 - up * 0.25); add(B.handR, -0.6 - up * 0.5);
    add(B.legL, -0.2 * still + s * 0.12 * walk, 0, 0.07); add(B.legR, 0.06 * still - s * 0.12 * walk, 0, -0.07); add(B.footL, 0.3 * still); add(B.footR, 0.2 * still);
    return -0.02 * still - 0.02 * walk;
  }
  if (v.hero === HERO.EMBER) {
    // Planted wide, fists on the hips, rocking on the heels; now and then a glance over the shoulder at the gun on his back.
    const glance = now(8, 2) * still, rock = Math.sin(t * 1.8) * 0.03 * still;
    add(B.torso, -0.06 + rock, 0, s * 0.06 * walk); add(B.head, 0.03 - rock - glance * 0.3, glance * 0.35, -glance * 0.16 - s * 0.05 * walk);
    add(B.armL, 0.3 * still, 0, 0.6 * still + 0.16 * walk); add(B.handL, -1.05 * still - 0.3 * walk, 0, -0.75 * still); add(B.armR, 0.3 * still, 0, -0.6 * still - 0.16 * walk); add(B.handR, -1.05 * still - 0.3 * walk, 0, 0.75 * still);
    add(B.legL, 0, 0, 0.12); add(B.legR, 0, 0, -0.12);
    return -0.01;
  }
  if (v.hero === HERO.NIX) {
    // Swims even on dry land: the hips go one way, the shoulders the other, and that great head swings from side to side to see round itself.
    const swim = s * walk + Math.sin(t * 1.1) * 0.35 * still, sniff = now(8, 2.4) * still;
    add(B.hips, 0, swim * 0.13, 0); add(B.torso, 0.1 + 0.07 * walk - sniff * 0.05, -swim * 0.24, 0); add(B.head, -0.08 - 0.05 * walk - sniff * 0.16, swim * 0.12 + sniff * 0.45 * Math.sin(t * 2.1), 0.06 * Math.sin(t * 0.8) * still + s * 0.04 * walk);
    add(B.armL, 0.02, 0, 0.27); add(B.armR, 0.02, 0, -0.27); add(B.handL, -0.45); add(B.handR, -0.45);
    add(B.legL, 0, 0, 0.09); add(B.legR, 0, 0, -0.09);
    return -0.012 * walk * Math.abs(s);
  }
  if (v.hero === HERO.TULLY) {
    // Leans back from the barrel, and goes over on the wooden leg at every other step. At rest he strokes his beard and thinks what to build.
    const stroke = now(9, 3) * still, limp = Math.max(0, -s) * walk;
    add(B.torso, -0.09, 0, -limp * 0.13 + 0.015 * Math.sin(t * 1.1) * still); add(B.head, 0.04 + stroke * 0.12, stroke * 0.2, limp * 0.1);
    add(B.armL, 0.08, 0, 0.24); add(B.handL, -0.35); add(B.armR, 0.08 - stroke * 0.75, stroke * 0.75, -0.24); add(B.handR, -0.35 - stroke * (1.45 + 0.14 * Math.sin(t * 5)));
    add(B.legL, 0, 0, 0.06); add(B.legR, 0, 0, -0.06);
    return -limp * 0.035;
  }
  if (v.hero === HERO.GALE) {
    // Upright, long slow strides, arms wide of the cloak. A wet finger goes up to try the wind.
    const try_ = now(9, 3.2) * still;
    add(B.torso, -0.07 - walk * 0.05); add(B.armL, 0.1, 0, 0.16); add(B.armR, 0.1 - try_ * 2.75, 0, -0.16 + try_ * 0.3); add(B.handR, -try_ * 0.2); add(B.head, -try_ * 0.3, try_ * 0.45 * Math.sin(t * 1.3));
    add(B.legL, s * 0.1 * walk); add(B.legR, -s * 0.1 * walk);
    return 0;
  }
  if (v.hero === HERO.SILK) {
    // On the toes and bent low when moving, hands gathered; at rest one hip out, and a tip of the hat.
    const tip = now(11, 2.4) * still;
    add(B.torso, 0.3 * walk + tip * 0.32, 0, 0.05 * still); add(B.head, -0.28 * walk + tip * 0.15, 0.2 * still * Math.sin(t * 0.7));
    add(B.armL, -0.75 * walk + 0.25 * still, 0, 0.3 * still); add(B.handL, -1.15 * walk - 1.35 * still); add(B.armR, -0.75 * walk - tip * 2.15, 0, -0.1 * walk + tip * 0.35); add(B.handR, -1.15 * walk - tip * 1.25);
    add(B.legL, -0.1 * walk, 0, 0.08 * still); add(B.legR, -0.1 * walk - 0.14 * still); add(B.footR, 0.28 * still); add(B.footL, 0.22 * walk); add(B.footR, 0.22 * walk);
    return -0.05 * walk;
  }
  if (v.hero === HERO.SAFFRON) {
    // Rolls from side to side under the pot, hands on hips at rest, and tastes from the ladle hand.
    const taste = now(8, 2.6) * still, sway = Math.sin(t * 1.5) * 0.04 * still + s * 0.11 * walk;
    add(B.torso, -0.08, 0, sway); add(B.head, taste * 0.1, 0, -sway * 0.8 - taste * 0.14);
    add(B.armL, 0.42 * still, 0, 0.62 * still + 0.2 * walk); add(B.handL, -1.2 * still, 0, -0.75 * still);
    add(B.armR, 0.42 * still * (1 - taste) - taste * 1.15, taste * 0.5, -0.62 * still * (1 - taste) - 0.2 * walk); add(B.handR, -1.2 * still - taste * 0.55, 0, 0.75 * still * (1 - taste));
    add(B.legL, 0, 0, 0.09); add(B.legR, 0, 0, -0.09);
    return 0;
  }
  if (v.hero === HERO.MARLOW) {
    // Heavy, wide and slow. At rest she looks out from under her hand for a blow on the water.
    const look = now(10, 3.4) * still, roll = s * 0.07 * walk;
    add(B.torso, 0.05 + 0.06 * walk, 0, roll); add(B.head, -0.05 - look * 0.06, look * 0.7 * Math.sin(t * 0.9), -roll);
    add(B.armL, 0.05, 0, 0.26); add(B.handL, -0.35); add(B.armR, 0.05 - look * 1.5, look * 0.7, -0.26 - look * 0.5); add(B.handR, -0.35 - look * 1.55);
    add(B.legL, 0, 0, 0.11); add(B.legR, 0, 0, -0.11);
    return -0.015 * walk * Math.abs(s);
  }
  if (v.hero === HERO.SMOKE) {
    // He does not fidget, and that is the trouble with him. He stands bowed with his arms hanging, and only the head turns, slowly, to somebody. Walking he glides: nothing of the step gets as far as his shoulders.
    const u = t * 0.16, turn = Math.sin(Math.floor(u) * 2.4) * 0.7, before = Math.sin((Math.floor(u) - 1) * 2.4) * 0.7, k = Math.min(1, (u % 1) / 0.22), e = k * k * (3 - 2 * k), at = before + (turn - before) * e;
    add(B.torso, 0.09 + 0.1 * walk); add(B.head, 0.1 * still - 0.08 * walk, at * still, at * still * 0.18);
    add(B.armL, -0.1 - s * 0.3 * walk, 0, 0.1); add(B.armR, -0.1 + s * 0.3 * walk, 0, -0.1); add(B.handL, -0.22); add(B.handR, -0.22);
    return 0.02 * walk * (1 - Math.abs(s));
  }
  // Juno: never still. Bounces at rest, skips when walking, and looks round at whoever sits on the shoulder.
  const look = now(6, 2.2) * still, hop = Math.abs(Math.sin(t * 3.1)) * 0.035 * still;
  add(B.torso, 0.06 * walk, look * 0.12, -look * 0.05); add(B.head, 0, look * 0.75, look * 0.12);
  add(B.armL, -s * 0.3 * walk, 0, 0.12); add(B.armR, s * 0.3 * walk - look * 0.7, look * 0.4, -0.12); add(B.handR, -look * 1.3); add(B.handL, -0.3); add(B.handR, -0.3);
  add(B.legL, s * 0.18 * walk - 0.05); add(B.legR, -s * 0.18 * walk - 0.05); add(B.footL, 0.1); add(B.footR, 0.1);
  return hop + Math.abs(s) * 0.07 * walk;
}

