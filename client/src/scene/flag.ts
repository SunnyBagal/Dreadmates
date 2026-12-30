import * as THREE from 'three';
import { DEFAULT_FLAG, FLAG_COLOURS, clamp, flagContrast, flagLight, lerp, readFlag, rng, type Flag } from '@dreadmates/shared';
import { badgeReady, drawBadge, fetchSkulls } from '../badges.ts';
import type { Env } from './env.ts';

const css = (c: number): string => `#${FLAG_COLOURS[c].hex.toString(16).padStart(6, '0')}`;
/** What a flag's name is painted in. */
export const LETTERS = '700 64px "Grenze Gotisch", Georgia, serif';

const TORN = Array.from({ length: 17 }, ((r) => (_, i) => (i % 5 === 2 ? 0.1 : 0.02) + r() * 0.1)(rng(31)));
/** How far the cloth reaches at a height (0 the foot, 1 the head), as a share of its length. Drawing and mesh both ask. */
export function clothEdge(cut: number, y: number): number {
  if (cut === 1) return 1 - 0.24 * (1 - Math.abs(2 * y - 1));
  if (cut === 2) return 1 - 0.3 * Math.abs(2 * y - 1);
  if (cut === 3) { const i = clamp(y, 0, 1) * (TORN.length - 1), k = Math.min(TORN.length - 2, Math.floor(i)); return 1 - lerp(TORN[k], TORN[k + 1], i - k); }
  return 1;
}

function pattern(g: CanvasRenderingContext2D, f: Flag, w: number, h: number): void {
  g.fillStyle = css(f.ground); g.fillRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = css(f.second);
  const poly = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * w, p[i + 1] * h); g.fill(); };
  const line = (width: number, ...p: number[]) => { g.lineWidth = width * h; g.beginPath(); for (let i = 0; i < p.length; i += 4) { g.moveTo(p[i] * w, p[i + 1] * h); g.lineTo(p[i + 2] * w, p[i + 3] * h); } g.stroke(); };
  switch (f.pattern) {
    case 1: g.fillRect(0, h / 2, w, h / 2); break;
    case 2: g.fillRect(w / 2, 0, w / 2, h); break;
    case 3: g.fillRect(w / 2, 0, w / 2, h / 2); g.fillRect(0, h / 2, w / 2, h / 2); break;
    case 4: line(0.36, -0.1, -0.1, 1.1, 1.1); break;
    case 5: line(0.2, -0.1, -0.1, 1.1, 1.1, 1.1, -0.1, -0.1, 1.1); break;
    case 6: line(0.24, 0, 0.5, 1, 0.5, 0.36, 0, 0.36, 1); break;
    case 7: g.fillRect(0, h * 0.3, w, h * 0.4); break;
    case 8: for (let i = 1; i < 7; i += 2) g.fillRect(0, h * i / 7, w, h / 7); break;
    case 9: g.lineWidth = h * 0.22; g.strokeRect(0, 0, w, h); break;
    case 10: poly(0, 0, 0.5, 0.5, 0, 1); break;
    case 11: for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.13, b = a + Math.PI / 12; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w); g.lineTo(w / 2 + Math.cos(b) * w, h / 2 + Math.sin(b) * w); g.fill(); } break;
    case 12: for (const [y, thick] of [[0.7, 0], [0.57, 0.035]]) {
      g.beginPath(); g.moveTo(-w * 0.1, h * 1.1);
      for (let i = 0; i <= 60; i++) { const x = i / 60, k = (x * 4 + 0.2) % 1; g.lineTo(x * w, h * (y + 0.075 * (1 - Math.sin(k * Math.PI) ** 0.7))); }
      if (thick) for (let i = 60; i >= 0; i--) { const x = i / 60, k = (x * 4 + 0.2) % 1; g.lineTo(x * w, h * (y + thick + 0.075 * (1 - Math.sin(k * Math.PI) ** 0.7))); }
      else g.lineTo(w * 1.1, h * 1.1);
      if (thick) { g.closePath(); } g.fill();
    } break;
    case 13: g.beginPath(); g.arc(w / 2, h * 0.44, h * 0.39, 0, 7); g.fill(); break;
  }
}

/** A thin line round the badge and the letters, where they would be lost on one of the two colours under them. */
function edging(f: Flag): string | undefined {
  const worst = Math.min(flagContrast(f.ink, f.ground), f.pattern ? flagContrast(f.ink, f.second) : 99);
  return worst > 2.6 ? undefined : flagContrast(f.ink, 0) > flagContrast(f.ink, 1) ? css(0) : css(1);
}

/** How much of the cloth under a badge in the middle is the second colour, for each pattern. */
const SECOND = [0, 0.5, 0.5, 0.5, 0.6, 0.5, 0.4, 0.5, 0.5, 0.1, 0.1, 0.5, 0.2, 1];
/** Is the badge lighter than what it lies on? */
function pale(f: Flag, edge: string | undefined): boolean {
  if (edge) return flagLight(f.ink) > (edge === css(1) ? flagLight(1) : flagLight(0));
  return flagLight(f.ink) > lerp(flagLight(f.ground), flagLight(f.second), f.place && f.pattern ? 0.3 : SECOND[f.pattern]);
}

/**
 * Paints one side of a flag, `w` by `h`, as someone looking at that side sees it. On the far side the mast is on the right,
 * so the pattern turns round, but badge and letters still read the right way: two cloths sewn back to back.
 */
export function paintFlag(g: CanvasRenderingContext2D, f: Flag, w: number, h: number, far = false, worn = w > 150): void {
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.save(); if (far) { g.translate(w, 0); g.scale(-1, 1); } pattern(g, f, w, h); g.restore();
  const across = (x: number) => (far ? 1 - x : x) * w, edge = edging(f), named = f.name !== '';
  const size = [0.44, 0.6, 0.8][f.size] * h * (f.place === 3 ? 0.68 : 1) * (named ? 0.9 : 1), y = f.place === 3 ? 0.1 * h + size / 2 : named ? 0.43 * h : 0.5 * h;
  const x = f.place === 1 ? 0.06 * w + size / 2 : f.place === 2 ? 0.9 * w - size / 2 - (f.cut === 1 ? 0.14 * w : 0) : f.place === 3 ? 0.06 * w + size / 2 : 0.5 * w;
  drawBadge(g, f.badge, across(x / w), y, size, css(f.ink), edge, undefined, pale(f, edge));
  if (named) {
    // The letters keep clear of whatever is cut from the loose end.
    const room = Math.min(clothEdge(f.cut, 0.05), clothEdge(f.cut, 0.2)) - 0.12;
    g.font = LETTERS; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const k = Math.min(h * 0.225 / 64, room * w / Math.max(1, g.measureText(f.name).width));
    g.save(); g.translate(across(0.07 + room / 2), h * 0.925); g.scale(k, k);
    if (edge) { g.lineWidth = 9; g.strokeStyle = edge; g.strokeText(f.name, 0, 0); }
    g.fillStyle = css(f.ink); g.fillText(f.name, 0, 0);
    g.restore();
  }
  if (worn) wear(g, w, h, far);
  g.restore();
}

/** Salt, sun and sewing: seams, a canvas edge with eyelets at the mast, stains, and paint that has taken unevenly. */
function wear(g: CanvasRenderingContext2D, w: number, h: number, far: boolean): void {
  const r = rng(far ? 12 : 9), k = h / 256;
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? `rgba(20,12,8,${r() * 0.07})` : `rgba(255,240,210,${r() * 0.07})`; g.beginPath(); g.ellipse(r() * w, r() * h, (8 + r() * 46) * k, (5 + r() * 24) * k, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 420; i++) { g.fillStyle = r() < 0.4 ? `rgba(255,238,205,${r() * 0.13})` : `rgba(15,8,5,${r() * 0.12})`; g.fillRect(r() * w, r() * h, (4 + r() * 26) * k, 1 + r() * k); }
  for (const y of [1 / 3, 2 / 3]) { g.fillStyle = 'rgba(10,6,4,.22)'; g.fillRect(0, y * h, w, 1.6 * k); g.fillStyle = 'rgba(255,240,215,.13)'; g.fillRect(0, y * h + 1.6 * k, w, 1.4 * k); }
  const band = 11 * k, x = far ? w - band : 0;
  g.fillStyle = '#c9b48c'; g.fillRect(x, 0, band, h);
  g.fillStyle = 'rgba(60,40,22,.55)'; g.fillRect(far ? x - 1.2 * k : band, 0, 1.6 * k, h);
  for (const y of [0.05, 0.35, 0.65, 0.95]) { g.fillStyle = '#4b3a26'; g.beginPath(); g.arc(x + band / 2, y * h, 2.6 * k, 0, 7); g.fill(); }
}

/** The strongest colour on a flag, for the mark on the crew's mainsail. */
export function flagTint(text: string): string {
  const f = readFlag(text) ?? readFlag(DEFAULT_FLAG)!, o = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  let best = f.ground, most = -1;
  for (const c of [f.ground, f.second, f.ink]) {
    o.setHex(FLAG_COLOURS[c].hex).getHSL(hsl);
    // It has to show on pale sailcloth.
    const score = hsl.s * (1 - Math.abs(2 * hsl.l - 1)) + (flagContrast(c, 1) > 2.2 ? 1 : 0) + (c === f.ground ? 0.15 : 0);
    if (score > most) { most = score; best = c; }
  }
  return css(best);
}

const LONG = 28, HIGH = 16, W = 384, H = 256;

/** A flag on its staff, bending in the wind. One mesh, one small picture with both sides in it. */
export class FlagCloth {
  readonly group = new THREE.Group();
  /** How far up its staff: 1 flying, 0 struck. */
  hoisted = 1;
  private u = { uBeat: { value: 0 }, uGale: { value: 0 } };
  private g = document.createElement('canvas').getContext('2d')!;
  private map: THREE.CanvasTexture;
  private shape = new THREE.PlaneGeometry(1, 1, LONG, HIGH);
  /** What it shows, as text. */
  text = '';
  private then = -1;
  private at: number; private drop: number;

  /** `foot` is where the flag's lower edge meets the staff, and `drop` how far down it comes when struck. */
  constructor(env: Env, long: number, foot: number, drop: number) {
    this.at = foot; this.drop = drop;
    const c = this.g.canvas;
    c.width = W; c.height = H * 2;
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.92, side: THREE.DoubleSide }), uSize = { value: new THREE.Vector2(long, long * H / W) };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { uSize, uDark: env.u.uDark, uSunDir: env.u.uSunDir, uSun: env.u.uSun });
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
        uniform float uBeat, uGale; uniform vec2 uSize;
        // Waves run from the staff to the loose end, growing as they go, with folds hanging from the upper corner.
        vec3 cloth(vec2 p) {
          float x = p.x, y = p.y, loose = smoothstep(0.0, 0.3, x) * (0.4 + 0.6 * x);
          float gust = 0.82 + 0.18 * sin(uBeat * 0.13);
          float a = x * 8.6 - uBeat + (y - 0.5) * 1.3, b = x * 15.0 - uBeat * 1.63 - y * 2.4;
          float side = loose * gust * (sin(a) * 0.062 + sin(b) * mix(0.017, 0.026, uGale) + sin(x * 3.6 - uBeat * 0.41) * 0.04);
          side += 0.016 * sin((x * 1.1 + (1.0 - y) * 0.8) * 13.0) * smoothstep(0.0, 0.08, x) * (1.0 - x) * (1.0 - uGale * 0.6);
          float sag = x * x * mix(0.17, 0.045, uGale) * (1.0 + 0.3 * sin(uBeat * 0.23)) + sin(a * 0.6 + 1.0) * 0.012 * x;
          float reach = x * (0.965 - 0.02 * sin(a * 2.0)) - 0.02 * (1.0 - y) * x;
          return vec3(side * uSize.x, y * uSize.y - sag * uSize.x, reach * uSize.x);
        }`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec3 c0 = cloth(position.xy);
          vec3 objectNormal = normalize(cross(cloth(position.xy + vec2(0.012, 0.0)) - c0, cloth(position.xy + vec2(0.0, 0.03)) - c0));`)
        .replace('#include <begin_vertex>', 'vec3 transformed = c0;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir, uSun; uniform float uDark;')
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 on = clamp(vMapUv, vec2(0.003, 0.006), vec2(0.997, 0.994));
          diffuseColor *= texture2D(map, gl_FrontFacing ? vec2(on.x, 0.5 + on.y * 0.5) : vec2(1.0 - on.x, on.y * 0.5));`)
        // Low sun through the cloth, and at night a little glow from the lanterns below, or a dark flag would be lost on a dark sky.
        .replace('#include <emissivemap_fragment>', /* glsl */ `
          vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          totalEmissiveRadiance += diffuseColor.rgb * uSun * max(0.0, -dot(normalize(normal), sunV)) * 0.5 + diffuseColor.rgb * vec3(0.34, 0.25, 0.17) * uDark;`);
    };
    m.customProgramCacheKey = () => 'flag';
    const mesh = new THREE.Mesh(this.shape, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = false;
    // Whoever scraps the ship lets go of her shapes. The picture goes with this one.
    this.shape.addEventListener('dispose', () => this.map.dispose());
    this.group.add(mesh);
    this.group.position.y = foot;
    this.fly(DEFAULT_FLAG);
  }

  /** Change the flag. Text that is no flag flies as the plain default. */
  fly(text: string): void {
    if (text && text === this.text) return;
    const f = readFlag(text) ?? readFlag(DEFAULT_FLAG)!;
    this.text = text;
    this.paint(f);
    // Our own lettering may still be on its way. Paint once more when it is here.
    if (f.name && !document.fonts.check(LETTERS, f.name)) document.fonts.load(LETTERS, f.name).then(() => { if (this.text === text) this.paint(f); }, () => {});
    if (!badgeReady(f.badge)) fetchSkulls().then(() => { if (this.text === text) this.paint(f); }, () => {});
    const p = this.shape.attributes.position;
    for (let j = 0, i = 0; j <= HIGH; j++) for (let k = 0; k <= LONG; k++, i++) p.setXY(i, (k / LONG) * clothEdge(f.cut, 1 - j / HIGH), 1 - j / HIGH);
    p.needsUpdate = true;
  }
  private paint(f: Flag): void {
    const g = this.g;
    paintFlag(g, f, W, H);
    g.save(); g.translate(0, H); paintFlag(g, f, W, H, true); g.restore();
    this.map.needsUpdate = true;
  }

  /** `wind` is where the wind blows, as seen from the ship. */
  update(wind: number, storm: number, t: number): void {
    // The waves keep their own time, so a rising gale quickens them and never makes them jump.
    const dt = this.then < 0 ? 0 : clamp(t - this.then, 0, 0.1);
    this.then = t;
    this.u.uBeat.value += dt * lerp(6.2, 12.5, storm);
    this.u.uGale.value = storm;
    // She yaws a little about her staff.
    this.group.rotation.y = wind + Math.sin(t * 0.9) * 0.05 + Math.sin(t * 2.3) * 0.03;
    this.group.position.y = this.at - (1 - this.hoisted) * this.drop;
    this.group.visible = this.hoisted > 0.02;
  }
}
