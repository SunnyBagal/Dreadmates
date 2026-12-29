import * as THREE from 'three';
import type { V } from '../build.ts';
import { Parts, lathe, loft } from './shape.ts';

const BRASS = 0xcb9238, DARK = 0x1c1a1c, RED = 0xc4261b;
/** Where the card goes on the compass: its middle, and how far the whole face leans back. */
export const CARD = { y: 0.215, z: -0.012, lean: 0.36 } as const;

/** Brass-ringed compass to stand beside the wheel, 0.42 across, facing -z (toward the helmsman) and leaning back a little. No card: that turns, so it is separate. */
export function helmCompass(): THREE.BufferGeometry {
  const p = new Parts(), m = p.metal, s = Math.sin(CARD.lean), c = Math.cos(CARD.lean);
  /** A point on the leaning face: `x` along it, `u` up it, `d` out of it toward the helmsman. */
  const on = (x: number, u: number, d: number): V => [x, CARD.y + u * c + d * s, CARD.z + u * s - d * c];
  const n = 26, face = on(0, 0, 0), out = [0, s, -c] as const;
  // Bowl behind, and a heavy stepped ring round the glass.
  m.color(BRASS, 0.62); lathe(m, on(0, 0, -0.075), out, [[0, 0], [0.004, 0.09], [0.03, 0.158], [0.066, 0.181]], n);
  m.color(BRASS); lathe(m, face, out, [[-0.01, 0.18], [-0.006, 0.19], [0.018, 0.19], [0.03, 0.184], [0.03, 0.177], [0.02, 0.173], [0.02, 0.169], [-0.004, 0.167]], n, [0.8, 0.95, 1.4, 1.2, 0.85, 1.1, 0.4]);
  m.color(DARK); m.disc(on(0, 0, -0.006), out, 0, 0.172, n);
  // Studs round the ring, a bigger one at each quarter.
  for (let i = 0; i < 8; i++) { if (i === 2) continue; const g = (i / 8) * Math.PI * 2, q = on(Math.cos(g) * 0.182, Math.sin(g) * 0.182, 0.031); m.color(BRASS, 1.35); m.ball(q, i % 2 ? 0.006 : 0.009, i % 2 ? 0.006 : 0.009, 0.006, 6, 4); }
  // The mark you steer by: a red-faced prow at the top, reaching in over the card.
  const prow = (k: number, d: number, tip: number): V[] => [on(-0.034 * k, 0.212, d), on(0.034 * k, 0.212, d), on(0.028 * k, 0.176, d), on(0, tip, d), on(-0.028 * k, 0.176, d)];
  m.color(BRASS, 1.15); loft(m, [prow(1, 0.014, 0.142), prow(1, 0.032, 0.142), prow(0.8, 0.036, 0.147)], { crease: 0.99, shade: (r) => (r ? 1.4 : 0.85) });
  p.plain.color(RED, 1.1); const f = prow(0.62, 0.0375, 0.154); p.plain.quad(f[0], f[1], f[2], f[4], out); p.plain.quad(f[4], f[2], f[3], f[3], out);
  // It hangs between the arms of a yoke, on two knurled screws, over a round foot.
  m.color(BRASS, 0.8);
  const arc = Array.from({ length: 13 }, (_, i) => { const g = Math.PI + (i / 12) * Math.PI; return [Math.cos(g) * 0.197, CARD.y + Math.sin(g) * 0.197] as const; });
  loft(m, arc.map(([x, y], i): V[] => { const g = Math.PI + (i / 12) * Math.PI, w = 0.02 + Math.sin((i / 12) * Math.PI) * 0.014, z = 0.026, a = Math.cos(g) * 0.007, b = Math.sin(g) * 0.007; return [[x + a, y + b, z - w], [x + a, y + b, z + w], [x - a, y - b, z + w], [x - a, y - b, z - w]]; }), { crease: 0.8, shade: (_, i) => (i === 0 ? 1.15 : 0.9) });
  for (const k of [1, -1]) { m.color(BRASS, 1.1); lathe(m, [k * 0.188, CARD.y + 0.004, 0.02], [k, 0, 0], [[0, 0.013], [0.01, 0.013], [0.01, 0.024], [0.018, 0.026], [0.022, 0.018], [0.022, 0]], 8, [1, 1, 1.3, 1, 1.2]); }
  m.color(BRASS, 0.95); lathe(m, [0, 0, 0.026], [0, 1, 0], [[0, 0.085], [0.012, 0.085], [0.02, 0.062], [0.034, 0.04]], 14, [1, 1.35, 0.9]);
  return p.build();
}

/** A flat round card for it, 0.34 across, facing -z, with uv 0..1 across its face. */
export function compassCard(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.17, 28);
  g.rotateY(Math.PI);
  return g;
}

/** What is painted on the card: four great letters, north in red under a crown of points, on aged paper. */
export function cardTexture(): THREE.Texture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, ink = '#1d2f3a', red = '#c02318', paper = '#f2e6c6', h = S / 2;
  const wash = g.createRadialGradient(h, h, 60, h, h, h);
  wash.addColorStop(0, '#fbf3dc'); wash.addColorStop(0.75, paper); wash.addColorStop(1, '#d3b987');
  g.fillStyle = wash; g.fillRect(0, 0, S, S);
  g.translate(h, h);
  const spoke = (a: number, f: () => void) => { g.save(); g.rotate(a); f(); g.restore(); };
  // Rim: a dark band with a pale notch every eleven degrees.
  g.strokeStyle = ink; g.lineWidth = 20; g.beginPath(); g.arc(0, 0, 243, 0, 7); g.stroke();
  for (let i = 0; i < 32; i++) spoke(i * Math.PI / 16, () => { g.fillStyle = paper; g.fillRect(-(i % 4 ? 2 : 4), -251, i % 4 ? 4 : 8, 16); });
  // Star: long points at the quarters, short ones between, each half in shade.
  const ray = (long: number, wide: number, dark: string, light: string) => { for (const [s, fill] of [[1, dark], [-1, light]] as const) { g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * wide, -wide); g.lineTo(0, -long); g.closePath(); g.fill(); g.lineWidth = 3; g.strokeStyle = ink; g.stroke(); } };
  for (let i = 0; i < 4; i++) spoke((i + 0.5) * Math.PI / 2, () => { ray(150, 20, '#6d8790', '#cfc6a6'); g.fillStyle = ink; g.beginPath(); g.moveTo(0, -222); g.lineTo(13, -196); g.lineTo(0, -170); g.lineTo(-13, -196); g.fill(); });
  for (let i = 0; i < 4; i++) spoke(i * Math.PI / 2, () => ray(100, 26, i ? ink : red, i ? '#efe3c0' : '#f3b49a'));
  g.fillStyle = '#c8923c'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = ink; g.stroke();
  // Letters, cut with a broad pen. Drawn here, so they look the same on every computer.
  const letters: ((p: CanvasRenderingContext2D) => void)[] = [
    (p) => { p.moveTo(-28, 38); p.lineTo(-28, -38); p.lineTo(28, 38); p.lineTo(28, -38); },
    (p) => { p.moveTo(25, -36); p.lineTo(-20, -36); p.lineTo(-20, 36); p.lineTo(27, 36); p.moveTo(-20, 0); p.lineTo(17, 0); },
    (p) => { p.moveTo(26, -25); p.bezierCurveTo(14, -48, -28, -42, -25, -17); p.bezierCurveTo(-22, 6, 27, -5, 27, 19); p.bezierCurveTo(27, 45, -18, 45, -28, 22); },
    (p) => { p.moveTo(-42, -38); p.lineTo(-21, 36); p.lineTo(0, -26); p.lineTo(21, 36); p.lineTo(42, -38); },
  ];
  letters.forEach((draw, i) => spoke(i * Math.PI / 2, () => {
    g.translate(0, -160); g.scale(1.22, 1.22); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.miterLimit = 3;
    for (const [w, style] of [[30, paper], [17, i ? ink : red]] as const) { g.lineWidth = w; g.strokeStyle = style; g.beginPath(); draw(g); g.stroke(); }
  }));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
