import { readFileSync } from 'node:fs';
// @ts-ignore The tools stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';

/**
 * The rigged hand as it was downloaded, turned to lie as our holds do: a right hand, fingers along +z, thumb side up +y, the back
 * of the hand toward -x, the wrist at the origin of its own bone. `assets/hands` has the file and its licence.
 */
export interface Rig { pos: Float32Array; uv: Float32Array; joints: Uint16Array; weights: Float32Array; index: Uint32Array; /** Where each joint is, and which way it lies, at rest. */ rest: THREE.Matrix4[]; names: string[]; n: number }
const TURN = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
export function readRig(path = new URL('../../assets/hands/right.glb', import.meta.url).pathname): Rig {
  const b = readFileSync(path), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), prim = j.meshes[0].primitives[0];
  const get = (i: number): number[] => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], size = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out: number[] = [];
    const [bytes, read] = ({ 5126: [4, (p: number) => bin.readFloatLE(p)], 5123: [2, (p: number) => bin.readUInt16LE(p)], 5121: [1, (p: number) => bin.readUInt8(p)], 5125: [4, (p: number) => bin.readUInt32LE(p)] } as Record<number, [number, (p: number) => number]>)[a.componentType], step = v.byteStride ?? bytes * size;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < size; c++) out.push(read(o + k * step + c * bytes));
    return out;
  };
  const raw = get(prim.attributes.POSITION), v = new THREE.Vector3(), pos = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i += 3) v.fromArray(raw, i).applyMatrix4(TURN).toArray(pos, i);
  const rest = (j.skins[0].joints as number[]).map((k) => { const o = j.nodes[k]; return new THREE.Matrix4().compose(new THREE.Vector3(...o.translation), new THREE.Quaternion(...o.rotation), new THREE.Vector3(1, 1, 1)).premultiply(TURN); });
  return { pos, uv: new Float32Array(get(prim.attributes.TEXCOORD_0)), joints: new Uint16Array(get(prim.attributes.JOINTS_0)), weights: new Float32Array(get(prim.attributes.WEIGHTS_0)), index: new Uint32Array(get(prim.indices)), rest, names: j.skins[0].joints.map((k: number) => j.nodes[k].name), n: raw.length / 3 };
}
/** Welded: corners that share a place become one. */
export function weld(r: Rig): Rig {
  const seen = new Map<string, number>(), to = new Uint32Array(r.n), keep: number[] = [];
  for (let i = 0; i < r.n; i++) { const k = [0, 1, 2].map((c) => Math.round(r.pos[i * 3 + c] * 1e6)).join(); let o = seen.get(k); if (o === undefined) { o = keep.length; seen.set(k, o); keep.push(i); } to[i] = o; }
  const pick = <T extends Float32Array | Uint16Array>(a: T, s: number): T => { const o = new (a.constructor as new (n: number) => T)(keep.length * s); keep.forEach((i, q) => { for (let c = 0; c < s; c++) o[q * s + c] = a[i * s + c]; }); return o; };
  return { ...r, n: keep.length, pos: pick(r.pos, 3), uv: pick(r.uv, 2), joints: pick(r.joints, 4), weights: pick(r.weights, 4), index: r.index.map((i) => to[i]) };
}
export function mesh(pos: Float32Array, index: Uint32Array, uv?: Float32Array): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeVertexNormals(); return g; }
