import * as THREE from 'three';
import { clamp, smoothstep } from '@dreadmates/shared';

/** An attribute's numbers, three to a corner, for reading straight through. */
function plainNumbers(g: THREE.BufferGeometry, name: string): ArrayLike<number> {
  const a = g.getAttribute(name);
  if (a instanceof THREE.BufferAttribute && !a.normalized && a.itemSize === 3) return a.array;
  return Float32Array.from({ length: a.count * 3 }, (_, i) => a.getComponent(Math.floor(i / 3), i % 3));
}
/** Works out how much lantern light falls on every corner of a mesh, once. `lamplit` in water.ts shows it after dark. */
export function bakeLamps(g: THREE.BufferGeometry, lamps: { x: number; y: number; z: number; size: number }[], reach = 13): THREE.BufferGeometry {
  const count = g.getAttribute('position').count, p = plainNumbers(g, 'position'), nor = plainNumbers(g, 'normal'), out = new Float32Array(count);
  // Lamp by lamp, passing over whatever is out of its reach before anything costly is worked out: that is nearly everything.
  for (const l of lamps) {
    const far = reach * l.size, far2 = far * far;
    for (let i = 0, k = 0; i < count; i++, k += 3) {
      const dx = l.x - p[k], dz = l.z - p[k + 2], dy = l.y - p[k + 1], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > far2) continue;
      // The glass itself burns bright. Around it, light falls off, and wraps a little round corners.
      const d = Math.sqrt(d2);
      if (d < 0.26) { out[i] = 3.4; continue; }
      const face = clamp(((nor[k] * dx + nor[k + 1] * dy + nor[k + 2] * dz) / d) * 0.8 + 0.2, 0, 1);
      out[i] += (l.size * face * 1.9 * (1 - smoothstep(reach * 0.45, reach, d / l.size))) / (1 + d2 / (5 * l.size));
    }
  }
  g.setAttribute('lamp', new THREE.BufferAttribute(out, 1));
  return g;
}
