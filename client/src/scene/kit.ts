import * as THREE from 'three';

/** One model from the Kenney Pirate Kit, flattened: corners, normals and paint, ready to be copied into a bigger mesh. */
export interface Piece { pos: Float32Array; nor: Float32Array; col: Float32Array }
export type Kit = Map<string, Piece>;

const NAMES = [
  'palm-detailed-bend', 'palm-detailed-straight', 'rocks-sand-a', 'rocks-sand-b', 'rocks-sand-c', 'structure-roof', 'structure', 'structure-fence', 'tower-watch', 'boat-row-small', 'boat-row-large',
  'barrel', 'crate', 'crate-bottles', 'flag-high-pennant', 'flag-pirate-high', 'ship-wreck', 'grass-patch', 'grass-plant', 'grass', 'tool-shovel', 'hole',
];

/** The kit paints everything from one small picture. Reading it here means no texture, and one draw call for a whole island. */
export async function loadKit(): Promise<Kit> {
  const image = new Image();
  image.src = '/kit/colormap.png';
  const [files] = await Promise.all([Promise.all(NAMES.map(async (n) => {
    const r = await fetch(`/kit/${n}.glb`);
    if (!r.ok) throw new Error(`Could not load ${n}`);
    return r.arrayBuffer();
  })), image.decode()]);
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const paint = g.getImageData(0, 0, c.width, c.height);
  return new Map(NAMES.map((n, i) => [n, flatten(files[i], paint)]));
}

/** A glTF binary file is a block of JSON and a block of numbers. These models use only plain triangles, so this is all it takes. */
function flatten(file: ArrayBuffer, paint: ImageData): Piece {
  const view = new DataView(file), size = view.getUint32(12, true), at = 20 + size + 8;
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size)));
  const read = (id: number): { get: (i: number) => number; count: number } => {
    const a = j.accessors[id], v = j.bufferViews[a.bufferView], from = at + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    // Corner numbers come in one, two or four bytes, depending on how many corners the model has.
    const wide = a.componentType === 5121 ? 1 : a.componentType === 5123 ? 2 : 4, n = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as Record<string, number>)[a.type], step = v.byteStride ?? n * wide;
    return { count: a.count, get: (i) => { const o = from + Math.floor(i / n) * step + (i % n) * wide; return a.componentType === 5126 ? view.getFloat32(o, true) : wide === 1 ? view.getUint8(o) : wide === 2 ? view.getUint16(o, true) : view.getUint32(o, true); } };
  };
  const pos: number[] = [], nor: number[] = [], col: number[] = [], p = new THREE.Vector3(), tint = new THREE.Color();
  const walk = (id: number, parent: THREE.Matrix4): void => {
    const o = j.nodes[id], m = new THREE.Matrix4();
    if (o.matrix) m.fromArray(o.matrix);
    else m.compose(new THREE.Vector3(...(o.translation ?? [0, 0, 0])), new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(o.scale ?? [1, 1, 1])));
    m.premultiply(parent);
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    for (const q of o.mesh === undefined ? [] : j.meshes[o.mesh].primitives) {
      const idx = read(q.indices), P = read(q.attributes.POSITION), N = read(q.attributes.NORMAL), U = read(q.attributes.TEXCOORD_0);
      for (let k = 0; k < idx.count; k++) {
        const v = idx.get(k);
        p.set(P.get(v * 3), P.get(v * 3 + 1), P.get(v * 3 + 2)).applyMatrix4(m); pos.push(p.x, p.y, p.z);
        p.set(N.get(v * 3), N.get(v * 3 + 1), N.get(v * 3 + 2)).applyMatrix3(turn).normalize(); nor.push(p.x, p.y, p.z);
        const wrap = (t: number) => t - Math.floor(t), px = Math.min(paint.width - 1, Math.floor(wrap(U.get(v * 2)) * paint.width)), py = Math.min(paint.height - 1, Math.floor(wrap(U.get(v * 2 + 1)) * paint.height)), i = (py * paint.width + px) * 4;
        tint.setRGB(paint.data[i] / 255, paint.data[i + 1] / 255, paint.data[i + 2] / 255, THREE.SRGBColorSpace); col.push(tint.r, tint.g, tint.b);
      }
    }
    for (const k of o.children ?? []) walk(k, m);
  };
  for (const n of j.scenes[j.scene ?? 0].nodes) walk(n, new THREE.Matrix4());
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) };
}

/** Copies pieces into one mesh. `sway` is how far each corner moves in the wind. */
export class Heap {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private sway: number[] = [];
  private p = new THREE.Vector3(); private n = new THREE.Matrix3();
  get empty(): boolean { return this.pos.length === 0; }
  add(k: Piece, m: THREE.Matrix4, tint: (r: number, g: number, b: number, y: number, out: number[]) => void, sway: (y: number, green: boolean) => number = () => 0): void {
    this.n.getNormalMatrix(m);
    const c = [0, 0, 0];
    for (let i = 0; i < k.pos.length; i += 3) {
      const y = k.pos[i + 1], r = k.col[i], g = k.col[i + 1], b = k.col[i + 2];
      this.p.set(k.pos[i], y, k.pos[i + 2]).applyMatrix4(m); this.pos.push(this.p.x, this.p.y, this.p.z);
      this.p.set(k.nor[i], k.nor[i + 1], k.nor[i + 2]).applyMatrix3(this.n).normalize(); this.nor.push(this.p.x, this.p.y, this.p.z);
      tint(r, g, b, y, c); this.col.push(c[0], c[1], c[2]);
      this.sway.push(sway(y, g > r * 1.4));
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.computeBoundingSphere();
    return g;
  }
}
export const plain = (r: number, g: number, b: number, _y: number, out: number[]): void => { out[0] = r; out[1] = g; out[2] = b; };
