import * as THREE from 'three';
import { WRECK, clamp, lerp, rng, smoothstep } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';

/**
 * A ship that broke her back on a sandbank: the after half still has her deck and a dark room under it, bare ribs show
 * where her middle was, and her bow lies further on. Built round the same timbers a swimmer bumps into, in `WRECK`.
 */
export function wreck(): THREE.BufferGeometry {
  const b = new Builder(), r = rng(640), { stern, snap, deck, hatch } = WRECK, OLD = [0x92785a, 0x7d684e, 0xa08a66, 0x757152];
  // Weed and silt lie on whatever faces up, and it is dark inside.
  b.light = (x, y, z) => {
    const inside = Math.abs(x) < 2.15 && y < deck - 0.1 && y > -0.5 && z < snap - 0.3 && z > stern + 0.1, k = inside ? lerp(0.32, 0.85, Math.max(smoothstep(-2.5, snap, z), 0.7 * smoothstep(1.7, 0.3, Math.hypot(x, z + 2.65)))) : 1;
    const g = 0.5 + 0.5 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(z * 2.9 - y * 1.9);
    return [k * (1 - g * 0.3), k * (1 + g * 0.06), k * (1 - g * 0.12)];
  };
  const old = (shade = 1): Builder => b.color(OLD[Math.floor(r() * OLD.length)], shade * (0.8 + r() * 0.4));
  /** How far out her side stands at a height: she swells below the deck. */
  const out = (y: number): number => 2.42 + 0.14 * Math.sin(clamp((y + 0.5) / 3.6, 0, 1) * Math.PI);
  for (const s of [1, -1]) {
    for (let j = 0; j < 9; j++) {
      const y = -0.5 + j * 0.42;
      for (let z = stern; z < snap - 0.2;) {
        const L = Math.min(1.5 + r() * 1.6, snap - 0.2 - z), last = z + L >= snap - 0.25, end = z + L + (last ? (r() - 0.35) * 1.3 : 0);
        // A plank has sprung here and there, but never enough to look like a way through.
        if (r() > 0.07 || j < 2) {
          const x0 = s * out(y), x1 = s * out(y + 0.42), t = s * 0.09;
          old();
          b.quad([x0, y, z + 0.015], [x0, y, end], [x1, y + 0.425, end], [x1, y + 0.425, z + 0.015], [s, 0, 0]);
          b.quad([x0 - t, y - 0.01, z], [x0 - t, y - 0.01, end], [x1 - t, y + 0.43, end], [x1 - t, y + 0.43, z], [-s, 0, 0]);
          b.quad([x1, y + 0.4, z], [x1, y + 0.4, end], [x1 - t, y + 0.4, end], [x1 - t, y + 0.4, z], [0, 1, 0]);
          b.quad([x0, y, end], [x1, y + 0.4, end], [x1 - t, y + 0.4, end], [x0 - t, y, end], [0, 0, 1]);
        }
        z += L;
      }
    }
    // Ribs inside, and a few of her rail posts.
    for (let z = stern + 0.6; z < snap; z += 1.15) { old(0.8); b.path([[s * 1.5, -0.35, z], [s * 2.18, 0.5, z], [s * 2.3, 1.6, z], [s * 2.24, deck, z]], 0.085, 5); }
    for (let z = stern + 0.4; z < snap - 1; z += 1.3) if (r() > 0.3) { old(); b.boxAt(0.13, 0.75, 0.13, s * 2.38, 3.55, z, 0, 0.02); }
    old(); b.box(0.16, 0.09, 3.1, new THREE.Matrix4().makeRotationX(0.03).setPosition(s * 2.38, 3.95, stern + 1.7));
  }
  // Floor of her hold, half under sand.
  for (let i = 0; i < 11; i++) { const x = -2.1 + i * 0.42; old(0.75); b.box(0.39, 0.07, 6.9 - r() * 1.2, new THREE.Matrix4().makeRotationZ((r() - 0.5) * 0.05).setPosition(x, 0.02 - r() * 0.05, stern + 3.5)); }
  // Deck planks, sawn off round the hatch and ragged at the break.
  for (let i = 0; i < 12; i++) {
    const w = 4.8 / 12, x = -2.4 + (i + 0.5) * w, y = (WRECK.timbers[3].y0 + WRECK.timbers[3].y1) / 2, cut = Math.abs(x) < hatch.x + 0.05, lay = (z0: number, z1: number): void => { old(1.05); b.boxAt(w - 0.03, 0.14, z1 - z0, x, y + (r() - 0.5) * 0.03, (z0 + z1) / 2, 0, 0.012); };
    if (cut) { lay(stern, hatch.z0); lay(hatch.z1, -0.7 + (r() - 0.5) * 0.9); } else { const m = lerp(stern, -0.7, 0.35 + r() * 0.3); lay(stern, m - 0.01); lay(m + 0.01, -0.7 + (r() - 0.4) * 1.1); }
  }
  for (const z of [stern + 0.5, -5.6, hatch.z0 - 0.08, hatch.z1 + 0.08]) { old(0.7); b.boxAt(4.5, 0.2, 0.18, 0, deck - 0.2, z, 0, 0.02); }
  for (const [x, z, w, l] of [[hatch.x, -2.65, 0.12, 2.1], [-hatch.x, -2.65, 0.12, 2.1], [0, hatch.z0, 2, 0.12], [0, hatch.z1, 2, 0.12]]) { old(0.9); b.boxAt(w, 0.26, l, x, deck + 0.24, z, 0, 0.02); }
  // Her stern: planked across, with three windows long since empty.
  for (let j = 0; j < 11; j++) { const y = -0.5 + j * 0.41, w = 2.55 - Math.max(0, y - 3) * 0.25; if (y > 1.1 && y < 2.1) for (const [x0, x1] of [[-w, -1.75], [-0.95, -0.4], [0.4, 0.95], [1.75, w]]) { old(); b.boxAt(x1 - x0, 0.39, 0.14, (x0 + x1) / 2, y + 0.2, stern - 0.1, 0, 0.015); } else { old(); b.boxAt(w * 2, 0.39, 0.14, 0, y + 0.2, stern - 0.1, 0, 0.015); } }
  b.color(0x8c7440, 0.8); for (const x of [-1.35, 0, 1.35]) { b.boxAt(0.05, 0.9, 0.06, x, 1.6, stern - 0.12); b.boxAt(0.8, 0.05, 0.06, x, 1.6, stern - 0.12); }
  b.box(5.2, 0.16, 0.24, new THREE.Matrix4().makeRotationZ(0.05).setPosition(0, 3.98, stern - 0.12));
  // The rudder still hangs. The mast went over the side and took its yard along.
  old(0.8); b.boxAt(0.16, 3, 0.9, 0, 0.9, stern - 0.7, 0.35, 0.03);
  old(0.9); b.bar([0.3, deck - 0.1, -1.15], [0.36, 4.1, -1.2], 0.21, 0.19, 9);
  b.bar([0.5, 4.3, -1.2], [8.6, 0.35, 1.8], 0.19, 0.12, 9); b.bar([4.9, 0.1, -2.6], [7.3, 1.3, 4.4], 0.09, 0.06, 7);
  b.color(0x6f6a4c); b.path([[0.6, 4.2, -1.2], [2.2, 3.3, -0.9], [2.6, 2.4, -2.2], [2.75, 0.5, -2.7]], 0.03, 4); b.path([[6.1, 1.4, 0.9], [5.6, 0.7, 2.2], [5.1, 0.1, 3.1]], 0.03, 4);
  // Rags of sail on the yard.
  b.color(0x8f8b70); for (let i = 0; i < 5; i++) { const t = i / 5, x = 5.1 + t * 2, y = 0.35 + t * 0.95, z = -2 + t * 5.6; b.quad([x, y, z], [x + 0.35, y + 0.15, z + 0.95], [x + 0.5 + r() * 0.3, Math.max(0.05, y - 0.8), z + 0.9], [x + 0.2 + r() * 0.3, Math.max(0.03, y - 1), z + 0.15], [1, 0.3, 0]); }
  // Bare ribs along her keel, shorter and shorter, where the sea took her middle.
  old(0.8); b.box(0.34, 0.3, 9.4, new THREE.Matrix4().makeRotationX(0.015).setPosition(0, -0.02, 4.9));
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) {
    const z = 1.3 + i * 1.25, h = (i % 2 ? 0.55 : 0.95) * (0.7 + r() * 0.6), pts: V[] = [[0, 0.05, z], [s * 1.3, 0.05, z]];
    if (r() > 0.2) pts.push([s * 2.05, 0.12 + h * 0.4, z + (r() - 0.5) * 0.2]); if (pts.length > 2) pts.push([s * 2.35, h + 0.15, z + (r() - 0.5) * 0.3]);
    old(0.85); b.path(pts, 0.095, 5);
  }
  // Her bow, heeled over: stem, a fan of planks on either side, and the stump of the bowsprit.
  const lean = new THREE.Matrix4().makeRotationZ(-0.42).setPosition(-0.35, -0.1, 9.8), v = new THREE.Vector3(), at = (x: number, y: number, z: number): V => { v.set(x, y, z).applyMatrix4(lean); return [v.x, v.y, v.z]; };
  old(0.75); b.path([at(0, -0.4, -0.7), at(0, 0.6, 0.2), at(0, 1.8, 0.6), at(0, 2.9, 0.72)], 0.17, 7);
  for (const s of [1, -1]) for (let j = 0; j < 7; j++) {
    const y = -0.1 + j * 0.42, back = -1.1 - r() * 1.1, w = 0.55 + j * 0.13, front = 0.1 + Math.min(0.6, j * 0.13);
    old(); b.quad(at(s * 0.12, y, front), at(s * 0.12, y + 0.39, front + 0.06), at(s * w * -back * 0.85, y + 0.39, back + r() * 0.5), at(s * w * -back * 0.8, y, back), [s, 0, 0.4]);
    b.quad(at(s * 0.05, y, front), at(s * 0.05, y + 0.39, front + 0.06), at(s * (w * -back * 0.85 - 0.08), y + 0.39, back + 0.02), at(s * (w * -back * 0.8 - 0.08), y, back), [-s, 0, -0.4]);
  }
  old(); b.bar(at(0, 2.6, 0.3), at(0.1, 3.5, 2.5), 0.14, 0.1, 8);
  // Her anchor, where it fell.
  b.color(0x4a4238); b.bar([2.9, 0.12, 9.6], [4.3, 0.5, 10.6], 0.07, 0.06, 7); b.path([[3.0, 0.7, 9.0], [2.75, 0.2, 9.4], [2.8, 0.05, 9.75], [3.0, 0.15, 10.3]], 0.07, 6); b.bar([4.0, 0.9, 10.7], [4.4, 0.05, 10.2], 0.06, 0.06, 6);
  // What spilled out of her.
  for (const [x, z, g] of [[1.6, -1.2, 0.4], [-1.6, -4.6, 1.2], [3.4, 1.9, 2]]) { b.color(0x7a5c3a, 0.8); const c = Math.cos(g), s = Math.sin(g); b.spin([x - c * 0.42, 0.27, z - s * 0.42], [c, 0, s], [[0, 0], [0, 0.23], [0.2, 0.3], [0.64, 0.3], [0.84, 0.23], [0.84, 0]], 11, [0.6, 1, 1.05, 1, 0.6]); b.color(0x4c4840); b.spin([x - c * 0.42, 0.27, z - s * 0.42], [c, 0, s], [[0.14, 0.297], [0.22, 0.312]], 11); b.spin([x - c * 0.42, 0.27, z - s * 0.42], [c, 0, s], [[0.62, 0.312], [0.7, 0.297]], 11); }
  return b.build();
}
