import * as THREE from 'three';
import { ISLANDS, groundHeight, hullHalfWidth, solidTop, walledAt, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';

/** One line of the sheet for each name, in its own pixels. */
const WIDE = 512, TALL = 72, FONT = '700 46px "Grenze", Georgia, serif';
/** How tall a line is on screen, in page pixels: far off, close by, and what it would measure in the world in between. */
const SMALL = 25, LARGE = 40, METRES = 0.44;
/** How plainly a name shows through a wall. */
const BEHIND = 0.34;

/** Names over heads. All of them share one picture and one draw call, and always lie over everything else. */
export class Names {
  readonly mesh: THREE.Mesh;
  private sheet: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private at: THREE.InstancedBufferAttribute; private show: THREE.InstancedBufferAttribute;
  private written: string[];
  private plain: Float32Array;
  private n: number;
  /** How wide each is against its height, how far it is lifted clear of the others in heights, and where it lies on the page, nearest first. */
  private wide: Float32Array; private lift: Float32Array; private px: Float32Array; private order: number[];
  private p = new THREE.Vector4();
  private turn = 0;
  private u = { uSheet: { value: null as THREE.Texture | null }, uPage: { value: new THREE.Vector2(1, 1) } };
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private b: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(n: number) {
    this.n = n;
    this.written = Array(n).fill('');
    this.plain = new Float32Array(n).fill(1);
    this.wide = new Float32Array(n); this.lift = new Float32Array(n); this.px = new Float32Array(n * 4); this.order = Array.from({ length: n }, (_, i) => i);
    const c = document.createElement('canvas');
    c.width = WIDE; c.height = TALL * n;
    this.sheet = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.anisotropy = 2;
    this.u.uSheet.value = this.tex;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.show = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (const a of [this.at, this.show]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('head', this.at); g.setAttribute('show', this.show);
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 head; attribute vec3 show; uniform vec2 uPage; varying vec2 vAt; varying float vShow;
        void main() {
          vec4 p = projectionMatrix * viewMatrix * vec4(head, 1.0);
          // As tall as it would be in the world, but never too small to read nor big enough to be in the way.
          float tall = clamp(${METRES.toFixed(2)} * projectionMatrix[1][1] / max(p.w, 0.01) * uPage.y * 0.5, ${SMALL.toFixed(1)}, ${LARGE.toFixed(1)});
          p.xy += (position.xy + vec2(0.0, show.z)) * vec2(${(WIDE / TALL).toFixed(4)}, 1.0) * tall * 2.0 / uPage * p.w;
          vAt = vec2(position.x + 0.5, (show.x + 1.0 - position.y) / ${n.toFixed(1)});
          vShow = show.y;
          gl_Position = show.y > 0.01 && p.w > 0.1 ? p : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSheet; varying vec2 vAt; varying float vShow;
        void main() { vec4 c = texture2D(uSheet, vec2(vAt.x, 1.0 - vAt.y)); if (c.a < 0.01) discard; gl_FragColor = vec4(c.rgb, c.a * vShow);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
    // Letters drawn before their font arrives are drawn again.
    document.fonts?.load(FONT).then(() => { this.written.fill(''); }, () => {});
  }
  page(w: number, h: number): void { this.u.uPage.value.set(w, h); }

  /** Name `i` hangs `y` metres up at x, z. Empty text hides it. */
  put(i: number, text: string, captain: boolean, x: number, y: number, z: number): void {
    this.at.setXYZ(i, x, y, z);
    this.show.setXYZ(i, i, text ? this.plain[i] : 0, this.lift[i]);
    const id = text && `${captain ? '*' : ''}${text}`;
    if (!id || id === this.written[i]) return;
    this.written[i] = id;
    this.write(i, text, captain);
  }
  private write(i: number, text: string, captain: boolean): void {
    const c = this.sheet, y = i * TALL;
    c.clearRect(0, y, WIDE, TALL);
    c.save(); c.beginPath(); c.rect(0, y, WIDE, TALL); c.clip();
    c.font = FONT; c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round';
    const hat = captain ? 62 : 0, w = Math.min(WIDE - 24 - hat, c.measureText(text).width), x = (WIDE - w - hat) / 2, mid = y + TALL / 2;
    this.wide[i] = (w + hat) / TALL + 0.3;
    c.strokeStyle = '#120a06e0'; c.lineWidth = 9; c.shadowColor = '#000b'; c.shadowBlur = 5;
    c.strokeText(text, x + hat, mid, w);
    c.shadowBlur = 0; c.fillStyle = captain ? '#ffd98a' : '#fff3dc';
    c.fillText(text, x + hat, mid, w);
    if (captain) tricorne(c, x + 24, mid + 2);
    c.restore();
    this.tex.needsUpdate = true;
  }

  /** Once a frame, when every name is in its place. One of them is looked at each time, to see whether something stands in the way. */
  update(camera: THREE.PerspectiveCamera, d: ShipDef, pose: Pose, dt: number): void {
    this.part(camera, dt);
    const eye = camera.position, i = (this.turn = (this.turn + 1) % this.n), o = this.at.array, k = i * 3;
    if (this.show.array[i * 3 + 1] > 0) this.hid[i] = this.blocked(eye, o[k], o[k + 1] - 0.35, o[k + 2], d, pose) ? 1 : 0;
    for (let j = 0; j < this.n; j++) this.plain[j] += ((this.hid[j] ? BEHIND : 1) - this.plain[j]) * (1 - Math.exp(-dt * 8));
    this.at.needsUpdate = this.show.needsUpdate = true;
  }
  /** Names that would lie over one another are stacked, the nearest at the bottom. */
  private part(camera: THREE.PerspectiveCamera, dt: number): void {
    const { px, order, p } = this, page = this.u.uPage.value, o = this.at.array;
    for (let i = 0; i < this.n; i++) {
      p.set(o[i * 3], o[i * 3 + 1], o[i * 3 + 2], 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      const on = this.show.array[i * 3 + 1] > 0.01 && p.w > 0.1, k = i * 4;
      px[k] = (p.x / p.w) * page.x / 2; px[k + 1] = (p.y / p.w) * page.y / 2; px[k + 2] = on ? p.w : Infinity;
      px[k + 3] = Math.min(LARGE, Math.max(SMALL, (METRES * camera.projectionMatrix.elements[5] / Math.max(p.w, 0.01)) * page.y * 0.5));
    }
    // Hardly ever out of order from one frame to the next.
    for (let a = 1; a < this.n; a++) for (let b = a; b > 0 && px[order[b] * 4 + 2] < px[order[b - 1] * 4 + 2]; b--) { const t = order[b]; order[b] = order[b - 1]; order[b - 1] = t; }
    for (let a = 0; a < this.n; a++) {
      const i = order[a], k = i * 4;
      if (px[k + 2] === Infinity) { this.lift[i] = 0; continue; }
      let y = px[k + 1];
      for (let again = 0; again < a; again++) for (let b = 0; b < a; b++) {
        const j = order[b], m = j * 4;
        if (Math.abs(px[k] - px[m]) < (this.wide[i] * px[k + 3] + this.wide[j] * px[m + 3]) / 2 && y < this.top[j] && y + px[k + 3] * 0.8 > this.top[j] - px[m + 3] * 0.8) y = this.top[j];
      }
      this.top[i] = y + px[k + 3] * 0.8;
      this.lift[i] += ((y - px[k + 1]) / px[k + 3] - this.lift[i]) * (1 - Math.exp(-dt * 10));
    }
  }
  private top = new Float32Array(8);
  private hid = new Uint8Array(8);
  private blocked(eye: Vec3, x: number, y: number, z: number, d: ShipDef, pose: Pose): boolean {
    const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z), n = Math.min(24, Math.ceil(far / 0.5)), a = worldToShip(pose, eye.x, eye.y, eye.z, this.a), b = worldToShip(pose, x, y, z, this.b);
    const isle = far > 2 && ISLANDS.some((q) => Math.min(Math.hypot(q.x - x, q.z - z), Math.hypot(q.x - eye.x, q.z - eye.z)) < q.r + 60);
    for (let s = 1; s < n; s++) {
      const u = s / n, lx = a.x + (b.x - a.x) * u, ly = a.y + (b.y - a.y) * u, lz = a.z + (b.z - a.z) * u;
      if (lz > d.stern && lz < d.bow && Math.abs(lx) < hullHalfWidth(d, lz)) {
        // Through the planks of the deck, other than by the hatch.
        const v = (s - 1) / n, ay = a.y + (b.y - a.y) * v, o = d.hold.open;
        if ((ay - d.deck) * (ly - d.deck) < 0 && !(Math.abs(lx) < o.x + 0.2 && lz > o.z0 - 0.2 && lz < o.z1 + 0.2)) return true;
        for (const q of d.solids) if (lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1 && ly > q.bot && ly < solidTop(q, lz)) return true;
      }
      if (!isle) continue;
      const wx = eye.x + (x - eye.x) * u, wy = eye.y + (y - eye.y) * u, wz = eye.z + (z - eye.z) * u;
      if (wy < groundHeight(wx, wz) || walledAt(wx, wy, wz, 0)) return true;
    }
    return false;
  }
}

const BRIM = 'M-25 9C-22-3-17-6-13-7C-10-19 10-19 13-7C17-6 22-3 25 9C14 4-14 4-25 9Z';
/** The same hat as a picture for the page. */
export const HAT = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-27 -18 54 30"><path d="${BRIM}" fill="#f0b93a" stroke="#7a4a12" stroke-width="2"/></svg>`)}")`;
/** A captain's hat, for whoever has the say. */
function tricorne(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.save(); c.translate(x, y);
  const hat = new Path2D(BRIM);
  c.strokeStyle = '#120a06e0'; c.lineWidth = 8; c.lineJoin = 'round'; c.stroke(hat);
  c.fillStyle = '#f0b93a'; c.fill(hat);
  c.strokeStyle = '#7a4a12'; c.lineWidth = 3; c.stroke(new Path2D('M-18 3C-8-3 8-3 18 3'));
  c.restore();
}
