import type * as THREE from 'three';
import type { Builder, V } from '../build.ts';
import { Parts, lathe, loft, section, tube } from './shape.ts';

const BRASS = 0xc9923a, STEEL = 0xc2dcf6, IRON = 0x525c69, WALNUT = 0x7a4626, DARK = 0x17130f, LEATHER = 0x4a2a1c;
const deg = Math.PI / 180;

/** Cutlass, 0.85 m from pommel to tip. The edge is below, and the guard loops under the knuckles. */
export function cutlass(): THREE.BufferGeometry {
  const { wood, metal, plain, build } = open();
  // Blade: a flat back, a hollow side, and a bright ground edge. It swells before the point.
  const N = 11, z0 = 0.075, z1 = 0.775;
  metal.color(STEEL);
  loft(metal, Array.from({ length: N }, (_, i): V[] => {
    const t = i / (N - 1), tip = Math.max(0, (t - 0.8) / 0.2), y = 0.022 + 0.055 * t * t - tip * tip * 0.012, w = (0.052 + 0.02 * Math.sin(t * 2.4)) * (1 - tip * tip * 0.97), k = 0.0042 * (1 - t * 0.45);
    return [[-k, y, z0 + (z1 - z0) * t], [k, y, z0 + (z1 - z0) * t], [k * 0.75, y - w * 0.3, z0 + (z1 - z0) * t], [k, y - w * 0.64, z0 + (z1 - z0) * t], [0, y - w, z0 + (z1 - z0) * t - tip * 0.004], [-k, y - w * 0.64, z0 + (z1 - z0) * t], [-k * 0.75, y - w * 0.3, z0 + (z1 - z0) * t]];
  }), { crease: 0.995, shade: (r, i) => [1.1, 0.72, 0.86, 1.45, 1.45, 0.86, 0.72][i] * (r % 3 === 1 ? 0.96 : 1) });
  // Guard: a brass shell with a rolled rim, and a bow back to the pommel.
  metal.color(BRASS);
  lathe(metal, [0, -0.004, 0.078], [0, 0, -1], [[0, 0.012], [0.002, 0.036], [0.012, 0.054], [0.018, 0.058], [0.021, 0.054], [0.015, 0.046], [0.008, 0]], 14, [1.1, 1, 1.2, 1.3, 0.8, 0.55]);
  loft(metal, ([[-0.05, 0.066], [-0.071, 0.042], [-0.078, 0.005], [-0.068, -0.034], [-0.043, -0.06], [-0.014, -0.069]] as const).map(([y, z], i) => section(y, z, [-130, -110, -88, -65, -45, -20][i] * deg, 0.022 - Math.abs(i - 2) * 0.0016, 0.0085, 6)), { shade: (_, i) => (i === 1 || i === 4 ? 1.2 : 0.95) });
  metal.ball([0, 0.001, -0.066], 0.019, 0.021, 0.015, 9, 6); metal.color(BRASS, 1.25); metal.ball([0, 0.001, -0.08], 0.007, 0.007, 0.006, 6, 4);
  // Grip: leather bound with cord, thicker in the palm.
  wood.color(WALNUT); wood.bar([0, 0, -0.05], [0, 0, -0.056], 0.016, 0.016, 9);
  plain.color(LEATHER);
  const turns = 9, ridge: [number, number][] = [], shades: number[] = [];
  for (let i = 0; i < turns; i++) { const r = 0.0155 + Math.sin((i + 0.5) / turns * Math.PI) * 0.0035; ridge.push([i * 0.0125, r - 0.002], [i * 0.0125 + 0.006, r + 0.0015]); shades.push(0.85, 1.35); }
  ridge.push([turns * 0.0125, 0.014]);
  lathe(plain, [0, 0, -0.052], [0, 0, 1], ridge, 9, shades);
  return build();
}

function open() { const p = new Parts(); return { wood: p.wood, metal: p.metal, plain: p.plain, build: () => p.build() }; }

/** A flintlock's works on one side: plate, cock with its flint, pan and frizzen. `x` is the outer face of the stock. */
function lock(m: Builder, side: number, x: number, y: number, z: number, k: number): void {
  const at = (py: number, pz: number, out = 0): V => [side * (x + out * k), y + py * k, z + pz * k];
  // Plate, longer behind, with a lighter bevel round it.
  const plate = (out: number, grow: number): V[] => ([[0.014, -0.055], [0.017, 0.05], [0.004, 0.06], [-0.013, 0.05], [-0.014, -0.045], [-0.002, -0.066]] as const).map(([py, pz]) => at(py * grow, pz * grow, out));
  m.color(IRON, 1.25); loft(m, [plate(-0.004, 1), plate(0.002, 1), plate(0.004, 0.9)], { from: false, crease: 0.99, shade: (r) => (r ? 1.5 : 1) });
  // Cock: an S that leans back, jaws forward, gripping the flint in leather.
  m.color(IRON, 1.45);
  const cock = [[-0.004, -0.012, 0.0085], [0.012, -0.024, 0.0065], [0.027, -0.024, 0.0055], [0.037, -0.013, 0.006], [0.04, 0.002, 0.0055]];
  tube(m, cock.map(([py, pz]) => at(py, pz, 0.009)), cock.map((c) => c[2] * k), 6);
  m.bar(at(0.036, -0.004, 0.009), at(0.056, -0.007, 0.009), 0.0035 * k, 0.0045 * k, 6);
  m.color(0x8b6a45); m.boxAt(0.011 * k, 0.005 * k, 0.012 * k, side * (x + 0.009 * k), y + 0.043 * k, z + 0.003 * k, 0, 0);
  m.color(0x2e3238); m.boxAt(0.009 * k, 0.005 * k, 0.012 * k, side * (x + 0.009 * k), y + 0.043 * k, z + 0.012 * k, 0, 0);
  m.color(IRON, 1.7); m.disc(at(-0.004, -0.012, 0.0185), [side, 0, 0], 0, 0.0045 * k, 6);
  // Pan, and the steel the flint strikes.
  m.color(BRASS); m.bar(at(0.008, 0.026, 0.002), at(0.01, 0.026, 0.017), 0.009 * k, 0.007 * k, 6);
  m.color(IRON, 1.3);
  loft(m, ([[0.014, 0.036], [0.026, 0.034], [0.044, 0.04]] as const).map(([py, pz]): V[] => [at(py, pz, 0.002), at(py, pz, 0.016), at(py, pz + 0.005, 0.016), at(py, pz + 0.005, 0.002)]), { crease: 0.8 });
}

/** Brass loop under the stock, with the trigger in it. */
function trigger(m: Builder, y: number, z: number, k: number): void {
  m.color(BRASS); loft(m, ([[0.006, -0.036, -120], [-0.014, -0.028, -60], [-0.022, 0, 0], [-0.016, 0.026, 50], [0.004, 0.036, 65]] as const).map(([py, pz, a]) => section(y + py * k, z + pz * k, a * deg, 0.013 * k, 0.0055 * k, 4, 1)), { crease: 0.4 });
  m.color(IRON, 1.4); tube(m, [[0, y + 0.01 * k, z], [0, y - 0.004 * k, z - 0.001], [0, y - 0.015 * k, z + 0.006 * k]], [0.0035 * k, 0.003 * k, 0.002 * k], 4);
}

/** Eight-sided at the breech, round toward the muzzle, with a dark bore. */
function gunBarrel(m: Builder, x: number, y: number, z0: number, z1: number, r: number, hex: number): void {
  const L = z1 - z0, step = z0 + L * 0.4;
  m.color(hex);
  loft(m, [section(y, z0, 0, r * 2.15, r * 2.15, 8, 1, x), section(y, step, 0, r * 2, r * 2, 8, 1, x)], { crease: 0.99, to: false, shade: (_, i) => (i % 2 ? 1 : 1.18) });
  lathe(m, [x, y, step], [0, 0, 1], [[0, r * 1.12], [0.006, r * 1.12], [0.008, r * 0.9], [L * 0.6 - 0.022, r * 0.8], [L * 0.6 - 0.016, r * 1.05], [L * 0.6 - 0.003, r * 1.08], [L * 0.6, r * 0.95]], 9, [1.4, 1, 1, 1.3, 1.4, 1.5]);
  m.color(hex, 1.5); m.disc([x, y, z1], [0, 0, 1], r * 0.62, r * 0.95, 9);
  m.color(DARK, 0.5); m.disc([x, y, z1 - 0.0004], [0, 0, 1], 0, r * 0.64, 9);
}

/** Flintlock pistol, 0.4 m. Two barrels side by side, one for each shot, each with its own lock. The muzzle is at z = 0.32, y = 0.06. */
export function pistol(): THREE.BufferGeometry {
  const { wood, metal, build } = open();
  const stock = [[-0.078, -0.052, 66, 0.036, 0.042], [-0.052, -0.04, 64, 0.031, 0.036], [-0.02, -0.026, 60, 0.031, 0.037], [0.012, -0.004, 46, 0.034, 0.042], [0.034, 0.026, 22, 0.042, 0.048], [0.042, 0.06, 4, 0.05, 0.046], [0.043, 0.112, 0, 0.05, 0.04], [0.043, 0.15, 0, 0.045, 0.034], [0.046, 0.236, 0, 0.041, 0.027], [0.049, 0.25, 0, 0.033, 0.016]];
  wood.color(WALNUT); loft(wood, stock.map(([y, z, a, w, h]) => section(y, z, a * deg, w, h, 10)), { shade: (r, i) => (i === 2 || i === 7 ? 1.16 : 1) * (r === 0 ? 0.85 : 1) });
  // Brass: a heavy cap on the butt, a cap at the nose, and a strap over the hand.
  metal.color(BRASS);
  loft(metal, [[-0.071, -0.049, 0.042, 0.047, 66], [-0.079, -0.0525, 0.047, 0.053, 66], [-0.09, -0.057, 0.044, 0.05, 66], [-0.099, -0.061, 0.026, 0.03, 66]].map(([y, z, w, h, a]) => section(y, z, a * deg, w, h, 10, 0.9)), { shade: (r) => [1.35, 1, 0.9][r] });
  loft(metal, [[0.046, 0.228, 0.045, 0.031], [0.046, 0.232, 0.047, 0.033], [0.0465, 0.248, 0.044, 0.029], [0.049, 0.256, 0.034, 0.018]].map(([y, z, w, h]) => section(y, z, 0, w, h, 10)), { shade: (r) => [1.3, 1, 1.15][r] });
  for (const s of [1, -1]) { gunBarrel(metal, s * 0.0125, 0.06, 0.044, 0.32, 0.0118, 0x74879c); lock(metal, s, 0.0245, 0.046, 0.066, 0.86); }
  metal.color(IRON); metal.bar([0, 0.066, 0.05], [0, 0.066, 0.31], 0.0045, 0.004, 5); // Rib between the barrels.
  metal.color(BRASS, 1.2); metal.ball([0, 0.0725, 0.3], 0.003, 0.004, 0.006, 5, 3);
  trigger(metal, 0.012, 0.052, 0.9);
  wood.color(0xb07b48); wood.bar([0, 0.034, 0.2], [0, 0.042, 0.3], 0.005, 0.005, 6); metal.color(BRASS); metal.bar([0, 0.0414, 0.292], [0, 0.0425, 0.306], 0.006, 0.0068, 7);
  return build();
}

/** Flintlock rifle, 1.35 m, its lock on the right. The muzzle is at z = 0.95, y = 0.07. */
export function rifle(): THREE.BufferGeometry {
  const { wood, metal, plain, build } = open();
  const stock = [[-0.056, -0.385, 4, 0.044, 0.122], [-0.05, -0.33, 5, 0.044, 0.112], [-0.036, -0.21, 7, 0.043, 0.09], [-0.018, -0.1, 11, 0.038, 0.06], [-0.004, -0.035, 14, 0.035, 0.045], [0.01, 0.015, 16, 0.036, 0.044], [0.031, 0.07, 8, 0.043, 0.054], [0.04, 0.11, 0, 0.046, 0.054], [0.042, 0.17, 0, 0.045, 0.05], [0.049, 0.24, 0, 0.038, 0.038], [0.054, 0.55, 0, 0.034, 0.032], [0.056, 0.8, 0, 0.03, 0.026], [0.058, 0.815, 0, 0.022, 0.016]];
  wood.color(WALNUT, 1.05); loft(wood, stock.map(([y, z, a, w, h]) => section(y, z, a * deg, w, h, 10)), { shade: (r, i) => (i === 2 || i === 7 ? 1.18 : 1) * (r === 0 ? 0.88 : 1) });
  // Butt plate, a patch box in the butt, and three bands holding the barrel down.
  metal.color(BRASS);
  loft(metal, [[-0.056, -0.381, 0.047, 0.127], [-0.0565, -0.389, 0.048, 0.129], [-0.057, -0.395, 0.04, 0.118]].map(([y, z, w, h]) => section(y, z, 0.07, w, h, 10)), { shade: (r) => (r ? 1.25 : 1) });
  metal.boxAt(0.004, 0.036, 0.09, -0.0222, -0.044, -0.28, 0, 0.0018); metal.color(BRASS, 1.35); metal.boxAt(0.003, 0.03, 0.006, -0.0243, -0.044, -0.245, 0, 0);
  metal.color(BRASS);
  for (const [z, k] of [[0.36, 1], [0.58, 0.95], [0.795, 0.86]]) loft(metal, [-0.011, -0.007, 0.007, 0.011].map((d) => section(0.0615, z + d, 0, (Math.abs(d) > 0.01 ? 0.038 : 0.041) * k, (Math.abs(d) > 0.01 ? 0.05 : 0.053) * k, 10, 0.85)), { from: false, to: false, shade: (r) => (r === 1 ? 1 : 1.35) });
  gunBarrel(metal, 0, 0.07, 0.085, 0.95, 0.0135, 0x6b7e93);
  lock(metal, -1, 0.0225, 0.045, 0.105, 1.05);
  metal.color(IRON, 1.3); metal.disc([0.0232, 0.045, 0.08], [1, 0, 0], 0, 0.006, 7); metal.disc([0.0232, 0.045, 0.135], [1, 0, 0], 0, 0.006, 7);
  metal.color(IRON); metal.boxAt(0.014, 0.008, 0.006, 0, 0.086, 0.21, 0, 0); metal.color(BRASS, 1.3); metal.boxAt(0.003, 0.008, 0.014, 0, 0.084, 0.925, 0, 0);
  trigger(metal, 0.004, 0.075, 1.1);
  wood.color(0xb07b48); wood.bar([0, 0.043, 0.45], [0, 0.0515, 0.89], 0.005, 0.005, 6); metal.color(BRASS); metal.bar([0, 0.0513, 0.88], [0, 0.0517, 0.9], 0.006, 0.007, 7);
  // Cord bound round the wrist, where the hand goes.
  plain.color(LEATHER); loft(plain, Array.from({ length: 11 }, (_, i) => { const t = i / 10; return section(-0.013 + 0.0225 * t, -0.075 + 0.085 * t, 14 * deg, (i % 2 ? 0.044 : 0.039), (i % 2 ? 0.054 : 0.049), 8, 0.9); }), { shade: (r) => (r % 2 ? 0.85 : 1.3), crease: 0.3 });
  return build();
}
