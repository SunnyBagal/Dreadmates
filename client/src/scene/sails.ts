import * as THREE from 'three';
import { TRIM_MAX, clamp, lerp } from '@dreadmates/shared';
import type { V } from './build.ts';
import type { Env } from './env.ts';
import type { Cut, Rig } from './rigs.ts';

/** Shot holes and rips in a sail, more and wider as `uTorn` rises to 1, and a foot worn to rags where `uRag` says so. Below zero the cloth is gone. */
const RENT = /* glsl */ `
varying vec4 vCloth; varying vec2 vSail; uniform float uTorn, uRag; uniform sampler2D uNoise;
float rent() {
  vec2 q = vCloth.xy;
  float far = 1.0, seed = vSail.x;
  if (uTorn > 0.0) for (int i = 0; i < 7; i++) {
    float n = float(i), big = smoothstep(n / 7.0, n / 7.0 + 0.3, uTorn);
    vec2 c = vec2(0.1 + 0.8 * fract(n * 0.618 + seed), 0.16 + 0.7 * fract(n * 0.755 + seed * 1.7)), d = (q - c) * vec2(1.0, 0.8);
    float a = atan(d.y, d.x), r = (0.028 + 0.03 * fract(n * 0.37 + seed)) * (1.0 + 0.24 * sin(a * 5.0 + n) + 0.16 * sin(a * 11.0 + n * 2.0));
    if (big > 0.0) far = min(far, length(d) - r * big);
    // Every third one has run down to the foot of the sail.
    if (i % 3 == 1 && big > 0.4 && q.y < c.y) far = min(far, abs(q.x - c.x - sin(q.y * 31.0 + n) * 0.006) - (0.004 + 0.034 * (c.y - q.y)) * big);
  }
  float rag = max(uRag, uTorn * 0.8);
  if (rag > 0.0) {
    // Strips of uneven length. The clews themselves hold, or she would carry no sail at all.
    float hang = textureLod(uNoise, vec2(vCloth.z * 0.21 + seed, seed), 0.0).b * 0.7 + textureLod(uNoise, vec2(vCloth.z * 0.045 + seed, 0.3), 0.0).g * 0.8;
    far = min(far, q.y - rag * 0.3 * smoothstep(0.42, 1.0, hang) * smoothstep(0.0, 0.1, q.x) * smoothstep(1.0, 0.9, q.x));
  }
  return far;
}`;

/** What the wind does to the cloth, and how it comes in. Every sail of a ship is one mesh, bent here from what each corner was given when it was cut. */
const BEND = /* glsl */ `
attribute vec3 stow, belly, bend; attribute vec4 cloth; attribute vec4 set;
varying vec4 vCloth; varying vec2 vSail;
uniform float uSet, uFill, uFlap, uTrim, uLee, uTime;
// set: where along her the yard turns, how far it does, whether the wind takes this sail sideways, and a number of its own.
vec3 swung(vec3 p) { float a = uTrim * set.y, c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
float gust() { return mix(uFill, uFill * uLee, set.z) * uSet; }
vec3 bent() {
  vec3 p = mix(stow, position, uSet) + belly * gust();
  float loose = (1.0 - cloth.y) * uFlap * uSet;
  float beat = sin(cloth.z * 2.1 + uTime * 5.5 + (1.0 - cloth.y) * 4.0 + set.w * 40.0);
  p += normalize(normal) * beat * 0.09 * loose;
  p.z -= set.x; p = swung(p); p.z += set.x;
  return p;
}`;

/** The cloth itself: narrow panels sewn side by side, bands of it doubled where she is reefed, creases drawn from the corners, and what years of salt and tar have left. */
const LOOK = /* glsl */ `
uniform vec3 uTint, uWorn, uGlow2;
float thick = 0.0, crease = 0.0;
vec3 canvas() {
  vec2 q = vCloth.xy, m = vCloth.zw; float seed = vSail.x, tall = vSail.y;
  float x = m.x / 0.6 + seed * 7.0, wx = fwidth(x), wy = fwidth(m.y);
  // Seams, thinning away before they could shimmer.
  float across = abs(fract(x) - 0.5) * 2.0, line = smoothstep(0.945 - wx * 2.0, 0.975, across) * clamp(0.13 / wx, 0.0, 1.0);
  float panel = fract(sin(floor(x + 0.5) * 12.9898 + seed * 78.2) * 43758.5453);
  // Doubled cloth at the edges and along the reefs.
  float hem = 1.0 - smoothstep(0.05, 0.05 + wy, min(q.y * tall, (1.0 - q.y) * tall));
  float reef = 0.0, points = 0.0;
  if (set3(seed) > 0.5) for (int i = 0; i < 2; i++) {
    float h = (1.0 - q.y) * tall - tall * (0.17 + 0.16 * float(i));
    reef = max(reef, 1.0 - smoothstep(0.07, 0.07 + wy, abs(h)));
    points = max(points, step(0.0, h) * (1.0 - smoothstep(0.34, 0.42, h)) * smoothstep(0.88, 0.96, abs(fract(x * 1.0 + 0.5) - 0.5) * 2.0) * clamp(0.1 / wx, 0.0, 1.0));
  }
  thick = max(max(line * 0.75, hem), reef * 0.8);
  // Long streaks down the cloth, blotches over it, and the weave close to.
  float blot = texture2D(uNoise, m * 0.031 + seed).a, stain = texture2D(uNoise, m * vec2(0.11, 0.043) + seed * 3.0).g, run = texture2D(uNoise, vec2(m.x * 0.33, m.y * 0.021) + seed).b;
  float weave = texture2D(uNoise, m * 1.7).b;
  // Creases run up from the foot's two corners and hang from the yard between its ties.
  float fold = texture2D(uNoise, vec2(atan(m.y + 0.4, q.x * tall + 0.3) * 0.55, seed)).g * smoothstep(0.75, 0.0, length(q * vec2(1.0, 0.8)))
    + texture2D(uNoise, vec2(atan(m.y + 0.4, (1.0 - q.x) * tall + 0.3) * 0.55, seed + 0.37)).g * smoothstep(0.75, 0.0, length((q - vec2(1.0, 0.0)) * vec2(1.0, 0.8)));
  crease = fold * 0.16 + stain * 0.05 + run * 0.02 * smoothstep(0.4, 1.0, q.y) - thick * 0.006;
  float worn = clamp((blot - 0.42) * 1.5 + (stain - 0.5) * 1.1 + (run - 0.5) * 0.55 + (panel - 0.5) * 0.3, -0.5, 0.75);
  // Salt dries pale along the foot, in tide lines.
  float wet = q.y * tall + (stain - 0.5) * 2.2, salt = smoothstep(1.5, 0.0, wet) * (0.55 + 0.45 * smoothstep(0.1, 0.0, abs(fract(wet * 1.3) - 0.5))) * step(0.5, set3(seed));
  vec3 c = mix(uTint, uWorn, clamp(0.3 + worn * 0.75 + salt * 0.42, 0.0, 1.0));
  c *= (0.92 + 0.16 * weave) * (1.0 - 0.42 * line) * (1.0 - 0.3 * hem) * (1.0 - 0.2 * reef) * (1.0 - 0.6 * points);
  return c;
}`;

/** Colours of a set of sails: the cloth, what it wears to, and what comes through it with the sun behind. */
export interface Cloth { tint: number; worn: number; through: number; /** How ragged its foot is, 0 to 1. */ rag: number }
/** Ours: canvas gone the colour of cold ash and gunpowder. */
export const OUR_CLOTH: Cloth = { tint: 0x3a3b3d, worn: 0x8b8a87, through: 0x918a80, rag: 0 };
/** Theirs: the red of old blood, and in rags. */
export const RAIDER_CLOTH: Cloth = { tint: 0x5d1512, worn: 0xa8442f, through: 0xd0472a, rag: 1 };

const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mixV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Where a point of a sail is with all of it set and no wind, `u` across and `v` up. */
export function flat(c: Cut, u: number, v: number): V {
  const side = Math.sin(Math.PI * v) * c.hollow, p = mixV(mixV(c.foot[0], c.foot[1], u), mixV(c.head[0], c.head[1], u), v), across = mixV(c.foot[1], c.foot[0], 0.5), w = 2 * u - 1;
  // The foot is cut to an arch, and the two upright edges a little hollow.
  return [p[0] + (across[0] - p[0]) * side * Math.abs(w), p[1] + (1 - w * w) * c.arch * (1 - v) ** 1.6, p[2] + (across[2] - p[2]) * side * Math.abs(w) * c.lee];
}
/** How far the wind fills it there, out from flat. */
export function filled(c: Cut, u: number, v: number): V {
  const w = 2 * u - 1, d = 1 - v, k = c.lee ? Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.02) ** 0.8) * Math.sin(Math.PI * (0.06 + 0.86 * d)) * (c.head[0] === c.head[1] ? Math.min(1, d * 2.2) : 1)
    : Math.sin(Math.PI * 0.86 * d ** 0.85) * (1 - w * w * lerp(0.7, 1, d * d));
  return c.lee ? [k * c.deep, 0, 0] : [0, k * c.deep * 0.08, k * c.deep];
}
/** Where that point is with the sail taken in: rolled on its yard, or gathered along its stay or its mast. */
function furled(c: Cut, u: number, v: number): V {
  const turn = v * Math.PI * 2 * 1.02, r = c.roll * (1 + 0.24 * Math.abs(Math.sin(u * Math.PI * 7)) + 0.1 * Math.sin(u * 31)) * (c.lee ? 0.55 + 0.45 * Math.sin(Math.PI * u) : 1);
  const p = mixV(c.stow[0], c.stow[1], u);
  return c.lee ? [p[0] + Math.sin(turn) * r, p[1] + Math.cos(turn) * r, p[2] + Math.cos(turn) * r * 0.5] : [p[0], p[1] - r * 0.5 + Math.cos(turn) * r, p[2] + Math.sin(turn) * r];
}

/** All of a ship's sails in one piece. `fine` is how closely the largest is divided. */
export function sailGeometry(cuts: Cut[], fine = 1): THREE.BufferGeometry {
  const at: number[] = [], nor: number[] = [], stow: number[] = [], belly: number[] = [], bend: number[] = [], cloth: number[] = [], set: number[] = [], sail: number[] = [], index: number[] = [];
  for (const c of cuts) {
    const wide = Math.hypot(c.foot[1][0] - c.foot[0][0], c.foot[1][1] - c.foot[0][1], c.foot[1][2] - c.foot[0][2]), tall = Math.max(c.head[0][1], c.head[1][1]) - Math.min(c.foot[0][1], c.foot[1][1]);
    const cols = Math.max(2, Math.round(clamp(wide * 1.3, 6, 12) * fine)), rows = Math.max(2, Math.round(clamp(tall * 1.4, 6, 10) * fine)), base = at.length / 3, e = 0.01;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows, p = flat(c, u, v), b = filled(c, u, v);
      // Slopes, kept off the very edge, where a pointed head has none across.
      const su = clamp(u, e, 1 - e), sv = clamp(v, e, 0.97), way = (f: typeof flat, du: number, dv: number): V => { const a = f(c, su + du, sv + dv), z = f(c, su - du, sv - dv); return [(a[0] - z[0]) / (2 * e), (a[1] - z[1]) / (2 * e), (a[2] - z[2]) / (2 * e)]; };
      const pu = way(flat, e, 0), pv = way(flat, 0, e), bu = way(filled, e, 0), bv = way(filled, 0, e), n = cross(pu, pv), l = Math.hypot(...n) || 1, x = cross(pu, bv), y = cross(bu, pv);
      at.push(...p); nor.push(n[0] / l, n[1] / l, n[2] / l); stow.push(...furled(c, u, v)); belly.push(...b);
      bend.push((x[0] + y[0]) / l, (x[1] + y[1]) / l, (x[2] + y[2]) / l);
      // Its own place on the cloth in metres, so that every sail is sewn from panels of one width.
      cloth.push(u, v, c.lee ? p[2] - c.foot[0][2] : p[0], p[1] - Math.min(c.foot[0][1], c.foot[1][1]));
      set.push(c.turn, c.swing, c.lee, c.seed); sail.push(c.seed, c.reefs ? tall : -tall);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = base + j * (cols + 1) + i, b = a + cols + 1; index.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [['position', at, 3], ['normal', nor, 3], ['stow', stow, 3], ['belly', belly, 3], ['bend', bend, 3], ['cloth', cloth, 4], ['set', set, 4], ['sail', sail, 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n));
  g.setIndex(index);
  // Room for every way they can swing and fill.
  g.computeBoundingSphere(); g.boundingSphere!.radius += 3.5;
  return g;
}

/** A ship's sails. They fill, swing, come in and tear together, and cost one drawing. */
export class Sails {
  readonly mesh: THREE.Mesh;
  private u = { uSet: { value: 0 }, uFill: { value: 0.5 }, uFlap: { value: 0 }, uTorn: { value: 0 }, uTrim: { value: 0 }, uLee: { value: 0.3 }, uRag: { value: 0 } };
  constructor(env: Env, rig: Rig, cloth: Cloth) {
    const colour = (hex: number) => ({ value: new THREE.Color(hex) });
    this.u.uRag.value = cloth.rag;
    const u = { ...this.u, uTint: colour(cloth.tint), uWorn: colour(cloth.worn), uGlow2: colour(cloth.through), uTime: env.u.uTime, uSunDir: env.u.uSunDir, uSun: env.u.uSun, uNoise: env.u.uNoise, uDark: env.u.uDark };
    const patch = (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, u);
      const seen = s.fragmentShader.includes('#include <emissivemap_fragment>');
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 sail;\n${BEND}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = swung(normalize(normal + bend * gust()));')
        .replace('#include <begin_vertex>', 'vec3 transformed = bent(); vCloth = cloth; vSail = sail;');
      if (!seen) { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${RENT}`).replace('#include <map_fragment>', '#include <map_fragment>\nif (uTorn + uRag > 0.0 && rent() < 0.0) discard;'); return; }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${RENT}\nuniform vec3 uSunDir, uSun; uniform float uDark;\nfloat set3(float seed) { return vSail.y > 0.0 ? 1.0 : 0.0; }\n${LOOK.replace('tall = vSail.y', 'tall = abs(vSail.y)')}`)
        .replace('#include <map_fragment>', /* glsl */ `
          // Cloth you stand right beside is left out, as ropes are, or a rolled sail would fill the view.
          if (dot(vViewPosition, vViewPosition) < 3.2) discard;
          float gap = uTorn + uRag > 0.0 ? rent() : 1.0; if (gap < 0.0) discard;
          diffuseColor.rgb = canvas() * mix(0.5, 1.0, smoothstep(0.0, 0.014, gap));`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          // The creases catch the light: the cloth is tilted by how fast they rise across the picture.
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(crease) * r1 + dFdy(crease) * r2));`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `
          vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          // Sun on the far side comes through, but not where the cloth is double.
          float back = max(0.0, -dot(normal, sunV));
          totalEmissiveRadiance += uGlow2 * (0.35 + diffuseColor.rgb * 1.6) * uSun * back * (1.0 - 0.72 * thick) * 0.42;
          // What sky and sea throw on the side away from the sun, so that no sail is ever a flat black shape.
          totalEmissiveRadiance += diffuseColor.rgb * uSun * (0.32 - 0.12 * thick) * smoothstep(0.2, 0.0, dot(normal, sunV));
          // By night a little lantern light climbs up from the deck, or black sails would be a hole in the sky.
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.33, 0.2) * uDark * (1.1 - 0.7 * vCloth.y);`);
    };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = depth.onBeforeCompile = patch;
    m.customProgramCacheKey = () => 'sail'; depth.customProgramCacheKey = () => 'sail-depth';
    this.mesh = new THREE.Mesh(sailGeometry(rig.sails), m);
    this.mesh.name = 'sails'; this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  /** How torn, 0 to 1. */
  set torn(v: number) { this.u.uTorn.value = v; }
  /** `set` is how much sail is out, `fill` the wind in it, `trim` how the yards are swung, from -1 to 1. */
  update(set: number, fill: number, trim: number, storm: number): void {
    const u = this.u;
    u.uSet.value = set; u.uFill.value = fill; u.uTrim.value = trim * TRIM_MAX; u.uFlap.value = 0.25 + (1 - fill) * 1.4 + storm * 0.6;
    // Fore-and-aft sails fall to whichever side the wind has swung the yards.
    u.uLee.value = clamp(trim * 4 + 0.35, -1, 1);
  }
}
