import * as THREE from 'three';
import { BAIL, BUCKETS, LOAD, holdHalfWidth, hullHalfWidth, lerp, railTop, type ShipDef } from '@dreadmates/shared';
import { PAIL, bucket } from './models/index.ts';

const WARM = 0xffb53d;
/** Draws a thing over the whole world but still in the right order within itself: all of it is squeezed into the nearest sliver of depth. */
const FRONT = '#include <project_vertex>\ngl_Position.z = gl_Position.z * 0.01 - gl_Position.w * 0.985;';

/** Warm outlines for whoever has water to get rid of: the buckets, then where to fill one, then where to throw it. Seen through the deck. Nothing is drawn while there is no need. */
export class BailMarks {
  readonly group = new THREE.Group();
  private pails: THREE.InstancedMesh; private edge: THREE.InstancedMesh;
  private hatch: THREE.Mesh; private tide: THREE.Mesh; private rails: THREE.Mesh;
  private glow = new THREE.MeshBasicMaterial({ color: WARM, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  private def: ShipDef;

  /** `hung` is where each bucket hangs, in the ship. */
  constructor(d: ShipDef, hung: readonly THREE.Matrix4[]) {
    this.def = d;
    const wood = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffd9a0, fog: false });
    wood.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', FRONT); };
    wood.customProgramCacheKey = () => 'front';
    // The same shape blown up a little and seen from inside, so only its edge shows round the bucket. It is thicker far off, to look the same on screen.
    const line = new THREE.MeshBasicMaterial({ color: WARM, side: THREE.BackSide, fog: false, toneMapped: false });
    line.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 away;')
        .replace('#include <begin_vertex>', 'float eyes = length((modelViewMatrix * instanceMatrix * vec4(position, 1.0)).xyz);\nvec3 transformed = position + away * (0.008 + eyes * 0.0045);')
        .replace('#include <project_vertex>', FRONT);
    };
    line.customProgramCacheKey = () => 'outline';
    const many = (g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.InstancedMesh => {
      const o = new THREE.InstancedMesh(g, m, BUCKETS);
      hung.forEach((h, i) => o.setMatrixAt(i, h));
      o.frustumCulled = false; o.renderOrder = order;
      this.group.add(o);
      return o;
    };
    this.edge = many(shell(), line, 9); this.pails = many(bucket(), wood, 9);

    const o = d.hold.open, w = 0.09, y = d.deck + 0.02, h = new Strips();
    for (const s of [1, -1]) {
      h.add([s * o.x, y, o.z0 - w], [s * (o.x + w), y, o.z0 - w], [s * (o.x + w), y, o.z1 + w], [s * o.x, y, o.z1 + w]);
      const z = s > 0 ? o.z1 : o.z0;
      h.add([-o.x, y, z], [o.x, y, z], [o.x, y, z + s * w], [-o.x, y, z + s * w]);
    }
    this.hatch = this.strip(h);
    // Round the edge of the water, at whatever height it stands. The sides are nearly upright where it matters, so one shape does.
    const t = new Strips(), n = 14, mid = lerp(d.hold.floor, d.deck, 0.45);
    for (let i = 0; i < n; i++) {
      const a = lerp(d.hold.z0, d.hold.z1, i / n), b = lerp(d.hold.z0, d.hold.z1, (i + 1) / n), wa = holdHalfWidth(d, a, mid) - 0.02, wb = holdHalfWidth(d, b, mid) - 0.02;
      for (const s of [1, -1]) t.add([s * wa, 0, a], [s * wb, 0, b], [s * (wb - 0.07), 0, b], [s * (wa - 0.07), 0, a]);
    }
    this.tide = this.strip(t);
    const r = new Strips(), from = d.stern + 0.6, to = d.bow - 2.2, m = 24;
    for (let i = 0; i < m; i++) {
      const a = lerp(from, to, i / m), b = lerp(from, to, (i + 1) / m);
      for (const s of [1, -1]) r.add([s * (hullHalfWidth(d, a) + 0.02), railTop(d, a) + 0.13, a], [s * (hullHalfWidth(d, b) + 0.02), railTop(d, b) + 0.13, b], [s * (hullHalfWidth(d, b) - 0.09), railTop(d, b) + 0.13, b], [s * (hullHalfWidth(d, a) - 0.09), railTop(d, a) + 0.13, a]);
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
  /** `load` is what we carry, `hung` how many buckets are on the hook, and `aboard` whether we are on her and have our hands free. */
  update(load: number, hung: number, flood: number, aboard: boolean, low: boolean, t: number): void {
    const wet = aboard && flood < 1, call = wet && flood >= BAIL.tide && hung === BUCKETS && !load, fill = wet && load === LOAD.BUCKET && flood > 0.02;
    this.pails.visible = this.edge.visible = call;
    this.hatch.visible = fill && !low; this.tide.visible = fill && low;
    this.rails.visible = wet && load === LOAD.BUCKET_FULL;
    this.glow.opacity = 0.72 + Math.sin(t * 4) * 0.2;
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

/** The outside of a bucket and its handle, plain and closed. `away` is the way each corner moves to make it bigger. */
function shell(): THREE.BufferGeometry {
  const n = 16, p: number[] = [], out: number[] = [], idx: number[] = [], { base, lip, low, high } = PAIL;
  const put = (x: number, y: number, z: number, ax: number, ay: number, az: number): number => { p.push(x, y, z); out.push(ax, ay, az); return p.length / 3 - 1; };
  const foot = put(0, base, 0, 0, -1, 0), top = put(0, lip, 0, 0, 1, 0), from = p.length / 3;
  for (let i = 0; i < n; i++) { const g = (i / n) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g); put(c * low, base, s * low, c, -0.8, s); put(c * high, lip, s * high, c, 0.8, s); }
  for (let i = 0; i < n; i++) { const a = from + i * 2, b = from + ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1, foot, a, b, top, b + 1, a + 1); }
  // The handle: a bent bar with four sides.
  const bend = 10, at = p.length / 3;
  for (let i = 0; i <= bend; i++) {
    const t = (i / bend) * 2 - 1, x = t * high, y = -0.012 + (lip + 0.012) * Math.abs(t) ** 2.4;
    for (const [u, v] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) put(x, y + u * 0.008, v * 0.008, 0, u, v);
  }
  for (let i = 0; i < bend; i++) for (let k = 0; k < 4; k++) { const a = at + i * 4 + k, b = at + i * 4 + ((k + 1) % 4); idx.push(a, b, a + 4, b, b + 4, a + 4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('away', new THREE.Float32BufferAttribute(out, 3)); g.setIndex(idx);
  return g;
}
