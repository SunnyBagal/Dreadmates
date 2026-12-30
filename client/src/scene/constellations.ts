import * as THREE from 'three';
import { FLAG_BADGES, clamp, rng, smoothstep } from '@dreadmates/shared';
import { drawBadge } from '../badges.ts';
import { LETTERS } from './flag.ts';
import { CLOUD_GLSL, POLE, SKY_GLSL, type Env } from './env.ts';

type Star = readonly [x: number, y: number, /** How bright, 0 to 1. */ size: number];
interface Figure {
  name: string;
  /** The badge that lies behind it. The stars sit on that drawing, in its own box from -50 to 50. */
  badge: typeof FLAG_BADGES[number];
  /** Where it stands at one in the morning, in degrees: round from north toward the west, and up. */
  round: number; up: number;
  /** Half its width, in degrees. */
  half: number;
  stars: readonly Star[];
  /** Runs of stars joined up, by number. */
  lines: readonly (readonly number[])[];
}

/** The sailors' sky. The hub of the wheel is the one star that never moves: true north. */
export const FIGURES: readonly Figure[] = [
  { name: 'The Great Wheel', badge: 'Wheel', round: 0, up: POLE, half: 12,
    stars: [[0, 0, 1], [1, -28, 0.55], [20, -19, 0.35], [28, 1, 0.6], [19, 20, 0.4], [-1, 27, 0.5], [-20, 19, 0.35], [-27, -1, 0.6], [-19, -20, 0.4], [0, -47, 0.4], [34, -33, 0.3], [47, 1, 0.45], [33, 34, 0.25], [0, 47, 0.4], [-34, 33, 0.3], [-47, 0, 0.4], [-33, -34, 0.3]],
    lines: [[1, 2, 3, 4, 5, 6, 7, 8, 1], [0, 1, 9], [0, 3, 11], [0, 5, 13], [0, 7, 15], [2, 10], [4, 12], [6, 14], [8, 16]] },
  { name: 'The Old Kraken', badge: 'Kraken', round: 78, up: 40, half: 15,
    stars: [[0, -48, 0.7], [21, -14, 0.5], [13, 11, 0.4], [-13, 11, 0.35], [-21, -15, 0.55], [9, -3, 0.75], [-9, -3, 0.7], [36, 5, 0.4], [44, -13, 0.35], [29, -23, 0.55], [34, 27, 0.35], [46, 11, 0.6], [22, 41, 0.3], [43, 35, 0.5], [-35, 5, 0.35], [-44, -12, 0.6], [-30, -23, 0.3], [-33, 27, 0.5], [-46, 11, 0.3], [-10, 47, 0.45], [6, 46, 0.4], [-28, 42, 0.35]],
    lines: [[3, 4, 0, 1, 2, 3], [2, 7, 8, 9], [2, 10, 11], [2, 12, 13], [3, 14, 15, 16], [3, 17, 18], [3, 21], [3, 19], [2, 20]] },
  { name: 'The Lost Anchor', badge: 'Anchor', round: -72, up: 37, half: 14,
    stars: [[0, -46, 0.55], [0, -26, 0.7], [-23, -25, 0.5], [23, -24, 0.45], [2, 5, 0.35], [0, 47, 0.95], [-25, 35, 0.4], [25, 34, 0.5], [-38, 8, 0.65], [38, 7, 0.6]],
    lines: [[0, 1, 4, 5], [2, 1, 3], [8, 6, 5, 7, 9]] },
  { name: 'The Last Ship', badge: 'Ship', round: 178, up: 42, half: 16,
    stars: [[-45, 8, 0.6], [-32, 35, 0.45], [22, 36, 0.4], [35, 16, 0.5], [50, 1, 0.75], [-9, 14, 0.35], [18, 14, 0.3], [-9, -48, 0.95], [18, -32, 0.6], [-30, -20, 0.45], [8, -8, 0.35], [34, -5, 0.4], [-30, 7, 0.3]],
    lines: [[0, 1, 2, 3, 4], [0, 12, 5, 6, 3], [5, 7, 10, 5], [6, 8, 11, 6], [12, 9], [4, 8]] },
  { name: 'The Grinning Skull', badge: 'Skull', round: -126, up: 36, half: 13,
    stars: [[0, -47, 0.45], [30, -36, 0.55], [42, -8, 0.4], [34, 16, 0.5], [20, 27, 0.3], [15, 46, 0.5], [-15, 46, 0.4], [-20, 27, 0.35], [-35, 15, 0.45], [-42, -9, 0.6], [-30, -36, 0.4], [-20, 1, 0.95], [20, 1, 0.9]],
    lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]] },
  { name: 'The Iron Hook', badge: 'Hook', round: 128, up: 36, half: 13,
    stars: [[-25, 47, 0.45], [25, 47, 0.4], [15, 14, 0.35], [-15, 14, 0.4], [2, 1, 0.5], [22, -20, 0.6], [17, -40, 0.4], [-1, -47, 0.7], [-18, -37, 0.4], [-14, -14, 0.95]],
    lines: [[4, 3, 0, 1, 2, 4, 5, 6, 7, 8, 9]] },
  { name: 'The Pale Whale', badge: 'Whale', round: -102, up: 72, half: 13,
    stars: [[-47, 11, 0.6], [-37, -14, 0.4], [-14, -20, 0.5], [13, -11, 0.35], [31, -4, 0.45], [35, -20, 0.3], [17, -38, 0.6], [50, -41, 0.7], [42, -4, 0.4], [28, 19, 0.35], [4, 31, 0.5], [-28, 31, 0.4], [-13, 10, 0.9], [-26, -43, 0.35]],
    lines: [[0, 1, 2, 3, 4, 5, 6], [5, 7], [4, 8, 9, 10, 11, 0]] },
  { name: 'The Broken Crown', badge: 'Crown', round: 114, up: 72, half: 11,
    stars: [[-37, 21, 0.4], [-45, -25, 0.6], [-24, 0, 0.35], [-12, -13, 0.3], [-1, -3, 0.35], [18, -40, 0.95], [25, 0, 0.35], [45, -26, 0.65], [37, 21, 0.4], [38, 41, 0.45], [-38, 41, 0.5]],
    lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0], [0, 8]] },
];

const DEG = Math.PI / 180, COUNT = FIGURES.length;
/** One sheet for all the pictures and names: pictures four across in the upper two thirds, names two across below. */
const SHEET = { w: 1024, h: 768, pic: 256, name: [512, 64] } as const;
/** From the lines to a figure's own middle, everything is a quad on the inside of a ball. */
const STAR = 0, LINE = 1, PICTURE = 2, NAME = 3;

/** A direction in the night sky at one in the morning. */
export function skyward(round: number, up: number, o = new THREE.Vector3()): THREE.Vector3 {
  return o.set(Math.sin(round * DEG) * Math.cos(up * DEG), Math.sin(up * DEG), Math.cos(round * DEG) * Math.cos(up * DEG));
}

/** The constellations. All of them, with their lines, pictures and names, are one draw call, and none at all by day. */
export class Constellations {
  readonly mesh: THREE.Mesh;
  /** The one being looked at, as a place in FIGURES. -1 for none. */
  gazed = -1;
  private env: Env;
  private middles = FIGURES.map((f) => skyward(f.round, f.up));
  private shown = new Float32Array(COUNT); private gaze = new Float32Array(COUNT);
  private rest = 0;
  private u: Record<string, THREE.IUniform>;
  private look = new THREE.Vector3(); private at = new THREE.Vector3();

  constructor(env: Env) {
    this.env = env;
    this.u = { ...env.u, uSheet: { value: undefined }, uShown: { value: this.shown }, uGaze: { value: this.gaze }, uPixel: { value: 0.001 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 other, middle; attribute vec2 corner; attribute vec4 data; attribute vec2 sheet;
        uniform mat3 uTurn; uniform float uPixel, uShown[${COUNT}], uGaze[${COUNT}];
        varying vec3 vDir; varying vec2 vAt, vSheet; varying vec4 vData; varying vec3 vShow;
        void main() {
          int i = int(data.y + 0.5);
          vec3 a = uTurn * position, d = a;
          vAt = corner; vData = data; vSheet = sheet; vShow = vec3(uShown[i], uGaze[i], 1.0);
          if (data.x < 0.5) {
            // A star keeps its size on the screen, whatever the picture's sharpness.
            vec3 side = normalize(cross(a, vec3(0.0, 1.0, 0.001))), over = cross(side, a);
            d = a + (side * corner.x + over * corner.y) * uPixel * mix(6.5, 30.0, data.z * data.z);
          } else if (data.x < 1.5) {
            vec3 b = uTurn * other;
            d = mix(a, b, corner.x) + normalize(cross(a, b)) * corner.y * max(uPixel * 2.2, 0.0016);
          } else if (data.x > 2.5) {
            // Names lie level above, however the figure has turned. Below is where the game writes its prompts.
            vec3 side = normalize(cross(a, vec3(0.0, 1.0, 0.001))), over = cross(side, a);
            d = a + over * data.z + (side * corner.x * 8.0 + over * corner.y) * data.w;
          }
          vDir = d;
          gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(d * 10.0, 1.0)).xyww;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        ${CLOUD_GLSL}
        uniform sampler2D uSheet;
        varying vec3 vDir; varying vec2 vAt, vSheet; varying vec4 vData; varying vec3 vShow;
        void main() {
          vec3 d = normalize(vDir), c;
          if (vData.x < 0.5) {
            float r = length(vAt), size = vData.z, twinkle = 0.86 + 0.14 * sin(uTime * (1.1 + vData.w * 2.3) + vData.w * 50.0);
            float core = smoothstep(mix(0.42, 0.21, size), 0.0, r) * 1.5, halo = pow(max(0.0, 1.0 - r), 3.0) * mix(0.1, 0.42, size);
            // Only the brightest have rays, fine ones.
            float rays = size > 0.8 ? (exp(-abs(vAt.x) * 34.0) * pow(max(0.0, 1.0 - abs(vAt.y)), 3.0) + exp(-abs(vAt.y) * 34.0) * pow(max(0.0, 1.0 - abs(vAt.x)), 3.0)) * 0.5 : 0.0;
            vec3 tint = mix(vec3(0.72, 0.85, 1.0), vec3(1.0, 0.84, 0.64), smoothstep(0.35, 0.95, vData.w));
            c = (vec3(core) * mix(vec3(1.0), tint, 0.4) + tint * (halo + rays)) * twinkle * mix(0.62, 1.0, size) * (1.0 + 0.35 * vShow.y) * smoothstep(0.0, 0.35, vShow.x);
          } else if (vData.x < 1.5) {
            float u = vAt.x, drawn = smoothstep(u - 0.02, u + 0.05, vShow.x * 1.9 - 0.75 * vData.z - 0.1);
            // Like a scratch of chalk: uneven, and faintest halfway between its stars.
            float grain = texture2D(uNoise, vec2(u * vData.w + vData.z * 7.0, vData.z * 3.1)).b, along = 0.5 + 0.5 * abs(u * 2.0 - 1.0);
            c = vec3(0.55, 0.72, 0.95) * exp(-vAt.y * vAt.y * 5.0) * (0.35 + grain) * along * drawn * mix(0.27, 0.6, vShow.y);
          } else if (vData.x < 2.5) {
            float ink = texture2D(uSheet, vSheet).r, mist = texture2D(uNoise, vAt * 0.21 + vData.y * 0.37).g, fine = texture2D(uNoise, vAt * 1.3).b;
            c = mix(vec3(0.24, 0.42, 0.72), vec3(0.62, 0.52, 0.72), mist) * ink * (0.35 + mist) * (0.7 + 0.6 * fine) * (0.055 + 0.3 * vShow.y) * vShow.x;
          } else c = vec3(0.86, 0.88, 0.92) * texture2D(uSheet, vSheet).r * vShow.y * 0.8;
          vec2 q; float warp, n, cover, clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
          float hid = cloudiness(d, q, warp, n, cover);
          float moon = smoothstep(0.9975, 0.9991, dot(d, uSunDir)) * uLit;
          c *= clear * clear * (1.0 - hid * 0.97) * (1.0 - moon) * smoothstep(0.1, 0.36, d.y);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(this.build(), m);
    this.mesh.frustumCulled = false;
    // Straight after the sky, before the sea and everything see-through.
    this.mesh.renderOrder = 1;
    this.paint();
    document.fonts.load(LETTERS).then(() => this.paint(), () => {});
  }

  private build(): THREE.BufferGeometry {
    const pos: number[] = [], other: number[] = [], corner: number[] = [], data: number[] = [], sheet: number[] = [], index: number[] = [], r = rng(77);
    const quad = (a: THREE.Vector3[], b: THREE.Vector3, corners: readonly (readonly [number, number])[], d: readonly number[], uv?: readonly [number, number, number, number]): void => {
      const n = pos.length / 3;
      corners.forEach(([x, y], i) => {
        const p = a[i % a.length];
        pos.push(p.x, p.y, p.z); other.push(b.x, b.y, b.z); corner.push(x, y); data.push(...d);
        const s = (x + 1) / 2, t = (y + 1) / 2;
        sheet.push(...(uv ? [uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t] : [0, 0]));
      });
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, line = [[0, -1], [1, -1], [1, 1], [0, 1]] as const;
    FIGURES.forEach((f, i) => {
      const mid = this.middles[i], up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(mid, up).normalize(), over = new THREE.Vector3().crossVectors(side, mid), k = Math.tan(f.half * DEG) / 50;
      const place = (x: number, y: number) => new THREE.Vector3().copy(mid).addScaledVector(side, x * k).addScaledVector(over, -y * k).normalize();
      const px = (i % 4) * SHEET.pic, py = Math.floor(i / 4) * SHEET.pic, e = 55;
      quad([place(-e, e), place(e, e), place(e, -e), place(-e, -e)], mid, square, [PICTURE, i, 0, 0], [px / SHEET.w, 1 - (py + SHEET.pic) / SHEET.h, (px + SHEET.pic) / SHEET.w, 1 - py / SHEET.h]);
      const at = f.stars.map(([x, y]) => place(x, y));
      for (const run of f.lines) for (let s = 0; s + 1 < run.length; s++) {
        // Leave a little dark round each star, so the line never touches it.
        const a = at[run[s]], b = at[run[s + 1]], far = a.angleTo(b), gap = (n: number) => clamp((0.35 + f.stars[n][2] * 0.75) * DEG / far, 0, 0.3);
        quad([new THREE.Vector3().lerpVectors(a, b, gap(run[s])).normalize()], new THREE.Vector3().lerpVectors(b, a, gap(run[s + 1])).normalize(), line, [LINE, i, r(), far * 3]);
      }
      f.stars.forEach((s, n) => quad([at[n]], mid, square, [STAR, i, s[2], r()]));
      const nx = (i % 2) * SHEET.name[0], ny = 2 * SHEET.pic + Math.floor(i / 2) * SHEET.name[1];
      quad([mid], mid, square, [NAME, i, Math.tan(f.half * DEG) * 1.26, 0.027], [nx / SHEET.w, 1 - (ny + SHEET.name[1]) / SHEET.h, (nx + SHEET.name[0]) / SHEET.w, 1 - ny / SHEET.h]);
    });
    const g = new THREE.BufferGeometry(), set = (k: string, v: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    set('position', pos, 3); set('other', other, 3); set('corner', corner, 2); set('data', data, 4); set('sheet', sheet, 2);
    g.setIndex(index);
    return g;
  }

  private paint(): void {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = SHEET.w; c.height = SHEET.h;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    FIGURES.forEach((f, i) => {
      drawBadge(g, FLAG_BADGES.indexOf(f.badge), (i % 4 + 0.5) * SHEET.pic, (Math.floor(i / 4) + 0.5) * SHEET.pic, SHEET.pic / 1.1, '#fff');
      g.font = LETTERS.replace('64', '46'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      if ('letterSpacing' in g) g.letterSpacing = '3px';
      g.fillText(f.name, (i % 2 + 0.5) * SHEET.name[0], 2 * SHEET.pic + (Math.floor(i / 2) + 0.5) * SHEET.name[1]);
    });
    const t = new THREE.CanvasTexture(c);
    t.format = THREE.RedFormat;
    t.anisotropy = 4;
    (this.u.uSheet.value as THREE.Texture | undefined)?.dispose();
    this.u.uSheet.value = t;
  }

  /** Everything on show, so nothing is made ready in the middle of a voyage. */
  all(): void { this.mesh.visible = true; }

  update(camera: THREE.PerspectiveCamera, height: number, under: boolean, dt: number): void {
    const u = this.env.u, dark = u.uDark.value, clear = 1 - smoothstep(0.1, 0.7, u.uStorm.value);
    this.mesh.visible = dark > 0.75 && clear > 0.01 && !under;
    if (!this.mesh.visible) { this.gaze.fill(0); this.gazed = -1; return; }
    this.u.uPixel.value = 2 * Math.tan(camera.fov * DEG / 2) / height * Math.max(1, height / 1000);
    camera.getWorldDirection(this.look);
    let best = Math.cos(10.5 * DEG), seen = -1;
    for (let i = 0; i < COUNT; i++) {
      // One after another as the dark comes on.
      this.shown[i] = clamp((dark - 0.78) / 0.22 * 1.7 - i * 0.1, 0, 1);
      const m = this.at.copy(this.middles[i]).applyMatrix3(u.uTurn.value), near = m.dot(this.look);
      if (near > best && m.y > 0.2 && clear > 0.4) { best = near; seen = i; }
    }
    if (seen !== this.gazed) { this.gazed = seen; this.rest = 0; }
    this.rest += dt;
    for (let i = 0; i < COUNT; i++) { const to = i === seen && this.rest > 0.6 ? 1 : 0; this.gaze[i] += (to - this.gaze[i]) * (1 - Math.exp(-dt * (to ? 1.3 : 2))); }
  }
}
