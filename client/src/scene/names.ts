import * as THREE from 'three';
import { label, stack, type Label } from './stack.ts';
import { ISLANDS, clamp, groundHeight, hullHalfWidth, solidTop, walledAt, worldToShip, type Pose, type ShipDef, type Timber, type Vec3 } from '@dreadmates/shared';

/** One line of the sheet for each name, in its own pixels. */
const WIDE = 512, TALL = 72, FONT = '800 44px "Alegreya SC", Georgia, serif';
/** How tall a line is on screen, in page pixels: far off, close by, and what it would measure in the world in between. */
const SMALL = 21, LARGE = 40, METRES = 0.44;
/** A name lifted more lines than this over those nearer says nothing of whose it is any more, so it fades. */
const ADRIFT = 1.6;
/** How plainly a name shows through a wall. */
const BEHIND = 0.34;
/** The clear edge under the letters, as a share of a line. The line is set this much lower, so the letters themselves sit just over the hat. Lines may overlap by as much at top and bottom. */
const EDGE = 0.17;
/** The letters of our own, of whoever has the say among them, and of those who sail against us. */
const INK = { ours: '#fff3dc', captain: '#ffd98a', foe: '#ffd0c0' } as const;
/** From how many metres off a raider's name begins to fade, and where it is gone. */
const FAR = { from: 45, gone: 70 } as const;

/** Names over heads. All of them share one picture and one draw call, and always lie over everything else. */
export class Names {
  readonly mesh: THREE.Mesh;
  private sheet: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private at: THREE.InstancedBufferAttribute; private show: THREE.InstancedBufferAttribute; private life: THREE.InstancedBufferAttribute;
  private written: string[];
  private plain: Float32Array;
  /** Whose name is a raider's. No wood lets it through, and it is not read from afar. */
  private foe: Uint8Array; private hid: Uint8Array; private cut: Uint8Array; private lost: Float32Array; private used: Uint8Array;
  private n: number;
  private turn = 0;
  /** Where each lies on the page, and how wide what is written in it is, as a share of its height. */
  private lines: Label[]; private wide: Float32Array; private seen = new THREE.Vector4(); private view = new THREE.Matrix4();
  private u = { uSheet: { value: null as THREE.Texture | null }, uPage: { value: new THREE.Vector2(1, 1) } };
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private b: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(n: number) {
    this.n = n;
    this.written = Array(n).fill('');
    this.plain = new Float32Array(n).fill(1);
    this.foe = new Uint8Array(n); this.hid = new Uint8Array(n); this.cut = new Uint8Array(n); this.lost = new Float32Array(n); this.used = new Uint8Array(n);
    const c = document.createElement('canvas');
    c.width = WIDE; c.height = TALL * n;
    this.sheet = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.anisotropy = 2;
    this.u.uSheet.value = this.tex;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.show = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.life = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(-1), 1);
    this.lines = Array.from({ length: n }, label); this.wide = new Float32Array(n);
    for (const a of [this.at, this.show, this.life]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('head', this.at); g.setAttribute('show', this.show); g.setAttribute('life', this.life);
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 head; attribute vec3 show; attribute float life; uniform vec2 uPage; varying vec2 vAt; varying vec2 vBar; varying float vShow; varying float vLife;
        void main() {
          vec4 p = projectionMatrix * viewMatrix * vec4(head, 1.0);
          // As tall as it would be in the world, but never too small to read nor big enough to be in the way.
          float tall = clamp(${METRES.toFixed(2)} * projectionMatrix[1][1] / max(p.w, 0.01) * uPage.y * 0.5, ${SMALL.toFixed(1)}, ${LARGE.toFixed(1)});
          p.xy += (position.xy - vec2(0.0, ${EDGE.toFixed(2)})) * vec2(${(WIDE / TALL).toFixed(4)}, 1.0) * tall * 2.0 / uPage * p.w;
          p.y += show.z * 2.0 / uPage.y * p.w;
          vAt = vec2(position.x + 0.5, (show.x + 1.0 - position.y) / ${n.toFixed(1)});
          vShow = show.y; vLife = life;
          // Under the letters: across it from -1 to 1, and up it from 0 to 1.
          vBar = vec2(position.x * ${(WIDE / TALL / 1.1).toFixed(3)}, position.y / 0.16);
          gl_Position = show.y > 0.01 && p.w > 0.1 ? p : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSheet; varying vec2 vAt; varying vec2 vBar; varying float vShow; varying float vLife;
        void main() { vec4 c = texture2D(uSheet, vec2(vAt.x, 1.0 - vAt.y));
          if (vLife >= 0.0 && abs(vBar.x) < 1.0 && vBar.y < 1.0) {
            bool rim = abs(vBar.x) > 0.95 || vBar.y < 0.22 || vBar.y > 0.8;
            c = rim ? vec4(0.006, 0.003, 0.002, 0.88) : vBar.x < vLife * 1.9 - 0.95 ? vec4(0.86, 0.09, 0.05, 1.0) : vec4(0.03, 0.012, 0.01, 0.8);
          }
          if (c.a < 0.01) discard; gl_FragColor = vec4(c.rgb, c.a * vShow);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
    // Letters drawn before their font arrives are drawn again.
    document.fonts?.load(FONT).then(() => { this.written.fill(''); }, () => {});
  }
  page(w: number, h: number): void { this.u.uPage.value.set(w, h); }

  /** Name `i` hangs `y` metres up at x, z. Empty text hides it. `parted`: the surface of the sea lies between them and us, and no name shows through that. `life`: for a raider, how much of him is left. `lost`: how much of the name smoke or fog takes away. */
  put(i: number, text: string, captain: boolean, x: number, y: number, z: number, parted = false, life = -1, lost = 0): void {
    this.lost[i] = lost;
    this.used[i] = text ? 1 : 0; this.foe[i] = life < 0 ? 0 : 1; this.life.setX(i, life < 0 || life >= 1 ? -1 : life);
    this.cut[i] = parted ? 1 : 0;
    this.at.setXYZ(i, x, y, z);
    this.show.setXY(i, i, text ? this.plain[i] : 0); this.lines[i].on = !!text && !((parted || this.foe[i]) && this.plain[i] < 0.03);
    const id = text && `${captain ? '*' : ''}${this.foe[i] ? '!' : ''}${text}`;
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
    this.wide[i] = (w + hat + 10) / TALL;
    c.strokeStyle = '#120a06e0'; c.lineWidth = 9; c.shadowColor = '#000b'; c.shadowBlur = 5;
    c.strokeText(text, x + hat, mid, w);
    // Hers are read against red sails and a pale sky: a broad dark edge with no light through it.
    if (this.foe[i]) { c.strokeStyle = '#250306'; c.lineWidth = 12; c.strokeText(text, x + hat, mid, w); }
    c.shadowBlur = 0; c.fillStyle = this.foe[i] ? INK.foe : captain ? INK.captain : INK.ours;
    c.fillText(text, x + hat, mid, w);
    if (captain) tricorne(c, x + 24, mid + 2);
    c.restore();
    this.tex.needsUpdate = true;
  }

  /** Once a frame, when every name is in its place. One of them is looked at each time, to see whether something stands in the way: an island, or one of the ships in `wood`. */
  update(camera: THREE.PerspectiveCamera, wood: readonly Timber[], dt: number): void {
    const eye = camera.position;
    this.spread(camera, dt);
    // The next that has anything written over it: those who are not about cost nobody a turn.
    for (let n = 0; n < this.n; n++) if (this.used[this.turn = (this.turn + 1) % this.n]) break;
    const i = this.turn, o = this.at.array, k = i * 3;
    if (this.used[i]) this.hid[i] = this.blocked(eye, o[k], o[k + 1] - 0.3, o[k + 2], wood, this.foe[i] === 1) ? 1 : 0;
    for (let j = 0; j < this.n; j++) this.plain[j] += ((this.cut[j] || this.lines[j].to > this.lines[j].tall * ADRIFT ? 0 : this.foe[j] ? (this.hid[j] ? 0 : near(eye, o, j * 3) * (1 - this.lost[j])) : this.hid[j] ? BEHIND : 1) - this.plain[j]) * (1 - Math.exp(-dt * (this.cut[j] ? 16 : 8)));
    this.at.needsUpdate = this.show.needsUpdate = this.life.needsUpdate = true;
  }
  /** Lay them out on the page as the shader will, and lift those that would lie over one nearer. */
  private spread(camera: THREE.PerspectiveCamera, dt: number): void {
    camera.updateMatrixWorld();
    const page = this.u.uPage.value, o = this.at.array, p = this.seen, m = this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (let i = 0; i < this.n; i++) {
      const l = this.lines[i];
      if (!l.on) continue;
      p.set(o[i * 3], o[i * 3 + 1], o[i * 3 + 2], 1).applyMatrix4(m);
      l.on = p.w > 0.1; l.far = p.w;
      l.x = p.x / p.w * page.x / 2; l.y = p.y / p.w * page.y / 2;
      l.tall = Math.min(LARGE, Math.max(SMALL, METRES * camera.projectionMatrix.elements[5] / Math.max(p.w, 0.01) * page.y * 0.5));
      l.wide = this.wide[i] * l.tall; l.tall *= 1 - 2 * EDGE;
    }
    stack(this.lines, dt);
    for (let i = 0; i < this.n; i++) this.show.setZ(i, this.lines[i].lift);
  }
  /** `tight`: her side hides him too, and not only what stands on her deck. */
  private blocked(eye: Vec3, x: number, y: number, z: number, wood: readonly Timber[], tight: boolean): boolean {
    for (const w of wood) if (this.within(eye, x, y, z, w.def, w.pose, tight)) return true;
    const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z), n = Math.min(tight ? 60 : 24, Math.ceil(far / 0.5));
    const isle = far > 2 && ISLANDS.some((q) => Math.min(Math.hypot(q.x - x, q.z - z), Math.hypot(q.x - eye.x, q.z - eye.z)) < q.r + 60);
    if (isle) for (let s = 1; s < n; s++) {
      const u = s / n, wx = eye.x + (x - eye.x) * u, wy = eye.y + (y - eye.y) * u, wz = eye.z + (z - eye.z) * u;
      if (wy < groundHeight(wx, wz) || walledAt(wx, wy, wz, 0)) return true;
    }
    return false;
  }
  private within(eye: Vec3, x: number, y: number, z: number, d: ShipDef, pose: Pose, tight: boolean): boolean {
    const a = worldToShip(pose, eye.x, eye.y, eye.z, this.a), b = worldToShip(pose, x, y, z, this.b), far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.min(tight ? 160 : 24, Math.ceil(far / 0.5));
    // Was the last step of the way inside her?
    let was = true;
    for (let s = 1; s < n; s++) {
      const u = s / n, lx = a.x + (b.x - a.x) * u, ly = a.y + (b.y - a.y) * u, lz = a.z + (b.z - a.z) * u;
      if (lz > d.stern && lz < d.bow && Math.abs(lx) < hullHalfWidth(d, lz)) {
        if (tight && !was && ly < d.deck) return true;
        was = true;
        // Through the planks of the deck, other than by the hatch.
        const v = (s - 1) / n, ay = a.y + (b.y - a.y) * v, o = d.hold.open;
        if ((ay - d.deck) * (ly - d.deck) < 0 && !(Math.abs(lx) < o.x + 0.2 && lz > o.z0 - 0.2 && lz < o.z1 + 0.2)) return true;
        for (const q of d.solids) if (lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1 && ly > q.bot && ly < solidTop(q, lz)) return true;
      } else was = false;
    }
    return false;
  }
}
/** How plainly a raider's name is read from here. */
const near = (eye: Vec3, o: ArrayLike<number>, k: number): number => clamp((FAR.gone - Math.hypot(o[k] - eye.x, o[k + 1] - eye.y, o[k + 2] - eye.z)) / (FAR.gone - FAR.from), 0, 1);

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
