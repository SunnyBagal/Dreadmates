import * as THREE from 'three';
import { rng } from '@dreadmates/shared';

/** Repeating value noise on an n-by-n lattice, where n is a power of two. */
export function lattice(n: number, seed: number): (x: number, y: number) => number {
  const m = n - 1, r = rng(seed), g = Float32Array.from({ length: n * n }, () => r());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    const x0 = xi & m, x1 = (xi + 1) & m, y0 = (yi & m) * n, y1 = ((yi + 1) & m) * n;
    return (g[y0 + x0] * (1 - fx) + g[y0 + x1] * fx) * (1 - fy) + (g[y1 + x0] * (1 - fx) + g[y1 + x1] * fx) * fy;
  };
}
function data(size: number, f: (u: number, v: number, out: number[]) => void, aniso = 8): THREE.DataTexture {
  const px = new Uint8Array(size * size * 4), o = [0, 0, 0, 255];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    o[3] = 255;
    f(x / size, y / size, o);
    for (let k = 0; k < 4; k++) px[(y * size + x) * 4 + k] = Math.max(0, Math.min(255, o[k]));
  }
  const t = new THREE.DataTexture(px, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
/** Turn a height function into a normal map. */
function normals(size: number, h: (u: number, v: number) => number, strength: number): THREE.DataTexture {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = h(x / size, y / size);
  const at = (x: number, y: number) => H[((y + size) % size) * size + ((x + size) % size)];
  return data(size, (u, v, o) => {
    const x = Math.round(u * size), y = Math.round(v * size);
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    o[0] = (dx / l * 0.5 + 0.5) * 255; o[1] = (dy / l * 0.5 + 0.5) * 255; o[2] = (1 / l * 0.5 + 0.5) * 255;
  });
}

let wood: { map: THREE.Texture; normalMap: THREE.Texture } | undefined;
/** Brushed wood grain, running along u. Near white, so vertex colour supplies the paint. Made once and shared. */
export function woodTextures(): { map: THREE.Texture; normalMap: THREE.Texture } {
  if (wood) return wood;
  const a = lattice(8, 1), b = lattice(64, 2), c = lattice(16, 3);
  const h = (u: number, v: number) => {
    const bend = a(u * 8, v * 8) * 0.03;
    const streak = b(u * 4, (v + bend) * 64) * 0.55 + b(u * 8 + 9, (v + bend) * 64 * 2) * 0.25;
    return streak + c(u * 16, v * 16) * 0.25;
  };
  const map = data(512, (u, v, o) => {
    const k = 150 + h(u, v) * 118;
    // Broad brush patches: warmer light, cooler dark.
    const w = (a(u * 8 + 3, v * 8 + 5) - 0.5) * 26;
    o[0] = k + w; o[1] = k + w * 0.6; o[2] = k + w * 0.15 - 4;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return (wood = { map, normalMap: normals(512, h, 2.2) });
}

/** r: lacy foam, g: cloud-like noise, b: finer noise, a: broad noise. */
export function noiseTexture(): THREE.Texture {
  const n1 = lattice(8, 10), n2 = lattice(16, 11), n3 = lattice(32, 12), n4 = lattice(64, 13), n0 = lattice(4, 14);
  const cells = 9, r = rng(15), pts = Array.from({ length: cells * cells }, () => [r(), r()]);
  return data(256, (u, v, o) => {
    const wu = u + (n2(u * 16, v * 16) - 0.5) * 0.045, wv = v + (n2(u * 16 + 5, v * 16 + 3) - 0.5) * 0.045;
    const X = wu * cells, Y = wv * cells, xi = Math.floor(X), yi = Math.floor(Y);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[(((yi + j) % cells) + cells) % cells * cells + (((xi + i) % cells) + cells) % cells];
      const d = Math.hypot(xi + i + p[0] - X, yi + j + p[1] - Y);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const lace = 1 - Math.min(1, (d2 - d1) * 2.1);
    const fbm = n1(u * 8, v * 8) * 0.5 + n2(u * 16, v * 16) * 0.27 + n3(u * 32, v * 32) * 0.15 + n4(u * 64, v * 64) * 0.08;
    o[0] = (lace * 0.78 + n3(u * 32, v * 32) * 0.3) * 255;
    o[1] = fbm * 255;
    o[2] = (n3(u * 32 + 7, v * 32) * 0.6 + n4(u * 64, v * 64 + 3) * 0.4) * 255;
    o[3] = (n0(u * 4, v * 4) * 0.6 + n1(u * 8 + 2, v * 8) * 0.4) * 255;
  });
}
export function rippleNormals(): THREE.Texture {
  const a = lattice(8, 20), b = lattice(16, 21), c = lattice(32, 22);
  // Folded noise gives soft creases, like brush strokes on water.
  const fold = (n: number) => 1 - Math.abs(n * 2 - 1);
  return normals(256, (u, v) => fold(a(u * 8, v * 8)) * 0.6 + fold(b(u * 16, v * 16)) * 0.3 + c(u * 32, v * 32) * 0.12, 5);
}

/** What the crew's mark is painted in, until their flag says otherwise. */
export const SAIL_MARK = '#a8322a';
/** Sailcloth: stitched panels, a few patches, and the crew's mark. Give it an `old` one to paint that afresh. */
export function sailTexture(mark: boolean, paint = SAIL_MARK, old?: THREE.CanvasTexture): THREE.CanvasTexture {
  // Every unmarked sail is cut from the same cloth, painted once. A marked one is its own ship's, to repaint.
  return mark ? sailcloth(mark, paint, old) : (plain ??= sailcloth(false, paint));
}
let plain: THREE.CanvasTexture | undefined;
function sailcloth(mark: boolean, paint: string, old?: THREE.CanvasTexture): THREE.CanvasTexture {
  const s = 1024, c = (old?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!, r = rng(5);
  g.fillStyle = '#f1e2c0'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(${170 + r() * 50},${130 + r() * 40},${80 + r() * 30},${0.05 + r() * 0.1})`;
    g.fillRect(i * 128, 0, 128, s);
    g.fillStyle = 'rgba(110,78,44,.45)'; g.fillRect(i * 128, 0, 3, s);
    g.fillStyle = 'rgba(255,248,225,.5)'; g.fillRect(i * 128 + 4, 0, 3, s);
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(140,96,50,${r() * 0.05})`;
    g.beginPath(); g.ellipse(r() * s, r() * s, 20 + r() * 90, 10 + r() * 50, r() * 3, 0, 7); g.fill();
  }
  // The mark: a grinning wave under a broken crown.
  if (mark) {
  g.save(); g.translate(512, 520);
  g.fillStyle = paint; g.beginPath(); g.arc(0, 0, 262, 0, 7); g.fill();
  g.fillStyle = '#f4e6c6';
  g.beginPath(); g.moveTo(-190, 20); g.quadraticCurveTo(-120, -70, -40, 0); g.quadraticCurveTo(40, 66, 100, -6);
  g.quadraticCurveTo(140, -52, 196, 8); g.quadraticCurveTo(150, 176, 0, 186); g.quadraticCurveTo(-150, 176, -190, 20); g.fill();
  g.beginPath(); g.moveTo(-118, -72); g.lineTo(-140, -190); g.lineTo(-66, -128); g.lineTo(-10, -212); g.lineTo(34, -134); g.lineTo(76, -160); g.lineTo(122, -196); g.lineTo(108, -84);
  g.quadraticCurveTo(60, -34, 6, -76); g.quadraticCurveTo(-50, -118, -118, -72); g.fill();
  g.fillStyle = paint;
  g.beginPath(); g.ellipse(-72, 52, 24, 30, 0.2, 0, 7); g.ellipse(74, 50, 24, 30, -0.2, 0, 7); g.fill();
  g.lineWidth = 15; g.strokeStyle = paint; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-86, 112); g.quadraticCurveTo(0, 172, 90, 106); g.stroke();
  for (let x = -54; x <= 60; x += 28) { g.lineWidth = 8; g.beginPath(); g.moveTo(x, 118); g.lineTo(x + 2, 152); g.stroke(); }
  g.restore();
  }
  // Weathering over the paint, so it looks brushed on.
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(241,226,192,${r() * 0.22})`; g.fillRect(r() * s, r() * s, 2 + r() * 5, 10 + r() * 40); }
  for (const [x, y, w, h, a] of [[150, 160, 118, 92, 0.1], [770, 800, 130, 110, -0.13], [820, 190, 80, 90, 0.2]]) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = '#dcc593'; g.fillRect(0, 0, w, h);
    g.setLineDash([10, 7]); g.lineWidth = 4; g.strokeStyle = '#6d4c2c'; g.strokeRect(6, 6, w - 12, h - 12);
    g.restore();
  }
  if (old) { old.needsUpdate = true; return old; }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
