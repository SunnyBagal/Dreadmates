import * as THREE from 'three';
import { LOAD, hullHalfWidth, lerp, railTop, type ShipDef } from '@dreadmates/shared';

const WARM = 0xffb53d;

/** Warm outlines for whoever has a bucket in hand: where to fill it, then where to throw it. The buckets on the mast have none. Seen through the deck. Nothing is drawn while there is no need. */
export class BailMarks {
  readonly group = new THREE.Group();
  private hatch: THREE.Mesh; private tide: THREE.Mesh; private rails: THREE.Mesh;
  private glow = new THREE.MeshBasicMaterial({ color: WARM, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  private def: ShipDef;

  constructor(d: ShipDef) {
    this.def = d;
    const o = d.hold.open, w = 0.09, y = d.deck + 0.02, h = new Strips();
    for (const s of [1, -1]) {
      h.add([s * o.x, y, o.z0 - w], [s * (o.x + w), y, o.z0 - w], [s * (o.x + w), y, o.z1 + w], [s * o.x, y, o.z1 + w]);
      const z = s > 0 ? o.z1 : o.z0;
      h.add([-o.x, y, z], [o.x, y, z], [o.x, y, z + s * w], [-o.x, y, z + s * w]);
    }
    this.hatch = this.strip(h);
    // Afloat on the water at the foot of the stairs, at whatever height it stands.
    const t = new Strips(), z1 = o.z0 - 0.25, z0 = z1 - 1.1, wide = 0.7;
    for (const s of [1, -1]) {
      t.add([s * wide, 0, z0 - w], [s * (wide + w), 0, z0 - w], [s * (wide + w), 0, z1 + w], [s * wide, 0, z1 + w]);
      const z = s > 0 ? z1 : z0;
      t.add([-wide, 0, z], [wide, 0, z], [wide, 0, z + s * w], [-wide, 0, z + s * w]);
    }
    this.tide = this.strip(t);
    const r = new Strips(), from = d.stern + 0.6, to = d.bow - 2.2, m = 24;
    for (let i = 0; i < m; i++) {
      const a = lerp(from, to, i / m), b = lerp(from, to, (i + 1) / m);
      for (const s of [1, -1]) r.add([s * (hullHalfWidth(d, a) + 0.02), railTop(d, a) + 0.13, a], [s * (hullHalfWidth(d, b) + 0.02), railTop(d, b) + 0.13, b], [s * (hullHalfWidth(d, b) - 0.18), railTop(d, b) + 0.13, b], [s * (hullHalfWidth(d, a) - 0.18), railTop(d, a) + 0.13, a]);
    }
    this.rails = this.strip(r);
  }
  private strip(s: Strips): THREE.Mesh {
    const o = new THREE.Mesh(s.build(), this.glow);
    o.renderOrder = 9;
    this.group.add(o);
    return o;
  }

  /** Everything at once, to be made ready before play. */
  all(): void { for (const o of this.group.children) o.visible = true; }
  /** `load` is what we carry, and `aboard` whether we are on her and have our hands free. */
  update(load: number, flood: number, aboard: boolean, low: boolean, t: number): void {
    const wet = aboard && flood < 1, fill = wet && load === LOAD.BUCKET && flood > 0.02;
    this.hatch.visible = fill && !low; this.tide.visible = fill && low;
    this.rails.visible = wet && load === LOAD.BUCKET_FULL;
    this.glow.opacity = 0.8 + Math.sin(t * 4) * 0.18;
    const f = this.def.hold.floor;
    this.tide.position.y = f + 0.02 + flood * (this.def.deck - 0.16 - f);
  }
}

/** Flat four-sided pieces, collected into one shape. */
class Strips {
  private p: number[] = [];
  add(a: number[], b: number[], c: number[], d: number[]): void { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  build(): THREE.BufferGeometry { return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); }
}
