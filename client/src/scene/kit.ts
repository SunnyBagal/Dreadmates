import * as THREE from 'three';

/** One model from the Kenney Pirate Kit, flattened: corners, normals and paint, ready to be copied into a bigger mesh. */
export interface Piece { pos: Float32Array; nor: Float32Array; col: Float32Array }
export type Kit = Map<string, Piece>;

/** The models are baked into one file by `tools/kit.mjs`, with the kit's paint as a short list of colours. So there is no texture, and one draw call does for a whole island. */
export async function loadKit(): Promise<Kit> {
  const r = await fetch('/kit.bin');
  if (!r.ok) throw new Error('Could not load the island models');
  return unpack(await r.arrayBuffer());
}

function unpack(file: ArrayBuffer): Kit {
  const size = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { palette: number[]; pieces: { name: string; corners: number; index: number; span: number }[] };
  const paint = head.palette.map((c) => new THREE.Color(c)), kit: Kit = new Map();
  let at = 4 + size;
  for (const { name, corners: n, index, span } of head.pieces) {
    const p = new Int16Array(file, at, n * 3), idx = new Uint16Array(file, (at += n * 6), index), c = new Uint16Array(file, (at += index * 2), n), d = new Int8Array(file, (at += n * 2), n * 3);
    at += n * 3; at += at % 2;
    const pos = new Float32Array(index * 3), nor = new Float32Array(index * 3), col = new Float32Array(index * 3), scale = span / 32767;
    for (let i = 0; i < index; i++) {
      const v = idx[i], k = i * 3, tint = paint[c[v]], x = d[v * 3], y = d[v * 3 + 1], z = d[v * 3 + 2], l = Math.hypot(x, y, z) || 1;
      pos[k] = p[v * 3] * scale; pos[k + 1] = p[v * 3 + 1] * scale; pos[k + 2] = p[v * 3 + 2] * scale;
      nor[k] = x / l; nor[k + 1] = y / l; nor[k + 2] = z / l;
      col[k] = tint.r; col[k + 1] = tint.g; col[k + 2] = tint.b;
    }
    kit.set(name, { pos, nor, col });
  }
  return kit;
}

/** Copies pieces into one mesh. `sway` is how far each corner moves in the wind. */
export class Heap {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private sway: number[] = [];
  private n = new THREE.Matrix3();
  get empty(): boolean { return this.pos.length === 0; }
  add(k: Piece, m: THREE.Matrix4, tint: (r: number, g: number, b: number, y: number, out: number[]) => void, sway: (y: number, green: boolean) => number = () => 0): void {
    const n = this.n.getNormalMatrix(m).elements, e = m.elements, c = [0, 0, 0], { pos, nor, col } = k;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2], nx = nor[i], ny = nor[i + 1], nz = nor[i + 2], r = col[i], g = col[i + 1], b = col[i + 2];
      this.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const tx = n[0] * nx + n[3] * ny + n[6] * nz, ty = n[1] * nx + n[4] * ny + n[7] * nz, tz = n[2] * nx + n[5] * ny + n[8] * nz, l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      this.nor.push(tx / l, ty / l, tz / l);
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
