import * as THREE from 'three';
import { clamp, smoothstep } from '@dreadmates/shared';

const n = new THREE.Vector3();
/** Works out how much lantern light falls on every corner of a mesh, once. `lamplit` in water.ts shows it after dark. */
export function bakeLamps(g: THREE.BufferGeometry, lamps: { x: number; y: number; z: number; size: number }[], reach = 13): THREE.BufferGeometry {
  const p = g.getAttribute('position'), nor = g.getAttribute('normal'), out = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(nor, i);
    for (const l of lamps) {
      const dx = l.x - p.getX(i), dy = l.y - p.getY(i), dz = l.z - p.getZ(i), d = Math.hypot(dx, dy, dz);
      if (d > reach * l.size) continue;
      // The glass itself burns bright. Around it, light falls off, and wraps a little round corners.
      if (d < 0.26) { out[i] = 3.4; continue; }
      const face = clamp(((n.x * dx + n.y * dy + n.z * dz) / d) * 0.8 + 0.2, 0, 1);
      out[i] += (l.size * face * 1.9 * (1 - smoothstep(reach * 0.45, reach, d / l.size))) / (1 + (d * d) / (5 * l.size));
    }
  }
  g.setAttribute('lamp', new THREE.BufferAttribute(out, 1));
  return g;
}
