import * as THREE from 'three';
import type { Vec3 } from '@dreadmates/shared';

/** Cells of the little picture everything is drawn from: ten digits, "m", a plain patch, a soft dot. */
const CELL = 48, HIGH = 64, PLAIN = 11, SOFT = 12, CELLS = 13;
const QUADS = 190, RING = 36;
const COOL = [1, 0.95, 0.83], WARM = [1, 0.5, 0.13], RED = [1, 0.62, 0.52], DARK = [0.06, 0.04, 0.03];

/**
 * What a gunner sees drawn on the world: a faint start of the ball's path, a ring on the water where it lands with the distance beside it,
 * and a small diamond to put the ring on for a moving ship. Sizes are angles, so it reads the same near and far. One draw call.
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
      x.clearRect(0, 0, CELL * 11, HIGH); x.font = '700 56px "Grenze", Georgia, serif';
      for (let i = 0; i < 11; i++) {
        const s = i < 10 ? `${i}` : 'm', at = (i + 0.5) * CELL;
        x.strokeStyle = '#160e09'; x.lineWidth = 8; x.strokeText(s, at, 34, CELL - 8);
        x.fillStyle = '#fff'; x.fillText(s, at, 34, CELL - 8);
      }
      map.needsUpdate = true;
    };
    letters(); void document.fonts.load('700 56px "Grenze"', '0123456789m').then(letters, () => {});
    x.fillRect(PLAIN * CELL, 0, CELL, HIGH);
    const soft = x.createRadialGradient((SOFT + 0.5) * CELL, 32, 0, (SOFT + 0.5) * CELL, 32, 23);
    soft.addColorStop(0, '#fff'); soft.addColorStop(0.35, '#fffb'); soft.addColorStop(1, '#fff0');
    x.fillStyle = soft; x.fillRect(SOFT * CELL, 0, CELL, HIGH);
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

  /** Where the shot lands. `warm` runs from 0 to 1 when it will strike, `ready` from 0 to 1 as the gun loads, `hit` from 1 to 0 after one has struck home. */
  ring(p: Vec3, range: number, warm: number, ready: number, hit: number, a: number): void {
    this.put(p);
    const c = mix(COOL, WARM, warm), wide = 0.045 * (1 + 0.12 * warm + 0.5 * hit), tall = wide * (0.36 + 0.3 * warm), thick = 0.0028 + 0.0014 * warm;
    for (const [grow, color, part] of [[0.0017, DARK, 0.5], [0, c, 1]] as const) for (let i = 0; i < RING; i++) {
      // From the top, round both ways, so a loading gun closes the ring at the bottom.
      const u0 = (i / RING) * Math.PI * 2, u1 = ((i + 1) / RING) * Math.PI * 2, s0 = Math.sin(u0), c0 = Math.cos(u0), s1 = Math.sin(u1), c1 = Math.cos(u1), t = thick + grow;
      const on = Math.min(i + 1, RING - i) / (RING / 2) <= ready + 1e-6 ? 1 : 0.22;
      this.quad(this.set(s0 * (wide - t), c0 * (tall - t), s1 * (wide - t), c1 * (tall - t), s1 * (wide + t), c1 * (tall + t), s0 * (wide + t), c0 * (tall + t)), PLAIN, color, a * part * on);
    }
    // The point itself.
    this.quad(this.set(-0.0072, -0.0072, 0.0072, -0.0072, 0.0072, 0.0072, -0.0072, 0.0072), SOFT, DARK, a * 0.8);
    this.quad(this.set(-0.0052, -0.0052, 0.0052, -0.0052, 0.0052, 0.0052, -0.0052, 0.0052), SOFT, c, a);
    this.number(range, -tall - 0.03, 0.0235 + 0.003 * warm, c, a);
    // Struck home: four short strokes.
    if (hit > 0.01) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = 0.012, o = 0.012 + 0.022 * hit, w = 0.0022;
      this.quad(this.set(sx * i - w, sy * i + w * sx * sy, sx * i + w, sy * i - w * sx * sy, sx * o + w, sy * o - w * sx * sy, sx * o - w, sy * o + w * sx * sy), PLAIN, COOL, a * Math.min(1, hit * 2));
    }
  }
  /** Where to put the ring to hit a ship under way, with her distance over it. */
  lead(p: Vec3, range: number, warm: number, a: number): void {
    this.put(p);
    const c = mix(RED, WARM, warm);
    for (const [r, color, part] of [[0.0125, DARK, 0.7], [0.0092, c, 1]] as const) this.quad(this.set(0, -r, r, 0, 0, r, -r, 0), PLAIN, color, a * part);
    // Clear of the ring's own number, which hangs below it. Once the ring is on her the two say the same, and one is enough.
    if (warm < 0.98) this.number(range, 0.054, 0.0185, c, a * (1 - warm));
  }
  /** A number of metres, centred, its middle `y` above the point. */
  private number(n: number, y: number, h: number, c: number[], a: number): void {
    const s = Math.max(0, Math.round(n)), digits = s >= 100 ? 3 : s >= 10 ? 2 : 1, w = h * (CELL / HIGH), step = w * 1.16, long = step * digits + w * 1.5;
    let x = -long / 2 + step / 2;
    for (let i = digits - 1; i >= 0; i--, x += step) this.glyph(Math.floor(s / 10 ** i) % 10, x, y, w, h, c, a);
    this.glyph(10, x + w * 0.2, y - h * 0.09, w * 0.76, h * 0.76, c, a);
  }
  private glyph(cell: number, x: number, y: number, w: number, h: number, c: number[], a: number): void { this.quad(this.set(x - w, y - h, x + w, y - h, x + w, y + h, x - w, y + h), cell, c, a); }
  /** One piece of the ball's path, fading from `a` to `b`. */
  path(p: Vec3, q: Vec3, a: number, b: number): void {
    if (this.n >= QUADS) return;
    const i = this.n++ * 4, u = (PLAIN + 0.5) / CELLS, r = this.right;
    for (let e = 0; e < 4; e++) {
      const o = e < 2 ? p : q, s = e === 0 || e === 3 ? -1 : 1, w = 0.0016 * s * Math.hypot(o.x - this.eye.x, o.y - this.eye.y, o.z - this.eye.z) * this.unit;
      this.pos.setXYZ(i + e, o.x + r.x * w, o.y + r.y * w, o.z + r.z * w);
      this.uv.setXY(i + e, u, 0.5); this.col.setXYZW(i + e, COOL[0], COOL[1], COOL[2], e < 2 ? a : b);
    }
  }
}
const blend = [0, 0, 0];
const mix = (a: number[], b: number[], k: number): number[] => { for (let i = 0; i < 3; i++) blend[i] = a[i] + (b[i] - a[i]) * k; return blend; };
