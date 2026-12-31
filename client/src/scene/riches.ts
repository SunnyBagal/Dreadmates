import type { Builder } from './build.ts';

/** What the islands hide, all drawn in code: about half a metre of each, to be told apart at ten metres by shape and colour. */
type V = [number, number, number];

/** A small cask of rum, slung in rope, its head painted red. */
export function rum(b: Builder): void {
  b.color(0x7a4320); b.spin([0, 0, 0], [0, 1, 0], [[0, 0.17], [0.13, 0.215], [0.27, 0.228], [0.41, 0.215], [0.54, 0.17]], 14, [0.8, 1, 1.1, 1, 0.85]);
  b.color(0xb3261e); b.disc([0, 0.535, 0], [0, 1, 0], 0, 0.168, 14); b.color(0x5a2f16); b.disc([0, 0.005, 0], [0, -1, 0], 0, 0.168, 14);
  b.color(0xc8a44a); for (const [y, r] of [[0.06, 0.196], [0.18, 0.226], [0.34, 0.226], [0.46, 0.2]] as const) b.bar([0, y, 0], [0, y + 0.035, 0], r, r, 14, false);
  b.color(0xe7d7ae); b.bar([0, 0.53, 0], [0, 0.59, 0], 0.036, 0.03, 8);
  b.color(0xd9bd86); b.path([[-0.2, 0.5, 0], [-0.15, 0.68, 0], [0, 0.74, 0], [0.15, 0.68, 0], [0.2, 0.5, 0]], 0.017, 5);
  // Three strokes of white paint, as every sailor knows them.
  b.color(0xf1ead6); for (const x of [-0.09, 0, 0.09]) for (const s of [1, -1]) b.bar([x - 0.03 * s, 0.235, 0.232 - Math.abs(x) * 0.16], [x + 0.03 * s, 0.325, 0.232 - Math.abs(x) * 0.16], 0.009, 0.009, 4);
}
/** A sack of spice, burst a little at the neck. */
export function spice(b: Builder): void {
  b.color(0xc79a5b); b.ball([0, 0.2, 0], 0.27, 0.2, 0.22, 12, 8); b.ball([0.02, 0.33, 0], 0.2, 0.16, 0.17, 12, 7);
  b.color(0xa87b41); b.bar([0.02, 0.44, 0], [0.03, 0.52, 0], 0.075, 0.125, 10, false);
  b.color(0xe0641c); b.ball([0.03, 0.5, 0], 0.115, 0.055, 0.115, 10, 5, 0, 0.6);
  b.color(0x7b1f14); b.bar([0.02, 0.44, 0], [0.02, 0.47, 0], 0.084, 0.084, 10, false); b.path([[0.09, 0.455, 0.03], [0.17, 0.4, 0.09], [0.16, 0.31, 0.15]], 0.012, 4);
  // A merchant's mark, and what has run out of a seam.
  b.color(0x7b1f14); for (const s of [1, -1]) b.bar([-0.07 * s, 0.14, 0.212], [0.07 * s, 0.26, 0.196], 0.013, 0.013, 4);
  b.color(0xe8a21e); b.ball([-0.25, 0.015, 0.12], 0.1, 0.035, 0.08, 8, 4); b.color(0xe0641c); b.ball([-0.2, 0.02, 0.17], 0.05, 0.03, 0.05, 6, 3);
}
/** Silver bars, two and two and one on top, tied up with cord. */
export function silver(b: Builder): void {
  const bar = (x: number, y: number, z: number, turn: number): void => {
    const L = 0.23, W = 0.075, w = 0.052, H = 0.085, c = Math.cos(turn), s = Math.sin(turn), at = (a: number, h: number, k: number): V => [x + a * c + k * s, y + h, z - a * s + k * c], t = 0.93;
    b.quad(at(-L * t, H, -w), at(L * t, H, -w), at(L * t, H, w), at(-L * t, H, w), [0, 1, 0]);
    for (const e of [1, -1]) {
      b.quad(at(-L, 0, W * e), at(L, 0, W * e), at(L * t, H, w * e), at(-L * t, H, w * e), [e * s, 0.4, e * c]);
      b.quad(at(L * e, 0, -W), at(L * e, 0, W), at(L * t * e, H, w), at(L * t * e, H, -w), [e * c, 0.4, -e * s]);
    }
  };
  const tones = [0xc9d2da, 0xb4bfc9, 0xdde4e9, 0xc2ccd5, 0xeaf0f3];
  ([[0, 0, -0.165, 0], [0, 0, 0, 0.03], [0, 0, 0.165, -0.02], [0.01, 0.088, -0.085, 0.02], [-0.01, 0.088, 0.085, -0.03], [0, 0.176, 0, 0.08]] as const).forEach(([x, y, z, g], i) => { b.color(tones[i % 5]); bar(x, y, z, g); });
  b.color(0x8a6a3c); for (const x of [-0.11, 0.11]) b.path([[x, 0.005, -0.25], [x, 0.1, -0.2], [x, 0.2, -0.09], [x, 0.272, 0], [x, 0.2, 0.09], [x, 0.1, 0.2], [x, 0.005, 0.25]], 0.012, 5);
}
/** A great shell lying open, and the pearls in it. It opens towards whoever carries it. */
export function pearls(b: Builder): void {
  const R = 0.3, n = 9;
  // Each half is a fan of ribs from the hinge. The lower lies flat, the upper stands open.
  for (const [tip, tone, inner] of [[0.12, 0x8f7a92, 0xf3dfe2], [1.15, 0xa58fa4, 0xf9ebe6]] as const) for (let i = 0; i < n; i++) {
    const at = (k: number, out: number, lift: number): V => { const g = (k / n - 0.5) * 2.5, d = R * 1.75 * out * (1 - 0.18 * Math.abs(g)), deep = Math.sin(out * Math.PI) * 0.1; const x = Math.sin(g) * d, f = Math.cos(g) * d; return [x, 0.05 + f * Math.sin(tip) - deep * Math.cos(tip) * (tip < 1 ? 1 : -1) * 0.5 + lift, R - f * Math.cos(tip) + (tip < 1 ? 0 : deep)]; };
    for (const [from, to] of [[0, 0.4], [0.4, 0.75], [0.75, 1]] as const) {
      const face: V = tip < 1 ? [0, 1, 0] : [0, 0.3, -1], back: V = [-face[0], -face[1], -face[2]], s = i % 2 ? 0.9 : 1.05;
      b.color(inner, s); b.quad(at(i, from, 0.012), at(i + 1, from, 0.012), at(i + 1, to, 0.012), at(i, to, 0.012), face);
      b.color(tone, s * (0.8 + to * 0.3)); b.quad(at(i, from, -0.012), at(i + 1, from, -0.012), at(i + 1, to, -0.012), at(i, to, -0.012), back);
    }
  }
  b.color(0xfffaf0, 1.15); b.ball([0, 0.125, 0], 0.085, 0.085, 0.085, 12, 8);
  for (const [x, z, r] of [[0.13, -0.02, 0.045], [-0.12, 0.03, 0.05], [0.07, 0.12, 0.038], [-0.05, 0.13, 0.034], [0.02, -0.13, 0.04], [-0.13, -0.08, 0.033]]) b.ball([x, 0.07 + r + z * 0.1, -z], r, r, r, 8, 6);
}
/** An idol of green stone and gold, sitting with its hands on its knees, older than anybody who has carried it. */
export function relic(b: Builder): void {
  const stone = 0x2f8f78, gold = 0xf0b541;
  b.color(0x3f4a48); b.boxAt(0.36, 0.07, 0.3, 0, 0.035, 0, 0, 0.012); b.color(gold); b.boxAt(0.33, 0.022, 0.27, 0, 0.081, 0, 0, 0.004);
  b.color(stone); b.ball([0, 0.2, -0.01], 0.13, 0.13, 0.1, 10, 7);
  for (const s of [1, -1]) { b.ball([s * 0.105, 0.135, 0.07], 0.05, 0.05, 0.09, 8, 5); b.bar([s * 0.125, 0.27, 0], [s * 0.135, 0.16, 0.1], 0.032, 0.028, 6); }
  b.color(gold); b.bar([0, 0.285, 0], [0, 0.312, 0], 0.115, 0.095, 12, false);
  // The head is a third of it.
  b.color(stone, 1.1); b.boxAt(0.24, 0.2, 0.18, 0, 0.415, 0, 0, 0.035); b.boxAt(0.05, 0.085, 0.05, 0, 0.405, 0.105, 0, 0.012); b.color(stone, 0.75); b.boxAt(0.21, 0.03, 0.03, 0, 0.47, 0.092, 0, 0.006);
  b.color(0xffe08a, 1.2); for (const s of [1, -1]) b.ball([s * 0.062, 0.437, 0.092], 0.026, 0.02, 0.014, 7, 5);
  b.color(0x173f37); b.boxAt(0.13, 0.034, 0.012, 0, 0.342, 0.09, 0, 0.004); b.color(0xf4ead0); for (const x of [-0.045, -0.015, 0.015, 0.045]) b.boxAt(0.02, 0.026, 0.01, x, 0.345, 0.095, 0, 0.003);
  b.color(gold); for (const s of [1, -1]) b.ball([s * 0.135, 0.4, 0], 0.022, 0.045, 0.045, 7, 5);
  b.boxAt(0.26, 0.035, 0.2, 0, 0.527, 0, 0, 0.006); for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.052, h = 0.11 - Math.abs(i - 2) * 0.022; b.bar([x, 0.54, 0.03], [x * 1.25, 0.54 + h, 0.01], 0.022, 0.008, 5); }
  b.color(0xd3352c); b.ball([0, 0.55, 0.095], 0.02, 0.02, 0.012, 6, 4);
}
/** The fire opal, in the claw of black rock it grew in: a stone the size of a head with a fire that never went out. */
export function opal(b: Builder): void {
  const n = 7, rows: [number, number][] = [[0.1, 0.02], [0.17, 0.13], [0.3, 0.19], [0.43, 0.15], [0.52, 0.03]], hues = [0xff3d0a, 0xff8a1f, 0xffc84a, 0xff5a5a, 0x5fe0c0];
  const at = (j: number, i: number): V => { const g = (i + j * 0.5) / n * 6.283; return [Math.sin(g) * rows[j][1], rows[j][0], Math.cos(g) * rows[j][1]]; };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
    const p = at(j, i), q = at(j, i + 1), u = at(j + 1, i + 1), v = at(j + 1, i), out: V = [p[0] + u[0], (j - 1.5) * 0.12, p[2] + u[2]];
    b.color(hues[(i * 3 + j * 2) % 5], 1.5); b.quad(p, q, u, v, out);
  }
  for (let i = 0; i < 5; i++) {
    const g = i / 5 * 6.283 + 0.3, s = Math.sin(g), c = Math.cos(g);
    b.color(0x2c2226, 1 + (i % 2) * 0.3); b.bar([s * 0.08, 0, c * 0.08], [s * 0.23, 0.12, c * 0.23], 0.07, 0.055, 5); b.bar([s * 0.23, 0.11, c * 0.23], [s * 0.21, 0.31 + (i % 3) * 0.05, c * 0.21], 0.055, 0.008, 5);
  }
}
