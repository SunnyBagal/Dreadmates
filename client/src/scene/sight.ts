import * as THREE from 'three';
import type { Vec3 } from '@dreadmates/shared';

/** Cells of the little picture everything is drawn from: ten digits and a plain patch. */
const CELL = 48, HIGH = 64, PLAIN = 10, CELLS = 11;
const QUADS = 40;
const PALE = [1, 0.95, 0.83], DARK = [0.06, 0.04, 0.03];

/**
 * The range marks a gunner sees along the path of his ball: a hair of a line, short bars, and a number at every other one.
 * Sizes are angles, so they read the same near and far. One draw call.
 */
export class SightMesh {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute; private uv: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  private n = 0;
  private right = new THREE.Vector3(); private up = new THREE.Vector3(); private eye = new THREE.Vector3();
  private at = new THREE.Vector3();
  /** One radian here is this many metres. */
  private k = 1;
  private unit = 1;

  constructor() {
    const c = document.createElement('canvas'); c.width = CELL * CELLS; c.height = HIGH;
    const x = c.getContext('2d')!, map = new THREE.CanvasTexture(c);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    // In the lettering of the rest of the display, as soon as it has come.
    const letters = (): void => {
      x.clearRect(0, 0, CELL * 10, HIGH); x.font = '700 56px "Grenze", Georgia, serif';
      for (let i = 0; i < 10; i++) {
        const s = `${i}`, at = (i + 0.5) * CELL;
        x.strokeStyle = '#160e09'; x.lineWidth = 8; x.strokeText(s, at, 34, CELL - 8);
        x.fillStyle = '#fff'; x.fillText(s, at, 34, CELL - 8);
      }
      map.needsUpdate = true;
    };
    letters(); void document.fonts.load('700 56px "Grenze"', '0123456789').then(letters, () => {});
    x.fillRect(PLAIN * CELL, 0, CELL, HIGH);
    map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    const g = new THREE.BufferGeometry(), idx: number[] = [], buf = (n: number) => new THREE.BufferAttribute(new Float32Array(QUADS * 4 * n), n).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < QUADS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    this.pos = buf(3); this.uv = buf(2); this.col = buf(4);
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); g.setAttribute('color', this.col); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  /** Begin a picture for this camera. */
  start(camera: THREE.PerspectiveCamera): void {
    this.n = 0;
    this.right.setFromMatrixColumn(camera.matrixWorld, 0); this.up.setFromMatrixColumn(camera.matrixWorld, 1);
    this.eye.copy(camera.position);
    // The same size on the screen whatever the field of view.
    this.unit = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((74 * Math.PI) / 360);
  }
  end(): void {
    this.mesh.visible = this.n > 0;
    this.mesh.geometry.setDrawRange(0, this.n * 6);
    if (this.n) for (const a of [this.pos, this.uv, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
  }
  /** Everything that follows is laid out round this point, in angles across the screen. */
  private put(p: Vec3): void { this.at.set(p.x, p.y, p.z); this.k = this.at.distanceTo(this.eye) * this.unit; }
  private corner(i: number, x: number, y: number, u: number, v: number, c: number[], a: number): void {
    const { at, right: r, up: w, k } = this;
    this.pos.setXYZ(i, at.x + (r.x * x + w.x * y) * k, at.y + (r.y * x + w.y * y) * k, at.z + (r.z * x + w.z * y) * k);
    this.uv.setXY(i, u, v); this.col.setXYZW(i, c[0], c[1], c[2], a);
  }
  /** Four corners in screen angles, from one cell. */
  private quad(p: number[], cell: number, c: number[], a: number, b = a): void {
    if (this.n >= QUADS) return;
    const i = this.n++ * 4, u0 = cell === PLAIN ? (cell + 0.4) / CELLS : cell / CELLS, u1 = cell === PLAIN ? (cell + 0.6) / CELLS : (cell + 1) / CELLS, v0 = cell === PLAIN ? 0.4 : 0, v1 = cell === PLAIN ? 0.6 : 1;
    this.corner(i, p[0], p[1], u0, v0, c, a); this.corner(i + 1, p[2], p[3], u1, v0, c, a); this.corner(i + 2, p[4], p[5], u1, v1, c, b); this.corner(i + 3, p[6], p[7], u0, v1, c, b);
  }
  private q = [0, 0, 0, 0, 0, 0, 0, 0];
  private set(...v: number[]): number[] { for (let i = 0; i < 8; i++) this.q[i] = v[i]; return this.q; }

  /** A bar across the path, long and with its number beside it, or short without if that is 0. */
  mark(p: Vec3, metres: number, a: number): void {
    this.put(p);
    const wide = metres ? 0.02 : 0.01, tall = metres ? 0.0016 : 0.0013, edge = 0.0013;
    this.quad(this.set(-wide - edge, -tall - edge, wide + edge, -tall - edge, wide + edge, tall + edge, -wide - edge, tall + edge), PLAIN, DARK, a * 0.45);
    this.quad(this.set(-wide, -tall, wide, -tall, wide, tall, -wide, tall), PLAIN, PALE, a);
    if (!metres) return;
    const h = 0.0135, w = h * (CELL / HIGH), digits = metres >= 100 ? 3 : 2;
    for (let i = digits - 1, x = wide + 0.007 + w; i >= 0; i--, x += w * 1.16) this.glyph(Math.floor(metres / 10 ** i) % 10, x, 0, w, h, PALE, a);
  }
  private glyph(cell: number, x: number, y: number, w: number, h: number, c: number[], a: number): void { this.quad(this.set(x - w, y - h, x + w, y - h, x + w, y + h, x - w, y + h), cell, c, a); }
  /** One piece of the ball's path, fading from `a` to `b`. */
  path(p: Vec3, q: Vec3, a: number, b: number): void {
    if (this.n >= QUADS) return;
    const i = this.n++ * 4, u = (PLAIN + 0.5) / CELLS, r = this.right;
    for (let e = 0; e < 4; e++) {
      const o = e < 2 ? p : q, s = e === 0 || e === 3 ? -1 : 1, w = 0.0016 * s * Math.hypot(o.x - this.eye.x, o.y - this.eye.y, o.z - this.eye.z) * this.unit;
      this.pos.setXYZ(i + e, o.x + r.x * w, o.y + r.y * w, o.z + r.z * w);
      this.uv.setXY(i + e, u, 0.5); this.col.setXYZW(i + e, PALE[0], PALE[1], PALE[2], e < 2 ? a : b);
    }
  }
}
