import * as THREE from 'three';

/** A gold coin 12 cm across, lying flat: a raised rim and a skull on both faces, the same coin as in the purse. */
export function coinGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const tri = (p: number[], q: number[], r: number[], shade = 1) => {
    a.fromArray(p); b.fromArray(q); c.fromArray(r); n.subVectors(b, a).cross(c.sub(a)).normalize();
    pos.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) { nor.push(n.x, n.y, n.z); col.push(shade, shade * shade, shade * shade); }
  };
  const SIDES = 14, at = (i: number, r: number, y: number) => { const g = (i / SIDES) * Math.PI * 2; return [Math.sin(g) * r, y, Math.cos(g) * r]; };
  // From the middle of the top face, over the rim, to the middle of the bottom one.
  const line = [[0, 0.005], [0.047, 0.005], [0.05, 0.009], [0.06, 0.008], [0.06, -0.008], [0.05, -0.009], [0.047, -0.005], [0, -0.005]];
  for (let k = 0; k < line.length - 1; k++) for (let i = 0; i < SIDES; i++) {
    const [r0, y0] = line[k], [r1, y1] = line[k + 1], p = at(i, r0, y0), q = at(i, r1, y1), r = at(i + 1, r1, y1), s = at(i + 1, r0, y0);
    // The sunk face is darker, so the rim and the skull stand out in any light.
    const shade = k === 0 || k === line.length - 2 ? 0.62 : 1;
    if (r1 > 0) tri(p, q, r, shade);
    if (r0 > 0) tri(p, r, s, shade);
  }
  // The skull, standing a little above the face, with holes for eyes.
  const skull = new THREE.Shape([[-0.016, -0.03], [0.016, -0.03], [0.018, -0.014], [0.029, -0.004], [0.031, 0.012], [0.02, 0.029], [0, 0.034], [-0.02, 0.029], [-0.031, 0.012], [-0.029, -0.004], [-0.018, -0.014]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const s of [-1, 1]) skull.holes.push(new THREE.Path([[-0.007, 0], [0, 0.008], [0.007, 0], [0, -0.007]].map(([x, y]) => new THREE.Vector2(s * 0.013 + x, 0.004 + y))));
  const flat = new THREE.ShapeGeometry(skull), p = flat.getAttribute('position'), ix = flat.getIndex()!;
  for (const up of [1, -1]) for (let i = 0; i < ix.count; i += 3) {
    const v = [0, 1, 2].map((k) => { const j = ix.getX(i + k); return [p.getX(j) * up, 0.0085 * up, -p.getY(j)]; });
    tri(v[0], v[1], v[2], 1.25);
  }
  flat.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
