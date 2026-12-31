import { B, type Look } from './bones.ts';
import { Builder, type V } from './build.ts';
import { Clay, mix, ring, step, type Hang } from './clay.ts';
import { mitt } from './models/hand.ts';

/** Rook, Ember, Nix, Tully and Smoke: five bodies sculpted whole, not dressed on the plain one. */

const L = B.legL, R = B.legR;
/** Cloth below the belt goes with whichever leg is nearer, more the lower it hangs. `stiff` is how much of it stays with the hips. */
const skirt = (stiff = 0.35, from = 0.72, to = 0.25) => (p: V): Hang => { const k = (1 - stiff) * step(from, to, p[1]), l = step(-0.16, 0.16, p[0]); return [[B.hips, 1 - k], [L, k * l], [R, k * (1 - l)]]; };
/** Cloth over the shoulders goes a little with the arms. */
const cape = (k = 0.4) => (p: V): Hang => { const a = k * step(0.2, 0.42, Math.abs(p[0])); return [[B.torso, 1 - a], [p[0] > 0 ? B.armL : B.armR, a]]; };
/** Hands as the others have them, on the ends of the arms. */
function hands(c: Clay, skin: number, size = 1.4): void {
  for (const s of [1, -1] as const) { const b = new Builder(); b.color(0xffffff); mitt(b, s, [s * 0.385, 0.6, 0.012], size, size * 0.0128); c.on = s > 0 ? B.handL : B.handR; c.color(skin); c.lay(b.build()); }
}
/** An arm from the shoulder to the wrist, bending softly at the elbow. `r` is its thickness at the shoulder, above the elbow, below it and at the wrist. */
function arm(c: Clay, s: 1 | -1, r: [number, number, number, number], seg = 9): void {
  const up = s > 0 ? B.armL : B.armR, low = s > 0 ? B.handL : B.handR; c.on = (p) => { const k = step(0.92, 0.82, p[1]); return [[up, 1 - k], [low, k]]; };
  c.tube([[s * 0.27, 1.17, 0], [s * 0.315, 1.12, 0], [s * 0.34, 1.0, 0], [s * 0.36, 0.89, 0], [s * 0.37, 0.8, 0], [s * 0.38, 0.69, 0]], [r[0] * 0.75, r[0], (r[0] + r[1]) / 2, r[1], r[2], r[3]], seg, { up: [0, 0, 1] });
}
/** A leg in trousers, bending at the knee. */
function leg(c: Clay, s: 1 | -1, r: [number, number, number], foot = 0.1, seg = 9): void {
  const up = s > 0 ? L : R, low = s > 0 ? B.footL : B.footR; c.on = (p) => { const k = step(0.44, 0.33, p[1]); return [[up, 1 - k], [low, k]]; };
  c.tube([[s * 0.12, 0.76, 0], [s * 0.13, 0.6, 0], [s * 0.13, 0.42, 0.005], [s * 0.13, 0.34, 0], [s * 0.13, foot, -0.005]], [r[0], r[0], r[1], r[1], r[2]], seg, { caps: [false, true] });
}
/** A boot with a heel and a turned-over top. */
function boot(c: Clay, s: 1 | -1, hex: number, top: number, o: { r?: number; cuff?: number; toe?: number } = {}): void {
  const r = o.r ?? 0.098; c.on = s > 0 ? B.footL : B.footR; const x = s * 0.13;
  c.color(hex); c.tube([[x, top, -0.005], [x, 0.2, -0.008], [x, 0.1, 0]], [r * 1.18, r, r * 0.98], 10, { caps: [false, false] });
  c.loft([ring([x, 0.13, 0.01], r * 0.95, r * 1.02, 12), ring([x + s * 0.004, 0.085, 0.05], r * 1.08, r * 1.65, 12, { square: 2.4 }), ring([x + s * 0.004, 0.035, 0.062], r * 1.14, r * 1.84 + (o.toe ?? 0), 12, { square: 2.4 })]);
  c.color(0x17110d); c.loft([ring([x + s * 0.004, 0.036, 0.062], r * 1.2, r * 1.92 + (o.toe ?? 0), 12, { square: 2.4 }), ring([x + s * 0.004, 0.004, 0.062], r * 1.18, r * 1.88 + (o.toe ?? 0), 12, { square: 2.4 })], { caps: [true, true] });
  if (o.cuff !== undefined) { c.color(o.cuff); c.loft([ring([x, top + 0.015, -0.005], r * 1.02, r * 1.02, 10), ring([x, top + 0.02, -0.005], r * 1.35, r * 1.35, 10), ring([x, top - 0.07, -0.005], r * 1.42, r * 1.42, 10), ring([x, top - 0.072, -0.005], r * 1.2, r * 1.2, 10)]); }
}

/**
 * Smoke, the Shadow. A man the fire left behind and never quite let go of: he stands still, and it is the stillness that frightens.
 * A tall hood like a spearhead, a coat burnt to rags that hides his feet, and smoke that climbs off his back. Where a face
 * would be there hangs the lantern he went back for. Soot, old brass, and an ember.
 */
function smoke(c: Clay, K: Look): void {
  const soot = K.coat, dark = 0x131116;
  // Boots, seldom seen, and bound legs.
  for (const s of [1, -1] as const) { c.color(dark); leg(c, s, [0.1, 0.085, 0.075]); boot(c, s, 0x1d191c, 0.34, { r: 0.088, toe: 0.02 }); }
  // The coat: narrow in the waist, then down to the ankles, its hem burnt into long points.
  const N = 24, torn = (i: number): number => (i % 2 ? 0.13 : 0) + [0.0, 0.05, 0.02, 0.09, 0.03, 0.12, 0.01][i * 3 % 7], fold = (k: number) => (g: number, i: number): number => (i % 2 ? k : -k) + Math.sin(g * 3 + 1) * k * 0.6;
  c.on = B.torso; c.color(soot); c.loft([ring([0, 1.2, -0.01], 0.12, 0.11, N), ring([0, 1.14, 0], 0.27, 0.19, N), ring([0, 0.98, 0], 0.265, 0.215, N), ring([0, 0.8, 0], 0.215, 0.185, N), ring([0, 0.72, 0], 0.235, 0.2, N)]);
  c.on = skirt(0.3); const hem = (i: number): number => 0.07 + torn(i);
  const skin = [ring([0, 0.76, 0], 0.228, 0.196, N), ring([0, 0.6, -0.01], 0.275, 0.25, N, { push: fold(0.014) }), ring([0, 0.38, -0.02], 0.325, 0.31, N, { push: fold(0.026) }), ring([0, 0, -0.035], 0.38, 0.38, N, { push: fold(0.032), lift: (_, i) => hem(i) + 0.03 }), ring([0, 0, -0.04], 0.39, 0.395, N, { push: fold(0.034), lift: (_, i) => hem(i) })];
  c.loft(skin.slice(0, 4), { shade: (r, i) => (i % 2 ? 0.72 : 1.25) * (1 - r * 0.03), lining: 0x2a1512 });
  c.glow = 0.55; c.loft(skin.slice(3), { hex: (r, i) => (r === 0 ? (i % 3 ? 0x3a1612 : soot) : i % 4 === 1 ? 0xff7a2a : 0x7a2410), lining: 0x5a1c0e }); c.glow = 0;
  // Belt and a black sash with its ends hanging.
  c.on = B.torso; c.color(0x0f0d11); c.loft([ring([0, 0.83, 0], 0.222, 0.192, N), ring([0, 0.82, 0], 0.238, 0.208, N), ring([0, 0.75, 0], 0.244, 0.214, N), ring([0, 0.74, 0], 0.226, 0.196, N)]);
  c.on = B.hips; c.sway = (p) => step(0.74, 0.2, p[1]) * 0.03; c.loft([[[-0.1, 0.78, 0.2], [-0.02, 0.78, 0.215]], [[-0.12, 0.54, 0.27], [-0.03, 0.54, 0.288]], [[-0.15, 0.3, 0.32], [-0.06, 0.24, 0.345]]], { open: true, lining: 0x0f0d11 }); c.sway = 0;
  // Sleeves, wide and torn at the wrist over bound arms.
  for (const s of [1, -1] as const) {
    c.color(soot, 0.92); arm(c, s, [0.115, 0.09, 0.082, 0.07]); c.on = s > 0 ? B.handL : B.handR;
    c.loft([ring([s * 0.362, 0.9, 0], 0.085, 0.085, 12), ring([s * 0.372, 0.78, -0.01], 0.115, 0.125, 12), ring([s * 0.38, 0.7, -0.02], 0.132, 0.15, 12, { lift: (_, i) => -[0.02, 0.07, 0, 0.05, 0.015, 0.08][i % 6] })], { shade: (_, i) => (i % 2 ? 1.12 : 0.86), lining: 0x1c0f0d });
    c.color(0x37323a); for (let k = 0; k < 4; k++) c.tube([[s * 0.372 - 0.0, 0.735 - k * 0.026, 0], [s * 0.374, 0.715 - k * 0.026, 0]], [0.062, 0.06], 8, { shade: () => (k % 2 ? 0.8 : 1.1) });
  }
  hands(c, 0x2b262c);
  // The mantle over the shoulders: a second hem of points, longer behind.
  const M = 24, back = (g: number): number => Math.max(0, -Math.sin(g)), points = (i: number): number => [0, 0.09, 0.015, 0.06, 0.02, 0.12][i * 5 % 6];
  c.on = cape(0.45); c.color(soot, 1.18);
  c.loft([ring([0, 1.3, -0.02], 0.15, 0.15, M), ring([0, 1.235, -0.015], 0.24, 0.2, M), ring([0, 1.17, -0.015], 0.4, 0.25, M, { push: fold(0.006) }), ring([0, 1.04, -0.02], 0.455, 0.285, M, { push: fold(0.014), lift: (g) => -back(g) * 0.1 }), ring([0, 0.93, -0.03], 0.48, 0.31, M, { push: fold(0.02), lift: (g, i) => -back(g) * 0.2 - points(i) })], { shade: (r, i) => (i % 2 ? 1.22 : 0.78) * (r > 3 ? 0.85 : 1), lining: 0x1d1112 });
  // The hood. Its rings run from the back of the skull to the mouth of it, which hangs forward to a peak before the brow.
  c.on = B.head; const H = 18, mouth = (y: number, w: number, h: number, peak: number, z: number): V[] => Array.from({ length: H }, (_, i): V => { const g = i / H * Math.PI * 2, u = Math.sin(g), q = Math.cos(g), top = Math.max(0, u), low = Math.max(0, -u); return [q * w * (1 - top ** 2 * 0.34) * (1 - low * low * 0.3), y + u * h + top ** 6 * peak, z + top ** 4 * peak * 1.3 - low * 0.05]; });
  const hood = [mouth(1.5, 0.03, 0.03, 0, -0.3), mouth(1.49, 0.16, 0.18, 0.01, -0.24), mouth(1.46, 0.245, 0.265, 0.03, -0.1), mouth(1.45, 0.268, 0.29, 0.05, 0.06), mouth(1.445, 0.262, 0.285, 0.065, 0.18), mouth(1.44, 0.242, 0.265, 0.075, 0.25), mouth(1.44, 0.215, 0.235, 0.07, 0.24)];
  c.color(soot, 1.12); c.loft(hood, { shade: (r, i) => (r > 4 ? 1.5 : 1) * (i % 2 ? 1.05 : 0.95), lining: 0x08070a });
  c.color(0x08070a); c.ball([0, 1.44, 0.06], 0.22, 0.24, 0.05, 12, 4);
  // A seam over the crown, and the tail of the hood falling behind.
  c.color(soot, 0.95); c.sway = (p) => step(1.5, 1.05, p[1]) * 0.03; c.tube([[0, 1.6, -0.2], [0, 1.5, -0.33], [0, 1.34, -0.39], [0.02, 1.12, -0.41]], [0.13, 0.1, 0.06, 0.012], 7); c.sway = 0;
  // No face: a ship's lantern, its brass gone brown and its glass sooted black, with the fire that should have died in it still awake.
  const GLASS: [y: number, r: number][] = [[1.255, 0.1], [1.29, 0.138], [1.35, 0.171], [1.43, 0.186], [1.51, 0.178], [1.58, 0.15], [1.63, 0.11]], mid = 0.088;
  const wide = (y: number): number => { let k = 0; while (k < GLASS.length - 2 && y > GLASS[k + 1][0]) k++; const [y0, r0] = GLASS[k], [y1, r1] = GLASS[k + 1]; return mix(r0, r1, step(y0, y1, y)); };
  /** A place on the glass: `g` round from the middle of the front, toward his left. */
  const on = (g: number, y: number, z = 0): V => { const r = wide(y) + z; return [Math.sin(g) * r, y, mid + Math.cos(g) * r]; };
  c.glow = (p) => 0.85 * step(1.47, 1.27, p[1]); c.shine = 0.7; c.loft(GLASS.map(([y, r]) => ring([0, y, mid], r, r, 16)), { hex: (r) => [0xff9a30, 0xf0681a, 0xa8370e, 0x451a10, 0x1f1416, 0x1c171d, 0x2a242c][r], shade: (r, i) => (i % 2 ? 1.12 : 0.86) }); c.shine = 0;
  // Embers heaped in the foot of it.
  for (const [g, y, r] of [[-0.86, 1.283, 0.032], [-0.55, 1.292, 0.04], [-0.24, 1.286, 0.036], [0.1, 1.298, 0.042], [0.42, 1.285, 0.034], [0.7, 1.293, 0.036], [-0.4, 1.322, 0.024], [0.26, 1.326, 0.022]]) { c.color(0x2a100b); c.glow = (p) => 0.9 * step(1.3, 1.27, p[1]); c.ball(on(g, y, -0.012), r, r * 0.75, r * 0.6, 5, 4, { hard: true, shade: (k, i) => 0.7 + ((k * 3 + i * 5) % 4) * 0.3 }); }
  // Two of them have climbed up to look out.
  for (const s of [1, -1]) {
    const slit = (k: number, z: number): V[] => ([[0.13, 1.447], [0.33, 1.434], [0.6, 1.463], [0.76, 1.51], [0.52, 1.5], [0.3, 1.478]] as const).map(([g, y]) => on(s * (0.44 + (g - 0.44) * k), 1.468 + (y - 1.468) * k, z));
    c.color(0x8c260a); c.glow = 0.45; c.loft([slit(1.25, -0.004), slit(1.2, 0.003)], { caps: [false, true] }); c.color(0xff5a10); c.glow = 1; c.loft([slit(0.95, 0), slit(0.9, 0.007)], { caps: [false, true] }); c.color(0xffc65a); c.glow = 1.2; c.loft([slit(0.5, 0.004), slit(0.42, 0.01)], { caps: [false, true] });
  }
  // The glass is cracked, and light comes through.
  c.color(0xffa03c); c.glow = 0.9; for (const path of [[[0.5, 1.42], [0.62, 1.395], [0.56, 1.365], [0.74, 1.335]], [[0.62, 1.395], [0.82, 1.4]], [[-0.36, 1.53], [-0.44, 1.56], [-0.36, 1.585]]]) c.tube(path.map(([g, y]) => on(g, y, 0.001)), path.map((_, i) => (i === path.length - 1 ? 0.0012 : 0.0036)), 4);
  c.glow = 0;
  // The cage: a foot, a hoop under the eyes, one bar down the middle, one at each side, and two that lean together over the eyes in a scowl.
  const brass = 0x8d6a35, cage = (path: [number, number][], r: number): void => { c.color(brass); c.shine = 1; c.tube(path.map(([g, y]) => on(g, y, 0.011)), path.map(() => r), 5, { shade: (_, i) => (i % 2 ? 1.12 : 0.85) }); };
  c.color(brass, 0.85); c.shine = 1; c.loft([ring([0, 1.215, mid], 0.1, 0.1, 16), ring([0, 1.22, mid], 0.145, 0.145, 16), ring([0, 1.252, mid], 0.145, 0.145, 16), ring([0, 1.272, mid], 0.122, 0.122, 16)], { caps: [true, false], shade: (_, i) => (i % 2 ? 1.1 : 0.9) });
  cage(arc(8, (t): V => [mix(-1.5, 1.5, t), 1.385, 0]).map(([g, y]): [number, number] => [g, y]), 0.008); cage([[0, 1.262], [0, 1.33], [0, 1.4], [0, 1.462]], 0.0095);
  for (const s of [1, -1]) { cage([[s * 1.02, 1.262], [s * 1.02, 1.34], [s * 1.02, 1.43], [s * 1.02, 1.52], [s * 0.98, 1.6]], 0.0085); cage([[0, 1.462], [s * 0.26, 1.5], [s * 0.6, 1.53], [s * 1.0, 1.552]], 0.0115); }
  c.ball(on(0, 1.464, 0.014), 0.021, 0.021, 0.013, 8, 4); c.shine = 0;
  // He smoulders. Billows climb off his shoulders and trail from his hem: soot where they leave him, ash as they thin, eaten by holes and gone.
  const billow = (o: V, out: V, high: number, w: number, bend: number, hang: Hang | number): void => {
    const path: V[] = [], r: [number, number][] = [], n = 8, up = (p: V): number => step(0.12, 1, (p[1] - o[1]) / high);
    for (let i = 0; i <= n; i++) { const t = i / n, z = Math.sin(t * Math.PI * 1.8) * bend * high; path.push([o[0] + out[0] * t + z, o[1] + high * t, o[2] + out[2] * t]); const k = w * (0.7 + 0.55 * Math.sin(t * Math.PI * 0.9) + (i % 2 ? 0.16 : -0.1)); r.push([k, k * 0.62]); }
    c.on = hang; c.sway = (p) => up(p) * 0.09; c.glow = (p) => -0.02 - up(p) * 1.0; c.tube(path, r, 7, { caps: [false, false], hex: (k) => (k < 1 ? soot : undefined), shade: (k) => mix(0.6, 1.7, k / n) }); c.sway = 0; c.glow = 0;
  };
  c.color(0x6a6470);
  for (const [x, z, ox, oz, h, w, b] of [[0.28, -0.1, 0.2, -0.14, 0.55, 0.095, 0.1], [0.1, -0.2, 0.1, -0.2, 0.85, 0.12, -0.1], [-0.14, -0.19, -0.12, -0.16, 0.95, 0.12, 0.09], [-0.3, -0.09, -0.22, -0.1, 0.6, 0.095, -0.1]]) billow([x, 1.12, z], [ox, 0, oz], h, w, b, B.torso);
  for (const [x, z, ox, oz, h, w, b] of [[0.26, -0.2, 0.24, -0.2, 0.42, 0.09, 0.12], [-0.2, -0.26, -0.24, -0.26, 0.5, 0.1, -0.12]]) billow([x, 0.13, z], [ox, 0, oz], h, w, b, [[B.hips, 1]]);
}

/** A head and the mood on it. */
interface Face { skin: number; /** How wide the jaw is against the cheeks, and how long the face. */ jaw: number; long?: number; iris: number; /** How far the lids are down, 0 to 1, and how they slant: above 0 inward, which is fierce. */ lid: number; slant: number; /** Height of the brow at its inner and outer end. */ brow: [number, number]; browHex: number; browThick?: number; nose: [wide: number, long: number]; eye?: number; /** Dirt, blush or shadow on the skin. */ paint?: (p: V) => number }
/** How deep the front of the face lies at each height, and how wide it is there. */
const FACE: [y: number, rx: number, rz: number, z: number][] = [[1.18, 0.05, 0.05, 0.07], [1.2, 0.12, 0.115, 0.055], [1.25, 0.18, 0.165, 0.035], [1.31, 0.212, 0.2, 0.015], [1.38, 0.23, 0.219, 0.005], [1.46, 0.236, 0.222, 0], [1.55, 0.218, 0.208, -0.008], [1.62, 0.165, 0.16, -0.015], [1.665, 0.02, 0.02, -0.02]];
type Skin = (x: number, y: number, lift?: number) => V;
/** The head, with eyes, brows, nose and ears. Gives back the way to lay things on its skin. */
function face(c: Clay, f: Face): Skin {
  c.on = B.head; const far = f.long ?? 1, rows = FACE.map(([y, rx, rz, z]): [number, number, number, number] => [y < 1.4 ? 1.4 + (y - 1.4) * far : y, rx * (y < 1.38 ? mix(1, f.jaw, step(1.4, 1.24, y)) : 1), rz, z]);
  const on: Skin = (x, y, lift = 0) => { let k = 0; while (k < rows.length - 2 && rows[k + 1][0] < y) k++; const [a, b] = [rows[k], rows[k + 1]], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), rx = mix(a[1], b[1], t), u = Math.min(0.98, Math.abs(x) / rx); return [x, y, mix(a[3], b[3], t) + mix(a[2], b[2], t) * Math.sqrt(1 - u * u) + lift]; };
  c.color(f.skin); const rings = rows.map(([y, rx, rz, z]) => ring([0, y, z], rx, rz, 14)); c.loft(rings, { shade: f.paint ? (r, i) => f.paint!(rings[r][i]) : undefined });
  const R = f.eye ?? 0.054, [w, l] = f.nose;
  c.color(f.skin, 1.05); c.tube([on(0, 1.475, -0.006), on(0, 1.43, 0.014), on(0, 1.405 - l, 0.03 + l * 0.3), on(0, 1.39 - l, 0.026 + l * 0.3), on(0, 1.374 - l, 0.0)], [0.016, 0.02, w * 0.95, w, w * 0.7], 7);
  c.both((s) => {
    c.color(f.skin, 0.94); c.ball([s * 0.236, 1.415, -0.01], 0.03, 0.055, 0.04, 6, 4);
    const o: V = [s * 0.086, 1.452, on(0.086, 1.452)[2] - 0.02], lid = (hex: number, k: number, down: number, up: boolean): void => {
      c.color(hex, k); const tilt = (up ? 1 : 0.4) * f.slant * s, rows = [0, 0.3, 0.62, 0.86, 1].map((j) => Array.from({ length: 9 }, (_, i): V => { const g = i / 9 * Math.PI * 2, a = j * down * Math.PI, q = Math.sin(a) * 1.13, x = Math.cos(g) * q * R, y = Math.cos(a) * 1.13 * R * (up ? 1 : -1), z = Math.sin(g) * q * 0.036; return [o[0] + x * Math.cos(tilt) - y * Math.sin(tilt), o[1] + x * Math.sin(tilt) + y * Math.cos(tilt), o[2] + z]; })); c.loft(rows);
    };
    c.color(0xfff6e6); c.ball(o, R, R * 1.06, 0.033, 9, 6); const look: V = [s * 0.1, 0, 1]; for (const [hex, wide, z] of [[f.iris, 0.031, 0.0275], [0x120d0d, 0.0185, 0.031]] as const) { c.color(hex); c.spin([o[0] - s * 0.003, o[1] - 0.004, o[2] + z], [[-0.006, wide * R / 0.054], [0.0035, wide * 0.86 * R / 0.054], [0.0055, 0.0005]], 10, { axis: look }); }
    c.color(0xffffff); c.glow = 0.4; c.ball([o[0] + 0.007, o[1] + 0.011, o[2] + 0.0355], 0.0075, 0.0085, 0.004, 5, 3); c.glow = 0;
    lid(f.skin, 0.88, 0.22 + f.lid * 0.42, true); lid(f.skin, 0.95, 0.24, false);
    const t = f.browThick ?? 0.013; c.color(f.browHex); c.tube([on(s * 0.03, f.brow[0], 0.006), on(s * 0.075, (f.brow[0] * 0.45 + f.brow[1] * 0.55) + 0.008, 0.012), on(s * 0.145, f.brow[1], 0.004)], [[t * 0.85, t], [t * 0.9, t * 1.1], [t * 0.5, t * 0.45]], 6);
  });
  return on;
}
/** A mouth: from corner to corner, how high its two lips run there, dark within, and teeth if they show. */
function mouth(c: Clay, on: Skin, x0: number, x1: number, top: (t: number) => number, low: (t: number) => number, teeth = 0, lip = 0x7a3526): void {
  const strip = (a: (t: number) => number, b: (t: number) => number, lift: number, from = 0, to = 1): void => c.loft([a, b].map((f) => Array.from({ length: 7 }, (_, i): V => { const t = mix(from, to, i / 6); return on(mix(x0, x1, t), f(t), lift); })), { open: true });
  c.color(0x3a1210); strip(top, low, 0.004); if (teeth) { c.color(0xfff4dc); strip((t) => top(t) - 0.002, (t) => mix(top(t), low(t), teeth), 0.0075, 0.06, 0.94); }
  c.color(lip); c.tube(Array.from({ length: 7 }, (_, i): V => on(mix(x0, x1, i / 6), low(i / 6) - 0.002, 0.003)), [0.002, 0.005, 0.0075, 0.0085, 0.0075, 0.005, 0.002], 5);
}
/** Rope: a tube with its lay painted on. */
const rope = (c: Clay, path: V[], r: number, hex = 0xc9a466, seg = 6): void => { c.color(hex); c.tube(path, path.map(() => r), seg, { shade: (k, i) => ((k + i) % 2 ? 1.18 : 0.72) }); };
const arc = (n: number, f: (t: number) => V): V[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** A bright cord along an edge, so the colour stops where the cloth does. */
const edge = (c: Clay, path: V[], hex: number, r = 0.0095): void => { c.color(hex); c.shine = 0.7; c.tube(path, path.map(() => r), 4); c.shine = 0; };
/** A long flat leaf, for feathers and fins: from its root to its tip, `w` wide, facing `up`, with a spine down the middle. */
const leaf = (c: Clay, a: V, b: V, w: number, up: V, bow = 0.02): void => {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], x: V = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], l = Math.hypot(...x) || 1;
  c.loft([[0, 0.45], [0.35, 1], [0.75, 0.8], [1, 0.03]].map(([t, k]) => [-1, 0, 1].map((e): V => { const q = e * k * w / l, m = (e ? 0 : bow * k) + Math.sin(t * Math.PI) * bow; return [a[0] + d[0] * t + x[0] * q + up[0] * m, a[1] + d[1] * t + x[1] * q + up[1] * m, a[2] + d[2] * t + x[2] * q + up[2] * m]; })), { open: true, lining: 0x100e14, shade: (r, i) => (i === 1 ? 1.5 : 0.9) * (0.75 + r * 0.16) });
};

/**
 * Rook, the Boarder. He has never once used the gangplank. Half gallant and half crow: a black hat with a beak to it, a mantle of
 * feathers over the arm he throws with, a crimson coat that flies out behind him, and his rope at his hip.
 */
function rook(c: Clay, K: Look): void {
  const coat = K.coat, dark = 0x1c1920, brass = K.trim, black = 0x25222c, N = 16;
  c.both((s) => { c.color(0x24232c); leg(c, s, [0.108, 0.084, 0.072]); boot(c, s, 0x2a1b16, 0.44, { r: 0.088, toe: 0.016 }); const x = s * 0.13; c.color(0x3e2419); c.on = s > 0 ? B.footL : B.footR; c.loft([ring([x, 0.35, 0], 0.09, 0.09, 12), ring([x, 0.42, 0], 0.142, 0.142, 12, { lift: (g) => Math.sin(g) * 0.035 }), ring([x, 0.425, 0], 0.128, 0.128, 12, { lift: (g) => Math.sin(g) * 0.035 }), ring([x, 0.36, 0], 0.085, 0.085, 12)]); });
  // Black waistcoat with two rows of brass, and a white cravat.
  c.on = B.torso; c.color(0x2c2833); c.loft([ring([0, 1.2, 0], 0.14, 0.12, N), ring([0, 1.15, 0.005], 0.2, 0.145, N), ring([0, 1.02, 0.012], 0.222, 0.178, N), ring([0, 0.84, 0.01], 0.172, 0.148, N), ring([0, 0.72, 0], 0.18, 0.152, N)]);
  c.color(brass); c.shine = 1; c.both((s) => { for (let k = 0; k < 4; k++) c.ball([s * (0.062 - k * 0.006), 1.045 - k * 0.062, 0.181 - k * 0.009], 0.0145, 0.0145, 0.009, 6, 3); }); c.shine = 0;
  c.color(0xf4ead4); c.loft([ring([0, 1.25, 0.005], 0.1, 0.1, 12), ring([0, 1.205, 0.01], 0.135, 0.13, 12), ring([0, 1.17, 0.01], 0.12, 0.115, 12)]); for (const [y, w, z] of [[1.165, 0.062, 0.178], [1.115, 0.05, 0.198]]) c.loft([[[-0.02, y + 0.03, z - 0.03], [0, y + 0.03, z - 0.022], [0.02, y + 0.03, z - 0.03]], [[-w, y - 0.035, z - 0.012], [0, y - 0.05, z + 0.018], [w, y - 0.035, z - 0.012]]], { open: true, lining: 0xc9bfa8 });
  // The coat: broad in the shoulder, hard in at the waist, turned back in brass-edged lapels.
  const M = 12, open = (y: number, rx: number, rz: number, wide: number, z = 0): V[] => arc(M, (t) => { const g = Math.PI / 2 + wide + (Math.PI * 2 - wide * 2) * t; return [Math.cos(g) * rx, y, z + Math.sin(g) * rz]; });
  c.color(coat); c.loft([open(1.22, 0.13, 0.12, 0.7), open(1.175, 0.27, 0.17, 0.6), open(1.06, 0.268, 0.205, 0.62), open(0.86, 0.196, 0.176, 0.78), open(0.77, 0.21, 0.186, 0.86)], { open: true, lining: 0x5a1a18 });
  c.both((s) => { c.color(coat, 1.25); c.loft([[[s * 0.1, 1.215, 0.1], [s * 0.17, 1.2, 0.09]], [[s * 0.125, 1.13, 0.183], [s * 0.238, 1.12, 0.135]], [[s * 0.13, 1.03, 0.2], [s * 0.2, 1.05, 0.178]], [[s * 0.135, 0.93, 0.176], [s * 0.145, 0.94, 0.176]]], { open: true, lining: coat }); edge(c, [[s * 0.17, 1.2, 0.094], [s * 0.238, 1.12, 0.139], [s * 0.2, 1.05, 0.183], [s * 0.145, 0.935, 0.181], [s * 0.138, 0.85, 0.135]], brass); });
  c.color(coat, 1.1); c.loft([open(1.19, 0.165, 0.145, 0.75, -0.01), open(1.28, 0.21, 0.17, 0.95, -0.03), open(1.35, 0.25, 0.19, 1.25, -0.055)], { open: true, lining: 0x7a2320 }); edge(c, open(1.35, 0.25, 0.19, 1.25, -0.055).filter((_, i) => i % 2 === 0), brass);
  // Its skirts, slit up the back and thrown wide, long and pointed.
  c.both((s) => { c.on = (p) => { const k = step(0.75, 0.3, p[1]) * 0.5; return [[B.hips, 1 - k], [s > 0 ? L : R, k]]; }; c.sway = (p) => step(0.7, 0.15, p[1]) * 0.04; c.color(coat);
    // From the slit behind (0) round to the open front (1).
    const fall = (y: number, r0: number, r1: number, from: number, to: number, drop = 0): V[] => arc(6, (t) => { const g = -Math.PI / 2 + mix(from, to, t), r = mix(r1, r0, t); return [s * Math.cos(g) * r, y + drop * t * t + (t > 0.05 && t < 0.95 ? 0 : 0.01), Math.sin(g) * r * 1.02 - 0.01]; });
    c.loft([fall(0.79, 0.205, 0.185, 0.02, 2.35), fall(0.6, 0.265, 0.27, 0.06, 2.2, 0.02), fall(0.42, 0.305, 0.37, 0.1, 2.0, 0.07), fall(0.18, 0.345, 0.496, 0.16, 1.74, 0.21)], { open: true, lining: 0x7a2320, shade: (_, i) => (i % 2 ? 1.12 : 0.82) }); edge(c, [...fall(0.18, 0.345, 0.496, 0.16, 1.74, 0.21), fall(0.42, 0.305, 0.37, 0.1, 2.0, 0.07)[6], fall(0.6, 0.265, 0.27, 0.06, 2.2, 0.02)[6], fall(0.79, 0.205, 0.185, 0.02, 2.35)[6]], brass, 0.011); c.sway = 0;
  });
  c.on = B.torso; c.color(dark); c.loft([ring([0, 0.8, 0], 0.2, 0.175, N), ring([0, 0.795, 0], 0.22, 0.194, N), ring([0, 0.735, 0], 0.224, 0.196, N), ring([0, 0.73, 0], 0.205, 0.175, N)]); c.color(brass); c.shine = 1; c.box([0, 0.765, 0.198], 0.095, 0.08, 0.026); c.color(dark); c.box([0, 0.765, 0.206], 0.05, 0.04, 0.02); c.shine = 0;
  // Sleeves with deep brass-edged cuffs, rope wound at the wrist, dark gloves.
  c.both((s) => { c.color(coat); arm(c, s, [0.108, 0.086, 0.074, 0.062], 8); c.on = s > 0 ? B.handL : B.handR; c.color(coat, 0.8); c.loft([ring([s * 0.374, 0.755, 0], 0.09, 0.09, 10), ring([s * 0.373, 0.76, 0], 0.112, 0.112, 10), ring([s * 0.366, 0.865, 0], 0.122, 0.122, 10), ring([s * 0.366, 0.87, 0], 0.09, 0.09, 10)]); c.color(brass); c.shine = 0.7; for (const [y, w] of [[0.765, 0.114], [0.858, 0.123]]) c.loft([ring([s * 0.37, y + 0.009, 0], w - 0.003, w - 0.003, 10), ring([s * 0.37, y, 0], w + 0.007, w + 0.007, 10), ring([s * 0.37, y - 0.009, 0], w - 0.003, w - 0.003, 10)]); c.shine = 0; c.color(0xc9a466); c.tube(arc(6, (t) => [s * mix(0.377, 0.382, t), 0.755 - t * 0.07, 0]), Array.from({ length: 7 }, (_, k) => (k % 2 ? 0.078 : 0.068)), 8, { shade: (k) => (k % 2 ? 1.05 : 0.6) }); });
  hands(c, 0x4a2c1c);
  // The mantle: three rows of feathers from his neck down over the right arm, the longest behind.
  for (const [n, reach, y, long, w] of [[7, 0.2, 1.205, 0.33, 0.07], [6, 0.12, 1.255, 0.27, 0.066], [5, 0.05, 1.285, 0.2, 0.056]] as const) for (let i = 0; i < n; i++) {
    const g = mix(1.0, -1.35, i / (n - 1)), out: V = [-Math.cos(g), 0, Math.sin(g)], a: V = [-0.19 + out[0] * reach, y, out[2] * reach * 0.85 - 0.01], far = long * (1 + 0.5 * step(0, -1.2, g)); c.on = (p) => { const k = 0.8 * step(0.2, 0.36, -p[0]) * step(-0.3, -0.12, p[2]); return [[B.torso, 1 - k], [B.armR, k]]; }; c.sway = (p) => Math.max(0, a[1] - p[1] - 0.05) * 0.05; c.shine = 0.1;
    c.color([0x2d2a3a, 0x3b3854, 0x262331][(i + n) % 3]); leaf(c, a, [a[0] + out[0] * far * 1.0, a[1] - far * 0.62, a[2] + out[2] * far * 0.75], w, [out[0] * 0.62, 0.78, out[2] * 0.62], 0.03);
  } c.sway = 0; c.shine = 0;
  c.on = B.torso; c.color(brass); c.shine = 1; c.ball([-0.14, 1.185, 0.13], 0.034, 0.034, 0.018, 8, 4); c.shine = 0;
  // Rope across the breast to a coil at the hip.
  rope(c, [[0.2, 1.2, -0.02], [0.175, 1.13, 0.17], [0.05, 0.98, 0.226], [-0.12, 0.83, 0.2], [-0.215, 0.77, 0.06]], 0.024, 0xc9a466, 5); rope(c, [[0.2, 1.2, -0.02], [0.13, 1.08, -0.215], [-0.05, 0.88, -0.22], [-0.2, 0.77, -0.06]], 0.024, 0xc9a466, 5);
  c.on = B.hips; for (let k = 0; k < 2; k++) rope(c, arc(8, (t) => [-0.305 - k * 0.03, 0.62 + Math.cos(t * 6.283) * 0.12, 0.05 + Math.sin(t * 6.283) * 0.105]), 0.02, 0xc9a466, 5);
  // A hard, handsome face: heavy level brows, a straight nose, a square jaw dark with beard, and a cold eye that has picked its man already.
  const on = face(c, { skin: K.skin, jaw: 1.1, long: 1.04, iris: 0xc98a2c, lid: 0.6, slant: 0.4, eye: 0.048, brow: [1.488, 1.527], browHex: 0x17121a, browThick: 0.0195, nose: [0.027, 0.012], paint: (p) => (1 - 0.16 * step(0.1, 0.15, Math.abs(p[0])) * step(1.42, 1.36, p[1]) * step(1.28, 1.33, p[1])) });
  // The beard, close along the jaw and full at the chin, and a moustache that joins it.
  c.color(0x1d171d); { const rows: [number, number, number][] = [[1.378, 1.3, 0.006], [1.33, 1.262, 0.012], [1.275, 1.232, 0.017], [1.228, 1.205, 0.016], [1.186, 1.176, 0.004]]; c.loft(rows.map(([side, front, out]) => arc(14, (t): V => { const u = Math.abs(t * 2 - 1), x = (t * 2 - 1) * mix(0.2, 0.225, step(1.2, 1.35, side)), y = mix(front, side, step(0.3, 0.75, u)); return on(x * step(1.15, 1.25, y) * 0.96 + x * 0.04, y, out); })), { open: true, lining: 0x1d171d, shade: (k, i) => (i % 2 ? 1.25 : 0.85) * (1 + k * 0.05) }); }
  c.tube([on(-0.03, 1.235, 0.008), on(0, 1.185, 0.03), [0.0, 1.125, 0.2]], [[0.05, 0.03], [0.044, 0.034], 0.004], 7, { shade: (_, i) => (i % 2 ? 1.25 : 0.85) });
  c.both((s) => c.tube([on(s * 0.004, 1.333, 0.01), on(s * 0.05, 1.33, 0.016), on(s * 0.092, 1.305, 0.012), on(s * 0.112, 1.262, 0.01)], [[0.013, 0.011], [0.0155, 0.012], [0.012, 0.009], 0.003], 5));
  // Teeth set in the corner of a smile that is not kind.
  mouth(c, on, -0.058, 0.066, (t) => 1.298 + Math.max(0, t - 0.4) * 0.03, (t) => 1.29 + Math.max(0, t - 0.4) * 0.03 - Math.sin(t * Math.PI) * 0.02, 0.6, 0x7d4034); c.color(0xffc84a); c.shine = 1; c.box(on(0.034, 1.294, 0.009), 0.013, 0.013, 0.006, [0, 0.2, 0], 0.002); c.shine = 0;
  // The old cut that crosses his right eye.
  c.color(0xf0b796); c.tube([on(-0.118, 1.575, 0.002), on(-0.105, 1.53, 0.012), on(-0.098, 1.5, 0.006)], [0.002, 0.006, 0.003], 4); c.tube([on(-0.088, 1.4, 0.004), on(-0.094, 1.365, 0.01), on(-0.082, 1.33, 0.006)], [0.003, 0.0065, 0.002], 4);
  // Black hair to the collar, in locks.
  c.color(0x1d1822); c.loft([ring([0, 1.6, -0.03], 0.236, 0.22, 14), ring([0, 1.5, -0.045], 0.254, 0.225, 14, { lift: (g) => Math.max(0, Math.sin(g)) * 0.1 }), ring([0, 1.36, -0.06], 0.25, 0.215, 14, { lift: (g) => Math.max(0, Math.sin(g)) * 0.22 }), ring([0, 1.24, -0.08], 0.215, 0.18, 14, { lift: (g, i) => Math.max(0, Math.sin(g)) * 0.33 - (i % 2) * 0.05 })], { shade: (_, i) => (i % 2 ? 1.35 : 0.75) });
  c.both((s) => { c.tube([[s * 0.2, 1.55, 0.13], [s * 0.232, 1.44, 0.115], [s * 0.228, 1.33, 0.09], [s * 0.25, 1.24, 0.1]], [0.03, 0.036, 0.026, 0.002], 5); }); c.tube([on(0.06, 1.6, 0.0), on(0.02, 1.565, 0.03), on(-0.03, 1.525, 0.022)], [0.03, 0.02, 0.002], 5);
  c.color(brass); c.shine = 1; c.tube(arc(7, (t) => [0.265, 1.345 + Math.cos(t * 6.283) * 0.03, 0.02 + Math.sin(t * 6.283) * 0.03]), Array(8).fill(0.007), 4, { caps: [false, false] }); c.shine = 0;
  // The hat. Three-cornered, but the front corner runs out and down like a beak, and the sides are swept up like wings.
  const H = 20, brim = (k: number, y: number): V[] => Array.from({ length: H }, (_, i): V => { const g = i / H * Math.PI * 2, u = Math.sin(g), q = Math.cos(g), beak = Math.max(0, u) ** 5, wing = Math.abs(q) ** 2.2, back = Math.max(0, -u) ** 3; const r = mix(0.24, 0.36 + beak * 0.2 + back * 0.05, k); return [q * r * (1 - 0.1 * k * wing), y + k * (wing * 0.17 - beak * 0.055 + back * 0.06) + 0.012 * Math.cos(g * 4) * k, -0.02 + u * r]; });
  c.color(black); c.loft([brim(0, 1.585), brim(0.5, 1.588), brim(1, 1.592)], { lining: 0x15131a }); c.color(brass); c.loft([brim(0.95, 1.6), brim(1.02, 1.604), brim(1.03, 1.586), brim(0.95, 1.584)]);
  c.color(black, 1.15); c.loft([ring([0, 1.575, -0.02], 0.24, 0.235, 16), ring([0, 1.67, -0.03], 0.222, 0.215, 16), ring([0, 1.745, -0.04], 0.175, 0.17, 16), ring([0, 1.775, -0.045], 0.08, 0.08, 16), ring([0, 1.778, -0.045], 0.005, 0.005, 16)]); c.color(coat); c.loft([ring([0, 1.59, -0.02], 0.246, 0.24, 16), ring([0, 1.595, -0.02], 0.252, 0.246, 16), ring([0, 1.64, -0.025], 0.24, 0.234, 16), ring([0, 1.645, -0.025], 0.225, 0.22, 16)]);
  // Three long feathers off the side of it.
  c.sway = (p) => Math.max(0, -0.1 - p[2]) * 0.09; for (const [x, y, z, h] of [[-0.6, 1.95, -0.46, black], [-0.47, 2.1, -0.4, coat], [-0.68, 1.79, -0.44, black]]) { c.color(h); leaf(c, [-0.235, 1.63, -0.02], [x, y, z], 0.056, [-0.6, 0.55, 0.35], 0.06); } c.sway = 0; c.color(brass); c.shine = 1; c.ball([-0.25, 1.625, 0.0], 0.034, 0.034, 0.034, 7, 5); c.shine = 0;
}

/**
 * Ember, the Gunner. The magazine went up with him inside it, and it was the magazine that came off worse. A great slab of a man whose
 * hair and beard have burnt ever since, fire still showing in the old wounds on his chest, and the barrel of the gun that did it on his back.
 */
function ember(c: Clay, K: Look): void {
  const hide = K.coat, iron = 0x4d515a, brass = 0xd99a35, N = 18, FIRE = [0x7a1a0c, 0xc8300e, 0xf2621a, 0xffa22e, 0xffdf86];
  c.both((s) => { c.color(0x3a2c26); leg(c, s, [0.142, 0.118, 0.1], 0.1, 10); boot(c, s, 0x241a17, 0.36, { r: 0.122, toe: 0.012 }); c.on = s > 0 ? B.footL : B.footR; const x = s * 0.13; c.color(iron); c.shine = 1; c.ball([x + s * 0.004, 0.05, 0.195], 0.12, 0.075, 0.09, 9, 4, { to: 0.55 }); c.loft([ring([x, 0.33, 0.03], 0.125, 0.115, 10), ring([x, 0.32, 0.03], 0.142, 0.13, 10), ring([x, 0.17, 0.02], 0.128, 0.122, 10), ring([x, 0.16, 0.02], 0.11, 0.11, 10)]); c.shine = 0; });
  // A chest like a wall: broad at the shoulder, bare, and lit from within along the scars.
  const T: V[][] = [ring([0, 1.27, -0.01], 0.13, 0.12, N), ring([0, 1.225, -0.005], 0.24, 0.17, N), ring([0, 1.14, 0.0], 0.345, 0.225, N), ring([0, 1.04, 0.01], 0.35, 0.25, N, { push: (g) => Math.max(0, Math.sin(g)) ** 2 * Math.abs(Math.cos(g)) ** 0.5 * 0.035 }), ring([0, 0.94, 0.008], 0.3, 0.215, N), ring([0, 0.82, 0.005], 0.265, 0.2, N), ring([0, 0.7, 0], 0.265, 0.205, N)];
  c.on = B.torso; c.color(K.skin); c.loft(T, { shade: (r, i) => (r === 4 ? 0.86 : 1.04) * (r > 1 && i === 4 || i === 5 ? 0.9 : 1) });
  const chest = (x: number, y: number, z: number): V => [x, y, z]; c.color(0x3a150c); const scar = (p: V[], w: number): void => { c.glow = 0; c.color(0x4a1c10); c.tube(p, p.map((_, i) => [w * 2 * (i === 0 || i === p.length - 1 ? 0.2 : 1), 0.006]), 5, { up: [0, 0, 1] }); c.color(0xff7a1e); c.glow = 1; c.tube(p.map((q): V => [q[0], q[1], q[2] + 0.005]), p.map((_, i) => [w * (i === 0 || i === p.length - 1 ? 0.15 : 1), 0.005]), 5, { up: [0, 0, 1] }); c.glow = 0; };
  scar([chest(-0.03, 1.15, 0.228), chest(-0.075, 1.105, 0.256), chest(-0.055, 1.06, 0.276), chest(-0.12, 1.01, 0.278), chest(-0.105, 0.96, 0.25)], 0.0125); scar([chest(-0.075, 1.105, 0.256), chest(-0.14, 1.12, 0.247), chest(-0.185, 1.08, 0.248)], 0.0095); scar([chest(-0.12, 1.01, 0.278), chest(-0.18, 1.0, 0.262), chest(-0.215, 0.955, 0.225)], 0.009); scar([chest(-0.055, 1.06, 0.276), chest(0.0, 1.025, 0.262), chest(0.045, 1.05, 0.274)], 0.009);
  // An open coat without sleeves, its collar and skirts burnt away in bites that still glow.
  const M = 14, open = (y: number, rx: number, rz: number, wide: number, up = 0): V[] => arc(M, (t) => { const g = Math.PI / 2 + wide + (Math.PI * 2 - wide * 2) * t; return [Math.cos(g) * rx, y + up * [0, 0.07, 0.02, 0.1, 0.0, 0.05, 0.11, 0.02][Math.round(t * M) % 8], Math.sin(g) * rz]; });
  c.color(hide); c.loft([open(1.33, 0.215, 0.18, 0.95), open(1.25, 0.25, 0.195, 0.85), open(1.17, 0.365, 0.243, 0.85), open(1.04, 0.372, 0.268, 0.88), open(0.92, 0.318, 0.24, 0.9), open(0.76, 0.29, 0.232, 0.88)], { open: true, lining: 0x2a1712, hex: (r, i) => (i === 0 || i === M ? 0x6e4a30 : r === 0 ? 0x2a1712 : undefined), shade: (_, i) => (i % 2 ? 1.12 : 0.9) });
  c.on = skirt(0.45); c.sway = (p) => step(0.6, 0.25, p[1]) * 0.02; const tail = [open(0.77, 0.29, 0.232, 0.95), open(0.55, 0.34, 0.3, 0.95), open(0.33, 0.385, 0.365, 1.0, 0.6), open(0.27, 0.395, 0.38, 1.0, 1), open(0.245, 0.4, 0.385, 1.0, 1)]; c.loft(tail.slice(0, 4), { open: true, lining: 0x2a1712, hex: (r) => (r === 3 ? 0x1a0f0c : undefined), shade: (_, i) => (i % 2 ? 1.18 : 0.82) }); c.glow = 0.7; c.loft(tail.slice(3), { open: true, hex: (r, i) => (r ? (i % 3 ? 0xff7a1e : 0xb8300e) : 0x3a120a), lining: 0x7a2208 }); c.glow = 0; c.sway = 0;
  // Belt with a buckle like a gunport, and iron shot at the hip.
  c.on = B.torso; c.color(0x1c1412); c.loft([ring([0, 0.815, 0.005], 0.275, 0.215, N), ring([0, 0.81, 0.005], 0.3, 0.242, N), ring([0, 0.72, 0.005], 0.302, 0.244, N), ring([0, 0.715, 0.005], 0.275, 0.215, N)]); c.color(brass); c.shine = 1; c.box([0, 0.765, 0.247], 0.15, 0.12, 0.03, [0, 0, 0], 0.014); c.shine = 0; c.color(0x1c1412); c.box([0, 0.765, 0.258], 0.09, 0.066, 0.02); c.color(0xff7a1e); c.glow = 1; c.box([0, 0.765, 0.263], 0.05, 0.03, 0.02); c.glow = 0;
  // Three grenades on a bandolier.
  c.color(0x2a1c15); c.tube([[0.27, 1.19, 0.06], [0.24, 1.12, 0.215], [0.06, 0.985, 0.262], [-0.12, 0.88, 0.235], [-0.26, 0.8, 0.12]], Array(5).fill([0.036, 0.013]), 5, { up: [0, 0, 1] }); for (const [x, y, z] of [[0.17, 1.075, 0.275], [0.03, 0.97, 0.3], [-0.115, 0.89, 0.28]]) { c.color(0x26262c); c.shine = 0.8; c.ball([x, y, z], 0.052, 0.052, 0.05, 8, 5); c.color(brass); c.tube([[x, y + 0.045, z], [x, y + 0.068, z]], [0.018, 0.016], 6); c.shine = 0; c.color(0xd8c9a0); c.tube([[x, y + 0.065, z], [x + 0.02, y + 0.095, z + 0.01]], [0.007, 0.005], 4); }
  // Arms like gun carriages: half a cannonball on one shoulder, iron bracers, bare hands.
  c.both((s) => { const up = s > 0 ? B.armL : B.armR; c.on = (p) => { const k = step(0.92, 0.82, p[1]); return [[up, 1 - k], [s > 0 ? B.handL : B.handR, k]]; }; c.color(K.skin); c.tube([[s * 0.25, 1.17, 0], [s * 0.335, 1.145, 0], [s * 0.375, 1.03, 0], [s * 0.372, 0.94, 0], [s * 0.376, 0.87, 0.004], [s * 0.378, 0.8, 0.004]], [0.1, 0.15, 0.134, 0.11, 0.117, 0.1], 10);
    c.on = s > 0 ? B.handL : B.handR; c.color(0x3a2620); c.loft([ring([s * 0.377, 0.845, 0], 0.09, 0.09, 10), ring([s * 0.377, 0.85, 0], 0.126, 0.126, 10), ring([s * 0.383, 0.68, 0], 0.092, 0.092, 10), ring([s * 0.383, 0.677, 0], 0.075, 0.075, 10)]); c.color(brass); c.shine = 1; for (const [y, r] of [[0.835, 0.127], [0.7, 0.099]]) c.loft([ring([s * 0.379, y + 0.013, 0], r - 0.004, r - 0.004, 10), ring([s * 0.379, y, 0], r + 0.008, r + 0.008, 10), ring([s * 0.379, y - 0.013, 0], r - 0.004, r - 0.004, 10)]); c.shine = 0; });
  c.on = B.armR; c.color(iron); c.shine = 1; c.ball([-0.345, 1.15, 0], 0.185, 0.165, 0.185, 12, 5, { to: 0.56, caps: [false, true], shade: (r) => (r === 5 ? 1.4 : 1) }); c.color(brass); for (let i = 0; i < 4; i++) { const g = i * 1.571 + 0.785; c.ball([-0.345 + Math.cos(g) * 0.182, 1.135, Math.sin(g) * 0.182], 0.018, 0.018, 0.018, 4, 3); } c.shine = 0;
  hands(c, K.skin, 1.65);
  // The gun on his back, from the right hip up past the left ear, still hot in the throat.
  c.on = B.torso; { const way: V = [0.6, 0.8, -0.03], o: V = [-0.21, 0.76, -0.37]; c.color(0x353840); c.shine = 0.9; c.spin(o, [[-0.1, 0.0], [-0.095, 0.03], [-0.06, 0.042], [-0.04, 0.03], [-0.015, 0.1], [0.02, 0.135], [0.3, 0.125], [0.31, 0.112], [0.62, 0.098], [0.63, 0.088], [0.93, 0.08], [0.95, 0.098], [1.0, 0.116], [1.03, 0.108], [1.03, 0.066]], 10, { axis: way }); c.color(brass); for (const [h, r] of [[0.3, 0.128], [0.625, 0.102], [0.05, 0.136]]) c.spin(o, [[h - 0.018, r - 0.006], [h - 0.012, r + 0.009], [h + 0.012, r + 0.009], [h + 0.018, r - 0.006]], 10, { axis: way }); c.shine = 0; c.color(0xff6a14); c.glow = 1.2; c.spin(o, [[1.032, 0.068], [0.96, 0.05], [0.96, 0.001]], 10, { axis: way, lining: 0xff6a14 }); c.glow = 0; }
  // A strong, still face: heavy brow, straight nose, and the ease of a man who has already been blown up.
  const on = face(c, { skin: K.skin, jaw: 1.06, long: 1.0, iris: 0xffa52a, lid: 0.55, slant: 0.14, brow: [1.512, 1.532], browHex: 0xd8481a, browThick: 0.019, nose: [0.036, 0.008], paint: () => 1.08 });
  mouth(c, on, -0.05, 0.05, (t) => 1.297 - (2 * t - 1) ** 2 * 0.002, (t) => 1.291 + (2 * t - 1) ** 2 * 0.003, 0, 0x77442f);
  // Fire for hair. Each tongue is dark at the root and white hot at the tip, and all of them lean back and lick upward.
  const flame = (a: V, lean: V, high: number, w: number, bend: number): void => {
    const n = 5, p: V[] = [], r: [number, number][] = [], up = (y: number): number => Math.min(1, Math.max(0, (y - a[1]) / high));
    for (let i = 0; i <= n; i++) { const t = i / n, k = w * (t < 0.2 ? 0.8 + t : (1 - (t - 0.2) / 0.8) ** 1.25 + 0.02); p.push([a[0] + lean[0] * t + Math.sin(t * Math.PI * 1.9) * bend, a[1] + high * t, a[2] + lean[2] * t + lean[1] * Math.sin(t * Math.PI)]); r.push([k, k * 0.7]); }
    c.glow = (q) => 0.12 + 0.8 * up(q[1]); c.sway = (q) => Math.abs(high) * up(q[1]) * 0.08; c.color(FIRE[2]); c.tube(p, r, 5, { hex: (i) => FIRE[Math.min(4, i)], shade: (_, i) => (i % 2 ? 1.12 : 0.88), caps: [false, false] }); c.glow = 0; c.sway = 0;
  };
  c.color(FIRE[0]); c.glow = 0.1; c.loft([ring([0, 1.48, -0.045], 0.246, 0.215, 14, { lift: (g, i) => Math.max(0, Math.sin(g)) * 0.15 - Math.max(0, -Math.sin(g)) * 0.12 - (i % 2) * 0.035 }), ring([0, 1.58, -0.03], 0.232, 0.222, 14, { lift: (g) => Math.sin(g) * 0.04 }), ring([0, 1.66, -0.03], 0.16, 0.155, 14), ring([0, 1.7, -0.03], 0.01, 0.01, 14)], { hex: (r) => FIRE[Math.min(1, r)] }); c.glow = 0;
  for (const [x, y, z, lx, lz, h, w, b] of [[0.02, 1.58, 0.12, 0.05, -0.1, 0.36, 0.09, 0.035], [0.12, 1.57, 0.08, 0.09, -0.12, 0.42, 0.085, -0.03], [-0.1, 1.57, 0.09, -0.05, -0.12, 0.46, 0.088, 0.035], [0.19, 1.49, 0.0, 0.14, -0.13, 0.36, 0.075, 0.03], [-0.19, 1.49, 0.0, -0.14, -0.13, 0.33, 0.075, -0.03], [0.05, 1.6, -0.06, 0.03, -0.17, 0.6, 0.105, -0.04], [-0.07, 1.6, -0.08, -0.07, -0.19, 0.5, 0.1, 0.04], [0.13, 1.45, -0.14, 0.12, -0.21, 0.42, 0.09, 0.03], [-0.13, 1.45, -0.14, -0.13, -0.21, 0.38, 0.09, -0.03]] as const) flame([x, y, z], [lx, 0, lz], h, w, b);
  // The beard burns downward and forward.
  c.color(FIRE[0]); c.glow = 0.12; c.loft([[-1, 1].flatMap((s) => (s < 0 ? [0.222, 0.21, 0.16, 0.085] : [0.085, 0.16, 0.21, 0.222]).map((x, i): V => { const k = s < 0 ? i : 3 - i; return on(s * x, [1.44, 1.35, 1.29, 1.262][k], 0.004); })), [-1, 1].flatMap((s) => (s < 0 ? [0.23, 0.2, 0.14, 0.05] : [0.05, 0.14, 0.2, 0.23]).map((x, i): V => { const k = s < 0 ? i : 3 - i, y = [1.4, 1.27, 1.205, 1.185][k]; return on(s * x, y, 0.022); }))], { open: true, lining: FIRE[0], hex: (r) => FIRE[r + 0] }); c.glow = 0;
  for (const [x, y, h, w, b] of [[0.01, 1.25, -0.27, 0.06, 0.02], [0.065, 1.255, -0.21, 0.056, -0.018], [-0.06, 1.255, -0.23, 0.056, 0.02], [0.12, 1.285, -0.18, 0.052, 0.016], [-0.12, 1.285, -0.165, 0.052, -0.016], [0.17, 1.33, -0.15, 0.046, -0.014], [-0.17, 1.33, -0.155, 0.046, 0.014], [0.208, 1.395, -0.13, 0.04, 0.01], [-0.208, 1.395, -0.12, 0.04, -0.01]] as const) flame(on(x, y, -0.02), [x * 0.18, 0.035, 0.03], h, w, b);
  c.both((s) => { c.color(FIRE[1]); c.glow = (p) => 0.15 + 0.6 * step(0.06, 0.15, Math.abs(p[0])); c.tube([on(s * 0.002, 1.334, 0.012), on(s * 0.045, 1.336, 0.022), on(s * 0.095, 1.312, 0.022), on(s * 0.135, 1.268, 0.03), on(s * 0.15, 1.215, 0.035)], [0.012, 0.024, 0.023, 0.014, 0.002], 6, { hex: (k) => FIRE[[1, 1, 2, 3, 4][k]], shade: (_, i) => (i % 2 ? 1.1 : 0.9) }); c.glow = 0; });
}

/**
 * Nix, the Diver. Nobody remembers signing him on: he came up the anchor chain one night with a grin and stayed. A hammerhead as wide as a
 * door, in half a sail held up with rope, with a broken harpoon in his back that he has never noticed.
 */
function nix(c: Clay, K: Look): void {
  const back = K.skin, pale = 0xe4e2d2, deep = 0x3b5563, cloth = 0xd8cba6, coral = K.trim, brass = 0xd99a3c, N = 20;
  /** Dark above and behind, pale before and below. */
  const hide = (g: number, more = 0): number => { const f = Math.sin(g); return f > 0.55 - more ? pale : f < -0.35 ? deep : back; };
  // Bowed legs in trousers cut from a sail, and three-toed feet.
  c.both((s) => { const up = s > 0 ? L : R, low = s > 0 ? B.footL : B.footR; c.on = (p) => { const k = step(0.42, 0.32, p[1]); return [[up, 1 - k], [low, k]]; }; c.color(back); c.tube([[s * 0.14, 0.5, 0], [s * 0.15, 0.37, 0.012], [s * 0.15, 0.24, 0], [s * 0.145, 0.1, -0.01]], [0.115, 0.118, 0.092, 0.096], 9, { hex: (_, i) => (i % 9 < 5 ? back : deep) });
    c.on = low; const toe = (u: number, l: number): void => { c.color(back); c.tube([[s * 0.145 + u * 0.05, 0.09, 0.0], [s * 0.145 + u * 0.09, 0.062, 0.11], [s * 0.145 + u * 0.115, 0.036, l]], [[0.07, 0.07], [0.056, 0.046], [0.036, 0.03]], 7); c.color(0xf0e6cc); c.tube([[s * 0.145 + u * 0.113, 0.042, l - 0.015], [s * 0.145 + u * 0.12, 0.034, l + 0.035], [s * 0.145 + u * 0.12, 0.004, l + 0.065]], [0.026, 0.02, 0.002], 5); }; toe(-1, 0.2); toe(0, 0.235); toe(1, 0.2);
    c.on = (p) => { const k = 0.75 * step(0.72, 0.6, p[1]); return [[B.hips, 1 - k], [up, k]]; }; const cut = [0.0, 0.05, 0.01, 0.075, 0.02, 0.04, 0.0, 0.06, 0.02, 0.05]; c.color(cloth); c.loft([ring([s * 0.1, 0.77, 0], 0.17, 0.2, 10), ring([s * 0.13, 0.62, 0.005], 0.175, 0.195, 10), ring([s * 0.15, 0.4, 0.008], 0.17, 0.178, 10, { lift: (_, i) => cut[i] })], { lining: 0x8a7f62, shade: (r, i) => (i % 2 ? 1.08 : 0.84) * (r === 2 ? 0.82 : 1) }); c.color(coral); c.box([s * 0.17, 0.58, 0.19], 0.1, 0.11, 0.022, [0.05, s * 0.18, 0.14], 0.004); });
  // The trunk: a barrel that never stops at a neck.
  c.on = B.torso; c.color(back); const wide = (g: number): number => Math.max(0, Math.sin(g)) ** 2 * 0.03; c.loft([ring([0, 1.36, 0.01], 0.215, 0.2, N), ring([0, 1.26, -0.015], 0.285, 0.22, N), ring([0, 1.15, -0.02], 0.375, 0.25, N), ring([0, 1.03, 0.0], 0.375, 0.275, N, { push: wide }), ring([0, 0.9, 0.012], 0.325, 0.27, N, { push: wide }), ring([0, 0.78, 0.01], 0.295, 0.25, N), ring([0, 0.68, 0], 0.27, 0.22, N)], { hex: (r, i) => hide(i / N * Math.PI * 2, r > 2 ? 0.12 : 0) });
  // Three old scratches.
  c.color(0x9aa6a4); for (const [x, y, z] of [[0.1, 1.13, 0.245], [0.135, 1.125, 0.235], [0.17, 1.115, 0.225]]) c.tube([[x - 0.015, y + 0.035, z - 0.01], [x, y, z + 0.004], [x + 0.012, y - 0.04, z + 0.018]], [0.001, 0.006, 0.001], 4);
  // Gills.
  c.both((s) => { for (let k = 0; k < 3; k++) { c.color(0x6e2f35); c.tube([[s * 0.2, 1.36 - k * 0.012, 0.12 - k * 0.055], [s * (0.247 + k * 0.004), 1.29 - k * 0.01, 0.125 - k * 0.055], [s * 0.272, 1.225, 0.115 - k * 0.055]], [[0.002, 0.003], [0.013, 0.01], [0.002, 0.003]], 4); } });
  // A rope for a belt, a coral sash through it, a brass porthole ring for a buckle.
  c.on = B.hips; rope(c, arc(16, (t) => [Math.cos(t * 6.283) * 0.312, 0.755, 0.008 + Math.sin(t * 6.283) * 0.268]), 0.027, 0xb98f52, 6); c.color(coral); c.sway = (p) => step(0.74, 0.35, p[1]) * 0.03; c.loft([[[-0.17, 0.77, 0.25], [-0.07, 0.77, 0.28]], [[-0.2, 0.6, 0.275], [-0.07, 0.6, 0.3]], [[-0.23, 0.4, 0.285], [-0.15, 0.45, 0.3]]], { open: true, lining: 0x9a3f28 }); c.sway = 0; c.color(brass); c.shine = 1; c.tube(arc(10, (t) => [Math.cos(t * 6.283) * 0.056 - 0.02, 0.755 + Math.sin(t * 6.283) * 0.056, 0.302]), Array(11).fill(0.016), 5, { caps: [false, false] }); c.shine = 0;
  // Arms as thick as her spars, a fin on each, wrapped at the wrist; and claws.
  c.both((s) => { const up = s > 0 ? B.armL : B.armR, low = s > 0 ? B.handL : B.handR; c.on = (p) => { const k = step(0.92, 0.82, p[1]); return [[up, 1 - k], [low, k]]; }; c.color(back); c.tube([[s * 0.25, 1.18, -0.01], [s * 0.35, 1.14, 0], [s * 0.39, 1.02, 0], [s * 0.392, 0.9, 0], [s * 0.392, 0.8, 0.004], [s * 0.388, 0.68, 0.006]], [0.1, 0.15, 0.13, 0.112, 0.122, 0.088], 10, { hex: (k, i) => { const inner = s > 0 ? i < 2 || i > 8 : i > 3 && i < 7; return k > 0 && inner ? pale : i > 5 && i < 9 ? deep : undefined; } });
    c.on = low; c.color(deep); c.loft([[0.42, 0.84, -0.03, 0.09, 0.03], [0.52, 0.89, -0.09, 0.07, 0.02], [0.61, 0.97, -0.15, 0.036, 0.01], [0.66, 1.05, -0.2, 0.003, 0.002]].map(([x, y, z, w, d]): V[] => [[s * (x + w * 0.6), y - w, z], [s * x, y, z + d], [s * (x - w * 0.6), y + w, z], [s * x, y, z - d]])); for (let k = 0; k < 3; k++) { c.color(k % 2 ? 0xb9ac86 : cloth); c.tube([[s * 0.387, 0.755 - k * 0.028, 0.005], [s * 0.388, 0.72 - k * 0.028, 0.005]], [0.108 - k * 0.005, 0.104 - k * 0.005], 9); }
    for (let k = 0; k < 4; k++) { c.color(0xf0e6cc); const z = 0.075 - k * 0.032; c.tube([[s * 0.43, 0.548, z], [s * 0.412, 0.512, z + 0.004], [s * 0.375, 0.5, z + 0.006]], [0.016, 0.013, 0.001], 5); } });
  hands(c, back, 1.75);
  // The great fin, notched, and the harpoon somebody left there.
  c.on = B.torso; c.color(deep); c.loft([[1.33, -0.2, 0.1, 0.05], [1.44, -0.29, 0.0, 0.038], [1.58, -0.4, -0.14, 0.026], [1.73, -0.49, -0.29, 0.015], [1.83, -0.54, -0.44, 0.004]].map(([y, z0, z1, w]): V[] => { const z = (z0 + z1) / 2 - 0.13, l = (z1 - z0) / 2; return [[0, y - 0.1, z + l], [w, y - 0.1, z], [0, y - 0.13, z - l * 1.15], [-w, y - 0.1, z]]; }), { caps: [false, true] });
  c.color(0x9a6a3c); c.tube([[-0.19, 1.13, -0.2], [-0.3, 1.38, -0.42], [-0.335, 1.46, -0.49]], [0.019, 0.019, 0.022], 6); c.color(0xe0bd84); c.tube([[-0.33, 1.45, -0.485], [-0.352, 1.51, -0.52]], [0.021, 0.004], 5); rope(c, [[-0.29, 1.355, -0.4], [-0.32, 1.27, -0.45], [-0.31, 1.12, -0.46], [-0.34, 1.0, -0.44]], 0.0115, 0xc9a466, 5); c.color(0x7a2a24); c.ball([-0.195, 1.135, -0.21], 0.04, 0.035, 0.025, 7, 4);
  // The tail, out behind and round to his left, where it is seen from every side, with a tall crooked blade at the end of it.
  c.on = B.hips; c.sway = (p) => step(-0.2, -0.6, p[2]) * 0.06; c.color(back); c.tube([[0, 0.8, -0.15], [0.04, 0.71, -0.31], [0.15, 0.59, -0.45], [0.31, 0.52, -0.55], [0.47, 0.53, -0.61], [0.54, 0.55, -0.62]], [[0.2, 0.17], [0.155, 0.135], [0.115, 0.1], [0.075, 0.068], [0.045, 0.046], [0.034, 0.038]], 9, { hex: (_, i) => (i > 0 && i < 4 ? pale : i > 4 ? deep : undefined) });
  c.color(deep); for (const [x, y] of [[0.79, 1.02], [0.7, 0.22]]) { const at = (u: number, t: number, w: number): V => [mix(0.53, x, t ** 1.4) + u, mix(0.55, y, t), -0.63 - t * 0.05 + w]; c.loft([[0, 0.085, 0.025], [0.45, 0.07, 0.016], [0.8, 0.036, 0.009], [1, 0.002, 0.002]].map(([t, u, w]): V[] => [at(u, t, 0), at(0, t, w), at(-u, t, 0), at(0, t, -w)])); } c.sway = 0;
  // The head. The jaw comes first: a blunt snout, open from side to side in a grin.
  c.on = B.head; const J = 20, jaw = (y: number, rx: number, rz: number, z: number): V[] => ring([0, y, z], rx, rz, J); c.color(back); c.loft([jaw(1.19, 0.15, 0.13, 0.03), jaw(1.235, 0.215, 0.2, 0.05), jaw(1.3, 0.242, 0.245, 0.055), jaw(1.4, 0.25, 0.262, 0.05), jaw(1.49, 0.24, 0.25, 0.04), jaw(1.56, 0.2, 0.2, 0.02)], { hex: (r, i) => (r < 4 ? hide(i / J * Math.PI * 2, 0.35) : i > J / 2 ? deep : undefined) });
  const lip = (x: number, y: number, lift: number): V => { const u = Math.min(0.98, Math.abs(x) / 0.247); return [x, y, 0.053 + 0.254 * Math.sqrt(1 - u * u) + lift]; }, top = (t: number): number => 1.392 + (2 * t - 1) ** 2 * 0.045, low = (t: number): number => 1.392 + (2 * t - 1) ** 2 * 0.045 - Math.sin(t * Math.PI) ** 0.75 * 0.118, across = (t: number): number => mix(-0.205, 0.205, t), Q = 12;
  c.color(0x5a1518); c.loft([arc(Q, (t) => lip(across(t), top(t), 0.004)), arc(Q, (t) => lip(across(t), (top(t) + low(t)) / 2, 0.006)), arc(Q, (t) => lip(across(t), low(t), 0.004))], { open: true, shade: (r) => [0.35, 0.6, 1.2][r] }); c.color(0xc4545a); c.loft([arc(6, (t) => lip(mix(-0.09, 0.09, t), mix(1.33, 1.315, Math.sin(t * Math.PI)) , 0.009)), arc(6, (t) => lip(mix(-0.075, 0.075, t), 1.3 - Math.sin(t * Math.PI) * 0.012, 0.012))], { open: true });
  c.color(0xc3c1b2); for (const [f, k] of [[low, -0.004], [top, 0.006]] as const) c.tube(arc(Q, (t) => lip(across(t), f(t) + k, 0.004)), Array.from({ length: Q + 1 }, (_, i) => (i === 0 || i === Q ? 0.005 : 0.0135)), 5, { hex: () => (k > 0 ? back : undefined) });
  c.color(0xfff4d8); for (const [n, f, d] of [[9, top, -1], [8, low, 1]] as const) for (let i = 0; i < n; i++) { const t = mix(0.1, 0.9, (i + 0.5) / n), h = (i % 3 === 1 ? 0.046 : 0.036) * (0.6 + 0.4 * Math.sin(t * Math.PI)), x = across(t), y = f(t) + d * -0.002; c.loft([[lip(x - 0.0165, y, 0.007), lip(x, y, 0.021), lip(x + 0.0165, y, 0.007)], [lip(x - 0.001, y + d * h, 0.013), lip(x, y + d * h, 0.015), lip(x + 0.001, y + d * h, 0.013)]], { open: true, lining: 0xfff4d8 }); }
  // One tooth of gold.
  c.color(0xffc84a); c.shine = 1; { const x = 0.078, y = top(0.69) + 0.002; c.loft([[lip(x - 0.018, y, 0.009), lip(x, y, 0.025), lip(x + 0.018, y, 0.009)], [lip(x - 0.001, y - 0.05, 0.016), lip(x, y - 0.05, 0.018), lip(x + 0.001, y - 0.05, 0.016)]], { open: true, lining: 0xffc84a }); } c.shine = 0;
  // The hammer, laid across the brow: thick in the middle, scalloped in front, a knob at each end for the eye.
  const W = 15, bar = Array.from({ length: W }, (_, k): V[] => { const u = k / (W - 1) * 2 - 1, a = Math.abs(u), x = u * 0.54, end = a > 0.98 ? 0.35 : 1, knob = Math.exp(-(((a - 0.86) / 0.12) ** 2)), mid = Math.exp(-((a / 0.42) ** 2)), h = (0.062 + mid * 0.055 + knob * 0.03) * end, d = (0.115 + mid * 0.12 + knob * 0.012) * end, z = 0.12 - a * a * 0.085 + 0.014 * Math.cos(u * Math.PI * 4), y = 1.545 + a * 0.035 - a ** 4 * 0.02; return Array.from({ length: 10 }, (_, i): V => { const g = i / 10 * Math.PI * 2, s = Math.sin(g), q = Math.cos(g); return [x, y + s * h, z + Math.sign(q) * Math.abs(q) ** 0.8 * d]; }); });
  c.color(back); c.loft(bar, { caps: [true, true], hex: (_, i) => (i > 5 ? pale : i > 0 && i < 5 ? (i < 4 ? deep : back) : back), shade: (r, i) => (i > 5 ? 0.92 : r % 2 ? 1.05 : 0.95) });
  // Nostrils, and spots over the top.
  c.color(0x22323b); c.both((s) => c.tube([[s * 0.2, 1.545, 0.262], [s * 0.245, 1.55, 0.247], [s * 0.285, 1.557, 0.222]], [0.002, 0.009, 0.002], 4)); c.color(0x7f9ba6); for (const [x, z, r] of [[-0.12, 0.1, 0.022], [0.07, 0.03, 0.026], [0.2, 0.09, 0.018], [-0.27, 0.06, 0.02], [0.33, 0.07, 0.015]]) c.ball([x, 1.655 - Math.abs(x) * 0.13 - Math.abs(x) ** 2 * 0.1, z], r, 0.006, r, 6, 3);
  // The eyes, forward on their knobs, gold and slit, with a heavy lid that makes him look amused.
  c.both((s) => { const o: V = [s * 0.452, 1.562, 0.166]; c.color(0x1b2a32); c.ball(o, 0.068, 0.064, 0.04, 10, 6); c.color(0xffc53a); c.glow = 0.25; c.ball([o[0], o[1], o[2] + 0.012], 0.053, 0.05, 0.04, 10, 6); c.glow = 0; c.color(0x14100c); c.ball([o[0] - s * 0.005, o[1] - 0.003, o[2] + 0.034], 0.0125, 0.034, 0.02, 7, 5); c.color(0xffffff); c.glow = 0.4; c.ball([o[0] + 0.015, o[1] + 0.016, o[2] + 0.046], 0.009, 0.01, 0.006, 5, 3); c.glow = 0;
    c.color(deep); c.loft([0, 0.35, 0.7, 1].map((j) => Array.from({ length: 10 }, (_, i): V => { const g = i / 10 * Math.PI * 2, a = j * 0.4 * Math.PI, q = Math.sin(a) * 0.069, x = Math.cos(g) * q, y = Math.cos(a) * 0.069, tilt = s * 0.2; return [o[0] + x * Math.cos(tilt) - y * Math.sin(tilt), o[1] + x * Math.sin(tilt) + y * Math.cos(tilt), o[2] + 0.004 + Math.sin(g) * Math.sin(a) * 0.058]; }))); });
  // Two gold rings through the edge of the hammer.
  c.color(brass); c.shine = 1; for (const x of [-0.33, -0.385]) c.tube(arc(8, (t) => [x, 1.487 + Math.cos(t * 6.283) * 0.034, 0.1 + Math.sin(t * 6.283) * 0.034]), Array(9).fill(0.0085), 4, { caps: [false, false] }); c.shine = 0;
}

/**
 * Tully, the Shipwright. When something of his broke, he made it again out of oak. A barrel for a breastplate, a turned table leg where
 * a leg was, planks and a saw on his back, and a beard no wind will ever get the shavings out of.
 */
function tully(c: Clay, K: Look): void {
  const oak = 0xb07a42, pale = 0xe8c78e, iron = 0x5b5f69, green = K.coat, N = 18;
  // One boot, and one leg out of a captain's table.
  c.color(K.legs); leg(c, 1, [0.14, 0.12, 0.1]); boot(c, 1, 0x4a2f1f, 0.33, { r: 0.12, cuff: 0x6a4630, toe: 0.012 });
  c.color(K.legs); c.on = R; c.tube([[-0.12, 0.76, 0], [-0.13, 0.6, 0], [-0.13, 0.47, 0]], [0.14, 0.135, 0.125], 10); c.color(0x3a261a); c.tube([[-0.13, 0.5, 0], [-0.13, 0.41, 0]], [0.137, 0.118], 10); c.on = B.footR; c.color(oak); c.spin([-0.13, 0.42, 0], [[0, 0.08], [-0.04, 0.085], [-0.055, 0.05], [-0.075, 0.05], [-0.095, 0.085], [-0.13, 0.095], [-0.18, 0.075], [-0.25, 0.042], [-0.27, 0.042], [-0.285, 0.066], [-0.31, 0.066], [-0.325, 0.045], [-0.38, 0.04]], 10, { shade: (r) => (r === 2 || r === 7 || r === 11 ? 0.65 : 1.05) }); c.color(iron); c.shine = 1; c.spin([-0.13, 0.05, 0], [[0, 0.052], [-0.045, 0.058], [-0.05, 0.001]], 9); c.shine = 0;
  // Shirt, and over it the barrel: fourteen staves and three hoops.
  c.on = B.torso; c.color(green); c.loft([ring([0, 1.24, 0], 0.13, 0.12, N), ring([0, 1.18, 0], 0.27, 0.2, N), ring([0, 1.1, 0], 0.32, 0.25, N), ring([0, 0.72, 0], 0.3, 0.25, N), ring([0, 0.66, 0], 0.25, 0.21, N)]);
  const M = 28, stave = (y: number, x: number, z: number): V[] => ring([0, y, 0.015], x, z, M, { push: (_, i) => (i % 2 ? 0 : -0.012) }); c.color(oak);
  c.loft([stave(1.135, 0.285, 0.235), stave(1.14, 0.318, 0.27), stave(1.05, 0.352, 0.315), stave(0.93, 0.368, 0.342), stave(0.81, 0.352, 0.325), stave(0.71, 0.318, 0.284), stave(0.71, 0.29, 0.255)], { hex: (_, i) => [oak, oak, 0xa06c38, 0xa06c38, 0xc08a50, 0xc08a50, 0xb07a42, 0xb07a42, 0x966232, 0x966232][i % 10], shade: (r, i) => (i % 2 ? 1.08 : 0.7) * (r === 0 || r === 6 ? 0.6 : 1) });
  c.color(iron); c.shine = 1; for (const [y, x, z] of [[1.085, 0.345, 0.304], [0.93, 0.374, 0.348], [0.765, 0.344, 0.314]]) c.loft([ring([0, y + 0.022, 0.015], x - 0.006, z - 0.006, N), ring([0, y + 0.02, 0.015], x + 0.008, z + 0.008, N), ring([0, y - 0.02, 0.015], x + 0.008, z + 0.008, N), ring([0, y - 0.022, 0.015], x - 0.006, z - 0.006, N)]); c.shine = 0;
  // Straps over the shoulders, and a tool belt with what hangs from it.
  c.color(0x4a2f1c); c.both((s) => c.tube([[s * 0.19, 1.12, 0.265], [s * 0.2, 1.225, 0.1], [s * 0.19, 1.225, -0.09], [s * 0.18, 1.11, -0.25]], Array(4).fill([0.034, 0.013]), 5, { up: [0, 1, 0] })); c.on = B.hips; c.loft([ring([0, 0.72, 0.01], 0.3, 0.26, N), ring([0, 0.715, 0.01], 0.318, 0.282, N), ring([0, 0.645, 0.01], 0.312, 0.276, N), ring([0, 0.64, 0.01], 0.29, 0.25, N)]); c.color(K.trim); c.shine = 1; c.box([0, 0.68, 0.293], 0.095, 0.085, 0.024); c.shine = 0;
  c.sway = (p) => step(0.66, 0.4, p[1]) * 0.012; c.color(0x8a5c30); c.tube([[0.27, 0.72, 0.16], [0.295, 0.44, 0.19]], [0.02, 0.023], 6); c.color(iron); c.shine = 1; c.box([0.27, 0.735, 0.16], 0.07, 0.065, 0.15, [0, 0.5, 0], 0.012); c.shine = 0; for (const [x, z, h] of [[-0.2, 0.22, 0xc23a22], [-0.255, 0.165, K.trim], [-0.295, 0.1, 0x2f6f72]]) { c.color(h); c.tube([[x, 0.75, z], [x, 0.66, z]], [0.021, 0.017], 6); c.color(0x9aa0aa); c.shine = 1; c.tube([[x, 0.66, z], [x, 0.52, z * 1.02]], [[0.013, 0.007], [0.017, 0.004]], 4); c.shine = 0; } c.sway = 0;
  // Arms like capstan bars, sleeves rolled.
  c.both((s) => { const up = s > 0 ? B.armL : B.armR; c.on = up; c.color(green); c.tube([[s * 0.24, 1.17, 0], [s * 0.33, 1.13, 0], [s * 0.37, 1.0, 0], [s * 0.38, 0.93, 0]], [0.1, 0.138, 0.128, 0.122], 10); c.color(green, 1.3); c.tube([[s * 0.378, 0.955, 0], [s * 0.38, 0.9, 0]], [0.135, 0.132], 10); c.on = (p) => { const k = step(0.92, 0.82, p[1]); return [[up, 1 - k], [s > 0 ? B.handL : B.handR, k]]; }; c.color(K.skin); c.tube([[s * 0.378, 0.92, 0], [s * 0.383, 0.83, 0.005], [s * 0.384, 0.73, 0.005], [s * 0.384, 0.67, 0.005]], [0.093, 0.105, 0.08, 0.066], 9); });
  hands(c, K.skin, 1.65);
  // On his back: three planks spread like a fan, and a saw.
  c.on = B.torso; for (const [x, tilt, h, k] of [[0.17, -0.24, 1.0, 1], [0.0, -0.02, 1.18, 0.9], [-0.17, 0.2, 0.94, 1.08]]) { c.color(pale, k); c.box([x * 1.35, 1.14 + h * 0.1, -0.36 - Math.abs(x) * 0.12], 0.15, h, 0.04, [0.06, 0, tilt], 0.008); c.color(0x9a6a3c); const e = 1.14 + h * 0.6; c.box([x * 1.35 - Math.sin(tilt) * h * 0.44, e - 0.1 * Math.abs(tilt) - 0.035, -0.335 - Math.abs(x) * 0.12], 0.152, 0.03, 0.046, [0.06, 0, tilt], 0.004); }
  rope(c, [[-0.33, 1.0, -0.26], [-0.2, 1.01, -0.42], [0, 1.015, -0.43], [0.2, 1.01, -0.42], [0.33, 1.0, -0.26]], 0.02, 0xc9a466, 5);
  { const from: V = [0.42, 0.72, -0.43], to: V = [-0.44, 1.5, -0.45], teeth = 11, dx = (to[0] - from[0]) / teeth, dy = (to[1] - from[1]) / teeth, n: V = [-0.67, -0.74, 0]; c.color(0xc3cad4); c.shine = 1; const blade = (z: number): V[] => { const o: V[] = []; for (let i = 0; i <= teeth; i++) { const w = mix(0.13, 0.07, i / teeth); o.push([from[0] + dx * i - n[0] * w, from[1] + dy * i - n[1] * w, z]); } for (let i = teeth; i > 0; i--) { o.push([from[0] + dx * i, from[1] + dy * i, z], [from[0] + dx * (i - 0.5) + n[0] * 0.032, from[1] + dy * (i - 0.5) + n[1] * 0.032, z]); } o.push([from[0], from[1], z]); return o; };
    const a = blade(-0.442), b = blade(-0.455); c.loft([a, b]); const T = teeth + 1; for (const f of [a, b]) c.loft([f.slice(0, T), Array.from({ length: T }, (_, i): V => { const k = teeth - i; return i === 0 ? f[f.length - 1] : f[T + k * 2]; })], { open: true, lining: 0xc3cad4 }); c.shine = 0; c.color(0x7a4a26); c.tube(arc(8, (t) => [from[0] + 0.075 + Math.cos(t * 6.283) * 0.07, from[1] - 0.02 + Math.sin(t * 6.283) * 0.085, -0.448]), Array(9).fill(0.022), 5, { caps: [false, false] }); }
  // Broad and ruddy, brows like brooms, laughing under it all.
  const on = face(c, { skin: K.skin, jaw: 1.12, iris: 0x3f7f9a, lid: 0.16, slant: -0.1, brow: [1.53, 1.523], browHex: K.hair, browThick: 0.025, nose: [0.04, -0.004], eye: 0.05, paint: (p) => 1 + 0.12 * step(0.13, 0.05, Math.hypot(Math.abs(p[0]) - 0.15, p[1] - 1.39)) });
  c.color(0xd8694a); c.ball(on(0, 1.392, 0.036), 0.056, 0.05, 0.048, 9, 6);
  // The beard: four falls of it, broad as his chest, over the hoops. The moustache lies on top.
  c.color(K.hair); const fall = (g: number, i: number): number => (i % 2 ? 0.012 : -0.012) + Math.max(0, Math.sin(g)) * 0.004; c.on = (p) => { const k = step(1.24, 1.05, p[1]) * 0.6; return [[B.head, 1 - k], [B.torso, k]]; };
  c.loft([ring([0, 1.405, 0.03], 0.232, 0.17, 20), ring([0, 1.34, 0.06], 0.262, 0.2, 20, { push: fall }), ring([0, 1.24, 0.1], 0.285, 0.225, 20, { push: fall }), ring([0, 1.12, 0.15], 0.262, 0.225, 20, { push: fall }), ring([0, 1.0, 0.2], 0.19, 0.185, 20, { push: fall }), ring([0, 0.9, 0.24], 0.1, 0.12, 20, { push: (g, i) => fall(g, i) * 0.6 }), ring([0, 0.83, 0.26], 0.012, 0.02, 20)], { shade: (r, i) => (i % 2 ? 1.06 : 0.76) * (r === 0 ? 0.85 : 1) });
  c.on = B.head; c.both((s) => { c.color(K.hair, 1.1); c.tube([on(s * 0.004, 1.352, 0.03), on(s * 0.06, 1.352, 0.05), [s * 0.15, 1.31, 0.235], [s * 0.225, 1.325, 0.175], [s * 0.245, 1.375, 0.15]], [0.02, 0.036, 0.034, 0.022, 0.004], 7); c.color(K.hair); c.tube([[s * 0.225, 1.5, -0.03], [s * 0.245, 1.44, -0.01], [s * 0.24, 1.36, 0.02]], [0.03, 0.045, 0.04], 6); }); c.color(0x6a2418); c.ball(on(0, 1.318, 0.03), 0.045, 0.018, 0.02, 7, 4);
  // Shavings in it, curled as they left the plane.
  c.color(0xf3cf92); c.on = (p) => [[B.head, 0.45], [B.torso, 0.55 + p[1] * 0]]; for (const [x, y, z, r, d] of [[-0.13, 1.12, 0.36, 0.055, 1], [0.15, 1.2, 0.315, 0.05, -1], [0.04, 0.99, 0.385, 0.046, 1]]) c.loft(arc(9, (t) => [t, 0, 0]).map(([t]) => { const g = t * 9 * d, q = r * (1 - t * 0.5); return [[x + Math.cos(g) * q, y + Math.sin(g) * q, z + t * 0.03], [x + Math.cos(g) * q * 0.94, y + Math.sin(g) * q * 0.94, z + t * 0.03 + 0.042]] as V[]; }), { open: true, lining: 0xd9ac68 });
  // A knitted cap, pushed back, and a pencil behind the ear.
  c.on = B.head; c.color(0xb5512c); c.loft([ring([0, 1.545, -0.03], 0.238, 0.23, 16, { lift: (g) => Math.sin(g) * 0.035 }), ring([0, 1.6, -0.04], 0.232, 0.225, 16, { lift: (g) => Math.sin(g) * 0.03 }), ring([0, 1.68, -0.07], 0.18, 0.175, 16), ring([0, 1.735, -0.11], 0.09, 0.09, 16), ring([0, 1.755, -0.14], 0.01, 0.01, 16)], { shade: (_, i) => (i % 2 ? 1.1 : 0.82) }); c.color(0xb5512c, 1.35); c.loft([ring([0, 1.525, -0.028], 0.24, 0.232, 16, { lift: (g) => Math.sin(g) * 0.035 }), ring([0, 1.535, -0.028], 0.262, 0.254, 16, { lift: (g) => Math.sin(g) * 0.035 }), ring([0, 1.585, -0.032], 0.262, 0.254, 16, { lift: (g) => Math.sin(g) * 0.033 }), ring([0, 1.595, -0.032], 0.235, 0.228, 16, { lift: (g) => Math.sin(g) * 0.033 })], { shade: (_, i) => (i % 2 ? 1.1 : 0.85) });
  c.color(0xf0c23a); c.tube([[0.262, 1.49, -0.09], [0.258, 1.52, 0.12]], [0.012, 0.012], 6); c.color(0x2a1a14); c.tube([[0.258, 1.52, 0.12], [0.257, 1.524, 0.148]], [0.011, 0.001], 5);
}

/** What each hero of the five looks like, by look. */
const MAKERS: Record<number, (c: Clay, K: Look) => void> = { 0: rook, 1: ember, 2: nix, 3: tully, 13: smoke };
export const sculpted = (who: number): boolean => who in MAKERS;
export function sculpt(who: number, K: Look): ReturnType<Clay['build']> { const c = new Clay(); MAKERS[who](c, K); return c.build(); }
