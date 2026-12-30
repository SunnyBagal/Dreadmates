// Bakes the Kenney models we use into one small file the game reads in a blink: node tools/kit.mjs
// The models lie in assets/kit. To add one, put its .glb there and run this again.
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as THREE from '../client/node_modules/three/build/three.module.js';
const from = new URL('../assets/kit/', import.meta.url), names = readdirSync(from).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
// Every model takes its colours from one little picture. A browser reads it for us.
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
const paint = await page.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { width: i.width, height: i.height, data: [...g.getImageData(0, 0, i.width, i.height).data] }; }, readFileSync(new URL('colormap.png', from)).toString('base64'));
await browser.close();

const palette = [], shades = new Map(), pieces = [], blocks = [];
const shade = (hex) => { if (!shades.has(hex)) { shades.set(hex, palette.length); palette.push(hex); } return shades.get(hex); };
for (const name of names) {
  const file = readFileSync(new URL(`${name}.glb`, from)), view = new DataView(file.buffer, file.byteOffset, file.length), size = view.getUint32(12, true), at = 20 + size + 8, j = JSON.parse(file.subarray(20, 20 + size).toString());
  const read = (id) => {
    const a = j.accessors[id], v = j.bufferViews[a.bufferView], start = at + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), wide = { 5121: 1, 5123: 2 }[a.componentType] ?? 4, n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], step = v.byteStride ?? n * wide;
    return { count: a.count, get: (i) => { const o = start + Math.floor(i / n) * step + (i % n) * wide; return a.componentType === 5126 ? view.getFloat32(o, true) : wide === 1 ? view.getUint8(o) : wide === 2 ? view.getUint16(o, true) : view.getUint32(o, true); } };
  };
  const pos = [], nor = [], col = [], index = [], known = new Map(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const walk = (id, parent) => {
    const o = j.nodes[id], m = new THREE.Matrix4();
    if (o.matrix) m.fromArray(o.matrix); else m.compose(new THREE.Vector3(...(o.translation ?? [0, 0, 0])), new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(o.scale ?? [1, 1, 1])));
    m.premultiply(parent);
    const turn = new THREE.Matrix3().getNormalMatrix(m), wrap = (t) => t - Math.floor(t);
    for (const g of o.mesh === undefined ? [] : j.meshes[o.mesh].primitives) {
      const idx = read(g.indices), P = read(g.attributes.POSITION), N = read(g.attributes.NORMAL), U = read(g.attributes.TEXCOORD_0);
      for (let k = 0; k < idx.count; k++) {
        const v = idx.get(k);
        p.set(P.get(v * 3), P.get(v * 3 + 1), P.get(v * 3 + 2)).applyMatrix4(m); q.set(N.get(v * 3), N.get(v * 3 + 1), N.get(v * 3 + 2)).applyMatrix3(turn).normalize();
        const i = (Math.min(paint.height - 1, Math.floor(wrap(U.get(v * 2 + 1)) * paint.height)) * paint.width + Math.min(paint.width - 1, Math.floor(wrap(U.get(v * 2)) * paint.width))) * 4;
        const c = shade((paint.data[i] << 16) | (paint.data[i + 1] << 8) | paint.data[i + 2]), key = [p.x, p.y, p.z, q.x, q.y, q.z].map((x) => x.toFixed(4)).join() + c;
        if (!known.has(key)) { known.set(key, col.length); pos.push(p.x, p.y, p.z); nor.push(q.x, q.y, q.z); col.push(c); }
        index.push(known.get(key));
      }
    }
    for (const k of o.children ?? []) walk(k, m);
  };
  for (const n of j.scenes[j.scene ?? 0].nodes) walk(n, new THREE.Matrix4());
  // Places fit in two bytes, to a tenth of a millimetre. Directions fit in one.
  const span = Math.max(...pos.map(Math.abs));
  pieces.push({ name, corners: col.length, index: index.length, span });
  blocks.push(Buffer.from(Int16Array.from(pos, (x) => Math.round(x / span * 32767)).buffer), Buffer.from(Uint16Array.from(index).buffer), Buffer.from(Uint16Array.from(col).buffer), Buffer.from(Int8Array.from(nor, (x) => Math.round(x * 127)).buffer));
  const odd = blocks.slice(-4).reduce((n, b) => n + b.length, 0) % 2; if (odd) blocks.push(Buffer.alloc(1));
}
let head = Buffer.from(JSON.stringify({ palette, pieces })); if (head.length % 2) head = Buffer.concat([head, Buffer.from(' ')]);
const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const out = Buffer.concat([size, head, ...blocks]);
writeFileSync(new URL('../client/public/kit.bin', import.meta.url), out);
console.log(`${names.length} models, ${palette.length} colours, ${(out.length / 1000).toFixed(0)} KB`);
