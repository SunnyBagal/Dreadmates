import * as THREE from 'three';
import type { V } from '../build.ts';
import { Parts, lathe, loft } from './shape.ts';

const BRASS = 0xa8713a, DARK = 0x1c1a1c;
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
  // The pointer you steer by: a ring round the letter ahead, a neck down to a four-pointed star on the pivot, and a spike over the rim. It never turns.
  m.color(BRASS, 0.95); lathe(m, on(0, 0.1116, 0.026), out, [[0, 0.043], [0.007, 0.043], [0.007, 0.032], [0, 0.032]], 18, [0.8, 1.25, 0.6]);
  const plate = (pts: [number, number][], hue: number): void => { m.color(BRASS, hue); loft(m, [0.026, 0.033].map((d) => pts.map(([x, u]) => on(x, u, d))), { crease: 0.99, shade: () => 0.8 }); };
  plate([[-0.02, 0.022], [-0.024, 0.074], [0.024, 0.074], [0.02, 0.022]], 1.15);
  plate([[0, 0.05], [0.02, 0.018], [0.056, 0], [0.02, -0.018], [0, -0.078], [-0.02, -0.018], [-0.056, 0], [-0.02, 0.018]], 1.15);
  plate([[0, 0.214], [0.02, 0.18], [0, 0.146], [-0.02, 0.18]], 1.3);
  m.color(DARK, 1.3); m.ball(on(0, 0, 0.034), 0.013, 0.013, 0.008, 8, 5);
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

/** What is painted on the card: eight wedges, great letters at the quarters and small ones between, on bone-grey enamel. The dial on the screen matches it. */
export function cardTexture(): THREE.Texture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, ink = '#2b1a10', h = S / 2, half = Math.PI / 8;
  g.translate(h, h);
  const spoke = (a: number, f: () => void) => { g.save(); g.rotate(a); f(); g.restore(); };
  for (let i = 0; i < 8; i++) spoke(i * Math.PI / 4, () => { g.fillStyle = i % 2 ? '#aeaaa1' : '#d5d0c4'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, -Math.PI / 2 - half - 0.01, -Math.PI / 2 + half + 0.01); g.fill(); });
  g.fillStyle = '#8d8a848c'; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill();
  g.fillStyle = '#e9e6dec0';
  for (let i = 0; i < 8; i++) spoke(i * Math.PI / 4, () => { const l = i % 2 ? 94 : 121; g.beginPath(); g.moveTo(0, 0); g.lineTo(-15, -37); g.lineTo(0, -l); g.lineTo(15, -37); g.fill(); });
  for (let i = 0; i < 8; i++) spoke(i * Math.PI / 4 + half, () => { g.fillStyle = '#3a261a'; g.beginPath(); g.moveTo(-2, -60); g.lineTo(2, -60); g.lineTo(5, -256); g.lineTo(-5, -256); g.fill(); });
  g.strokeStyle = '#1d120a66'; g.lineWidth = 18; g.beginPath(); g.arc(0, 0, 249, 0, 7); g.stroke();
  // Letters, cut with a broad pen. Drawn here, so they look the same on every computer.
  type Pen = (p: CanvasRenderingContext2D) => void;
  const N: Pen = (p) => { p.moveTo(-28, 38); p.lineTo(-28, -38); p.lineTo(28, 38); p.lineTo(28, -38); };
  const E: Pen = (p) => { p.moveTo(25, -36); p.lineTo(-20, -36); p.lineTo(-20, 36); p.lineTo(27, 36); p.moveTo(-20, 0); p.lineTo(17, 0); };
  const Z: Pen = (p) => { p.moveTo(26, -25); p.bezierCurveTo(14, -48, -28, -42, -25, -17); p.bezierCurveTo(-22, 6, 27, -5, 27, 19); p.bezierCurveTo(27, 45, -18, 45, -28, 22); };
  const W: Pen = (p) => { p.moveTo(-42, -38); p.lineTo(-21, 36); p.lineTo(0, -26); p.lineTo(21, 36); p.lineTo(42, -38); };
  const write = (draw: Pen, x: number, size: number, hue: string) => { g.save(); g.translate(x, -168); g.scale(size, size); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.miterLimit = 3; g.lineWidth = 16; g.strokeStyle = hue; g.beginPath(); draw(g); g.stroke(); g.restore(); };
  [[N], [N, E], [E], [Z, E], [Z], [Z, W], [W], [N, W]].forEach((word, i) => spoke(i * Math.PI / 4, () => {
    if (word.length === 1) write(word[0], 0, 0.95, ink); else word.forEach((l, k) => write(l, k ? 26 : -26, 0.52, '#57514a'));
  }));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
