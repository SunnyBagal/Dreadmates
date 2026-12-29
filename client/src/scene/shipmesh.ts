import * as THREE from 'three';
import { CANNONS, CLUTTER, LADDERS, SHIP, clamp, hullHalfWidth, hullProfile, keelLine, lerp, railTop, rng, smoothstep, TRIM_MAX } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import type { Env } from './env.ts';
import { sailTexture, woodTextures } from './textures.ts';

const OAK = 0xa9693a, OAK_DARK = 0x6b3d22, DECK = 0xc79a62, TAR = 0x2f211c, RED = 0x9c2f26, TEAL = 0x1f6f73, GOLD = 0xe0a43a, ROPE = 0xc9a86a, PINE = 0xd9b27a;

/** Top of the hull side as drawn: the collision rail, with its steps eased into curves. */
const sheer = (z: number): number => {
  const fore = lerp(SHIP.deck, SHIP.forecastle, smoothstep(6.2, 7.4, z)) + SHIP.rail + Math.pow(clamp((z - 7) / 5.5, 0, 1), 2) * 0.55;
  return z < SHIP.stairs.z1 ? railTop(z) + Math.pow(clamp((-9 - z) / 3, 0, 1), 2) * 0.2 : fore;
};
const hullPoint = (z: number, v: number, side: number, out = 0): V => {
  const y = lerp(keelLine(z), sheer(z), v);
  return [side * (hullHalfWidth(z) * hullProfile(v) + out), y, z];
};

export interface ShipPose { wheel: number; sail: number; trim: number; anchor: number; fill: number }

/** The ship you sail. Everything is placed from the shared definition, so what you see is what you bump into. */
export class ShipMesh {
  readonly group = new THREE.Group();
  private wheel: THREE.Mesh;
  private capstan: THREE.Mesh;
  private rig = new THREE.Group();
  private anchor: THREE.Mesh;
  private cable: THREE.Mesh;
  private sailU = { uSet: { value: 0 }, uFill: { value: 0.5 }, uFlap: { value: 0 } };
  private lamp: THREE.MeshStandardMaterial;

  private env: Env;

  constructor(env: Env) {
    this.env = env;
    const tex = woodTextures();
    const wood = new THREE.MeshStandardMaterial({ ...tex, vertexColors: true, roughness: 0.78, normalScale: new THREE.Vector2(0.7, 0.7) });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) });
    this.lamp = new THREE.MeshStandardMaterial({ color: 0xffb14a, emissive: 0xff9a34, emissiveIntensity: 1.6, roughness: 0.3 });

    const w = new Builder(), m = new Builder(), glow = new Builder();
    hull(w); transom(w, m, glow); decks(w); rails(w); wheelStand(w); cabin(w, m, glow); stairs(w); mast(w, m); rigging(w); ladders(w); clutter(w, m);
    for (const c of CANNONS) cannon(w, m, c.x, c.z, c.side);
    lantern(m, glow, -1.7, SHIP.quarterdeck + SHIP.rail + 0.1, SHIP.stern + 0.35);
    lantern(m, glow, 1.7, SHIP.quarterdeck + SHIP.rail + 0.1, SHIP.stern + 0.35);
    lantern(m, glow, 0, SHIP.deck + 2.35, SHIP.mast.z - 0.62);
    this.add(w, wood); this.add(m, metal); this.add(glow, this.lamp, false);

    const wh = new Builder(); wheelParts(wh);
    this.wheel = this.add(wh, wood);
    this.wheel.position.set(0, SHIP.quarterdeck + 0.93, -7.86);
    this.wheel.scale.setScalar(0.72);
    const cap = new Builder(); capstanParts(cap);
    this.capstan = this.add(cap, wood);
    this.capstan.position.set(0, SHIP.forecastle, 8.7);

    const an = new Builder(); anchorParts(an);
    this.anchor = this.add(an, metal);

    const cable = new Builder(); cable.color(0x8b7448).bar([0, 0, 0], [0, 1, 0], 0.045, 0.045, 6, false);
    this.cable = this.add(cable, wood);

    const yard = new Builder(); yardParts(yard);
    const ym = new THREE.Mesh(yard.build(), wood);
    ym.castShadow = true;
    this.rig.add(ym);
    this.rig.position.set(0, 0, SHIP.mast.z);
    this.group.add(this.rig);
    this.sails();
  }

  private add(b: Builder, mat: THREE.Material, cast = true): THREE.Mesh {
    const mesh = new THREE.Mesh(b.build(), mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** Mainsail and jib. The cloth is bent in the vertex shader: `uSet` lowers it, `uFill` is the wind in it. */
  private sails(): void {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
    const u = { ...this.sailU, uTime: this.env.u.uTime, uSunDir: this.env.u.uSunDir, uSun: this.env.u.uSun };
    const shape = (kind: string) => /* glsl */ `
      uniform float uSet, uFill, uFlap, uTime;
      vec3 cloth(vec2 q) {
        float u = q.x * 2.0 - 1.0, d = 1.0 - q.y;
        ${kind === 'main' ? /* glsl */ `
        float drop = mix(0.9, 8.6, uSet);
        float wide = mix(4.5, 5.3, d * uSet);
        float belly = sin(min(1.0, d * 0.92 + 0.06) * 3.1416) * (1.0 - u * u * 0.75);
        float z = belly * uFill * 2.3 * uSet + 0.42;
        z += sin(u * 7.0 + uTime * 5.5 + d * 4.0) * 0.10 * uFlap * d * uSet;
        z += (1.0 - uSet) * sin(q.y * 18.8) * 0.2 * (0.8 + 0.2 * sin(u * 25.0));
        float foot = (1.0 - u * u) * 0.7 * d * uSet;
        return vec3(u * wide, 16.3 - d * drop + foot, z);` : /* glsl */ `
        vec3 a = vec3(0.0, 4.0, 15.6), b = vec3(0.0, 14.6, 2.0), c = vec3(0.0, 4.5, 3.3);
        float open = mix(0.12, 1.0, uSet);
        c = mix(mix(a, b, 0.35), c, open);
        vec3 p = mix(mix(a, c, q.x), b, q.y);
        p.x += sin(q.x * 3.1416) * (1.0 - q.y) * (1.3 * uFill + sin(uTime * 4.7 + q.y * 7.0) * 0.12 * uFlap) * uSet;
        return p;`}
      }`;
    const patch = (kind: string) => (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${shape(kind)}`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec3 c0 = cloth(position.xy);
          vec3 objectNormal = normalize(cross(cloth(position.xy + vec2(0.01, 0.0)) - c0, cloth(position.xy + vec2(0.0, 0.01)) - c0) + 1e-6);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = cloth(position.xy);');
      if (s.fragmentShader.includes('#include <emissivemap_fragment>')) {
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir, uSun;')
          // Low sun glowing through the cloth from behind.
          .replace('#include <emissivemap_fragment>', /* glsl */ `
            vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
            totalEmissiveRadiance += diffuseColor.rgb * uSun * max(0.0, -dot(normalize(normal), sunV)) * 0.62;`);
      }
    };
    for (const kind of ['main', 'jib']) {
      const g = new THREE.PlaneGeometry(1, 1, 22, 16);
      g.translate(0.5, 0.5, 0);
      const mm = mat.clone();
      mm.map = sailTexture(kind === 'main');
      mm.onBeforeCompile = patch(kind);
      mm.customProgramCacheKey = () => `sail-${kind}`;
      const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
      depth.onBeforeCompile = patch(kind);
      depth.customProgramCacheKey = () => `sail-depth-${kind}`;
      const mesh = new THREE.Mesh(g, mm);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      (kind === 'main' ? this.rig : this.group).add(mesh);
    }
  }

  update(p: ShipPose, storm: number): void {
    this.wheel.rotation.z = p.wheel * Math.PI * 1.5;
    this.capstan.rotation.y = p.anchor * Math.PI * 4;
    this.rig.rotation.y = p.trim * TRIM_MAX;
    this.anchor.position.set(-hullHalfWidth(9.2) - 0.22, lerp(1.35, -7, p.anchor), 9.2);
    this.cable.position.copy(this.anchor.position).setY(this.anchor.position.y + 1.7);
    this.cable.scale.y = SHIP.forecastle + SHIP.rail + 0.1 - this.cable.position.y;
    this.sailU.uSet.value = p.sail;
    this.sailU.uFill.value = p.fill;
    this.sailU.uFlap.value = 0.25 + (1 - p.fill) * 1.4 + storm * 0.6;
    this.lamp.emissiveIntensity = 1.4 + storm * 2.4;
  }
}

const zRange = (n: number): number[] => {
  const o: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Closer together at the bow, where the curve is tight.
    o.push(lerp(SHIP.stern, SHIP.bow - 0.02, 1 - Math.pow(1 - t, 1.35)));
  }
  return o;
};

function hull(b: Builder): void {
  const zs = zRange(44), rows = 13, r = rng(7);
  for (const side of [1, -1]) {
    for (let k = 0; k < rows; k++) {
      const v0 = Math.pow(k / rows, 1.25), v1 = Math.pow((k + 1) / rows, 1.25);
      const wale = k === 7 || k === 10, lap = wale ? 0.09 : 0.045;
      let tone = 1, until = 0;
      for (let i = 0; i + 1 < zs.length; i++) {
        if (i >= until) { tone = 0.86 + r() * 0.28; until = i + 5 + Math.floor(r() * 8); }
        b.color(k < 5 ? TAR : wale ? OAK_DARK : k === 11 ? TEAL : k === 12 ? OAK_DARK : OAK, tone);
        const z0 = zs[i], z1 = zs[i + 1];
        const a = hullPoint(z0, v0, side, lap), c = hullPoint(z1, v1, side, wale ? lap : 0), d = hullPoint(z0, v1, side, wale ? lap : 0), e = hullPoint(z1, v0, side, lap);
        const n = (z: number, v: number): V => {
          const p = hullPoint(z, v, side), q = hullPoint(Math.min(z + 0.1, SHIP.bow - 0.001), v, side), s = hullPoint(z, v + 0.02, side);
          tA.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); tB.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
          tA.cross(tB).normalize();
          if (tA.x * side < 0) tA.negate();
          return [tA.x, tA.y, tA.z];
        };
        const nv = Math.min(0.97, (v0 + v1) / 2), n0 = n(z0, nv), n1 = n(z1, nv);
        // The dark lower lip is what makes each plank read.
        b.quad(a, e, c, d, [side, 0, 0], [n0, n1, n1, n0], [0.62, 0.62, 1.05, 1.05]);
        b.quad(a, e, hullPoint(z1, v0, side, -0.02), hullPoint(z0, v0, side, -0.02), [0, -1, 0], undefined, [0.35, 0.35, 0.3, 0.3]);
        if (wale) b.quad(d, c, hullPoint(z1, v1, side, -0.02), hullPoint(z0, v1, side, -0.02), [0, 1, 0]);
      }
    }
    // Inside of the bulwark.
    b.color(0x9a3a2c);
    for (let i = 0; i + 1 < zs.length; i++) {
      const p = (z: number, top: boolean): V => [side * Math.max(0, hullHalfWidth(z) - 0.2), top ? sheer(z) : deckY(z) - 0.05, z];
      b.quad(p(zs[i], false), p(zs[i + 1], false), p(zs[i + 1], true), p(zs[i], true), [-side, 0, 0]);
    }
    // Ribs along the inside.
    b.color(OAK_DARK);
    for (let z = -11; z < 11.4; z += 1.15) {
      const y0 = deckY(z), h = sheer(z) - y0;
      b.boxAt(0.12, h, 0.14, side * (hullHalfWidth(z) - 0.25), y0 + h / 2, z);
    }
    // Capping rail.
    b.color(0x7d4826);
    for (let i = 0; i + 1 < zs.length; i++) {
      const p = (z: number, o: number, y: number): V => [side * Math.max(0, hullHalfWidth(z) + o), sheer(z) + y, z];
      const [z0, z1] = [zs[i], zs[i + 1]];
      b.quad(p(z0, 0.1, 0.09), p(z1, 0.1, 0.09), p(z1, -0.28, 0.09), p(z0, -0.28, 0.09), [0, 1, 0], undefined, [1.3, 1.3, 1, 1]);
      b.quad(p(z0, 0.1, 0.09), p(z1, 0.1, 0.09), p(z1, 0.1, -0.05), p(z0, 0.1, -0.05), [side, 0, 0]);
      b.quad(p(z0, -0.28, 0.09), p(z1, -0.28, 0.09), p(z1, -0.28, -0.05), p(z0, -0.28, -0.05), [-side, 0, 0]);
    }
  }
  // Stem, keel and bowsprit.
  b.color(OAK_DARK);
  const stem: V[] = [];
  for (let z = 4; z <= 12.4; z += 0.6) stem.push([0, keelLine(z) - 0.08, z + 0.1]);
  stem.push([0, 3.9, 12.75]);
  for (let i = 0; i + 1 < stem.length; i++) b.bar(stem[i], stem[i + 1], 0.17, 0.17, 6);
  b.bar([0, SHIP.keel, -11.9], [0, SHIP.keel - 0.05, 4], 0.17, 0.17, 6);
  b.color(PINE); b.bar([0, 3.35, 9.4], [0, 4.15, 16], 0.24, 0.12, 10);
  b.color(ROPE); for (const z of [11.5, 11.65, 11.8]) b.bar([0, 3.6, z], [0, 3.61, z + 0.1], 0.27, 0.27, 10, false);
  // Figurehead: a gilded gull with its wings back.
  b.color(GOLD);
  b.ball([0, 3.25, 13.2], 0.2, 0.26, 0.5, 8, 6);
  b.ball([0, 3.6, 13.62], 0.15, 0.16, 0.19, 8, 6);
  b.bar([0, 3.58, 13.75], [0, 3.5, 14.1], 0.07, 0.01, 6);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.bar([s * 0.16, 3.35 - i * 0.1, 13.3], [s * (0.5 - i * 0.03), 3.7 - i * 0.2, 12.2 + i * 0.12], 0.08, 0.02, 5);
}
const tA = new THREE.Vector3(), tB = new THREE.Vector3();
const deckY = (z: number): number => (z < SHIP.quarterZ ? SHIP.quarterdeck : z > SHIP.forecastleZ ? SHIP.forecastle : SHIP.deck);

function transom(b: Builder, m: Builder, glow: Builder): void {
  const z = SHIP.stern, rows = 11, half = (y: number) => { const v = (y - SHIP.keel) / (sheer(z) - SHIP.keel); return hullHalfWidth(z + 0.001) * hullProfile(v) + 0.03; };
  const top = sheer(z) + 0.05;
  for (let i = 0; i < rows; i++) {
    const y0 = lerp(SHIP.keel, top, i / rows), y1 = lerp(SHIP.keel, top, (i + 1) / rows);
    b.color(i < 4 ? TAR : i < 6 ? OAK : TEAL, 0.92 + (i % 3) * 0.08);
    b.quad([-half(y0), y0, z - 0.06], [half(y0), y0, z - 0.06], [half(y1), y1, z], [-half(y1), y1, z], [0, 0, -1], undefined, [0.65, 0.65, 1.05, 1.05]);
  }
  b.color(0x9a3a2c);
  b.quad([-half(top), SHIP.quarterdeck, z + 0.22], [half(top), SHIP.quarterdeck, z + 0.22], [half(top), top, z + 0.22], [-half(top), top, z + 0.22], [0, 0, 1]);
  b.color(0x7d4826); b.boxAt(half(top) * 2 + 0.3, 0.14, 0.42, 0, top + 0.05, z + 0.1);
  // Great cabin windows, lit from within.
  for (const x of [-1.75, -0.6, 0.6, 1.75]) {
    glow.quad([x - 0.4, 2.35, z - 0.09], [x + 0.4, 2.35, z - 0.09], [x + 0.4, 3.45, z - 0.06], [x - 0.4, 3.45, z - 0.06], [0, 0, -1]);
    b.color(GOLD);
    for (const s of [-0.44, 0, 0.44]) b.boxAt(s ? 0.09 : 0.05, 1.22, 0.1, x + s, 2.9, z - 0.1);
    for (const y of [2.32, 2.9, 3.48]) b.boxAt(0.96, y === 2.9 ? 0.05 : 0.09, 0.1, x, y, z - 0.1);
  }
  b.color(GOLD);
  b.boxAt(half(2) * 2 + 0.12, 0.13, 0.14, 0, 2.05, z - 0.08);
  b.boxAt(half(3.9) * 2 + 0.12, 0.13, 0.14, 0, 3.85, z - 0.06);
  b.ball([0, 4.5, z - 0.08], 0.36, 0.3, 0.1, 12, 6);
  b.color(RED); b.ball([0, 4.5, z - 0.14], 0.24, 0.19, 0.08, 10, 5);
  // Rudder and its irons.
  b.color(OAK_DARK); b.boxAt(0.2, 4, 0.75, 0, -0.3, z - 0.45);
  m.color(0x3a3a3f); for (const y of [-1.2, 0.2, 1.4]) m.boxAt(0.27, 0.12, 0.9, 0, y, z - 0.4);
}

function decks(b: Builder): void {
  const r = rng(21), wide = 0.3;
  const plank = (z0: number, z1: number, y: number, x: number) => {
    const g = 0.014;
    // Clip each plank to the hull at both ends, so the edge follows the curve.
    const clip = (px: number, z: number) => clamp(px, -Math.max(0, hullHalfWidth(z) - 0.17), Math.max(0, hullHalfWidth(z) - 0.17));
    const a = clip(x + g, z0), c = clip(x + wide - g, z0), d = clip(x + g, z1), e = clip(x + wide - g, z1);
    if (c - a < 0.01 && e - d < 0.01) return;
    b.color(DECK, 0.8 + r() * 0.34);
    b.quad([a, y, z0 + g], [c, y, z0 + g], [e, y, z1 - g], [d, y, z1 - g], [0, 1, 0]);
  };
  const area = (from: number, to: number, y: number) => {
    b.color(0x33200f);
    for (let z = from; z < to - 0.01; z += 0.5) {
      const z1 = Math.min(to, z + 0.5), w0 = Math.max(0, hullHalfWidth(z + 0.001) - 0.15), w1 = Math.max(0, hullHalfWidth(z1 - 0.001) - 0.15);
      b.quad([-w0, y - 0.015, z], [w0, y - 0.015, z], [w1, y - 0.015, z1], [-w1, y - 0.015, z1], [0, 1, 0]);
    }
    for (let x = -3.9; x < 3.9; x += wide) {
      let z = from - r() * 1.6;
      while (z < to) {
        const l = 2 + r() * 1.6;
        // Short pieces, so curved edges stay smooth.
        for (let s = Math.max(from, z); s < Math.min(to, z + l) - 0.02; s += 1.9) plank(s, Math.min(to, z + l, s + 1.9), y, x);
        z += l;
      }
    }
  };
  area(SHIP.stern + 0.2, SHIP.quarterZ, SHIP.quarterdeck);
  area(SHIP.quarterZ, SHIP.forecastleZ, SHIP.deck);
  area(SHIP.forecastleZ, SHIP.bow - 0.5, SHIP.forecastle);
  // Beam ends where the levels step.
  b.color(OAK_DARK);
  b.boxAt(hullHalfWidth(SHIP.quarterZ) * 2 - 0.4, 0.16, 0.2, 0, SHIP.quarterdeck - 0.07, SHIP.quarterZ + 0.02);
  b.boxAt(hullHalfWidth(SHIP.forecastleZ) * 2 - 0.4, 0.42, 0.14, 0, SHIP.deck + 0.2, SHIP.forecastleZ - 0.02);
  // Hatch: raised frame with a grating.
  const h = SHIP.hatch, y = SHIP.deck + h.h;
  b.color(OAK_DARK);
  for (const s of [1, -1]) { b.boxAt(0.16, h.h, h.l, h.x + s * (h.w / 2 - 0.08), SHIP.deck + h.h / 2, h.z); b.boxAt(h.w, h.h, 0.16, h.x, SHIP.deck + h.h / 2, h.z + s * (h.l / 2 - 0.08)); }
  b.color(0x120c08); b.quad([-0.95, y - 0.12, h.z - 1.05], [0.95, y - 0.12, h.z - 1.05], [0.95, y - 0.12, h.z + 1.05], [-0.95, y - 0.12, h.z + 1.05], [0, 1, 0]);
  b.color(OAK);
  for (let x = -0.78; x < 0.9; x += 0.26) b.boxAt(0.09, 0.07, h.l - 0.3, x, y - 0.03, h.z, 0, 0.01);
  for (let z = -0.88; z < 1; z += 0.29) b.boxAt(h.w - 0.3, 0.06, 0.09, 0, y - 0.045, h.z + z, 0, 0.01);
}

function rails(b: Builder): void {
  const x0 = SHIP.stairs.x0, y = SHIP.quarterdeck, z = SHIP.quarterZ + 0.06;
  b.color(0x7d4826); b.boxAt(x0 * 2 + 0.2, 0.11, 0.2, 0, y + SHIP.rail, z);
  for (let x = -x0 + 0.05; x <= x0; x += 0.3) baluster(b, x, y, z, SHIP.rail - 0.05);
  for (const s of [1, -1]) {
    b.color(OAK_DARK); b.boxAt(0.18, SHIP.rail + 0.25, 0.18, s * x0, y + SHIP.rail / 2 + 0.1, z);
    b.color(GOLD); b.ball([s * x0, y + SHIP.rail + 0.3, z], 0.11, 0.11, 0.11, 8, 5);
  }
}
function wheelStand(b: Builder): void {
  const y = SHIP.quarterdeck, z = -7.5;
  b.color(OAK_DARK);
  for (const s of [1, -1]) b.boxAt(0.12, 1.0, 0.2, s * 0.2, y + 0.5, z);
  b.boxAt(0.62, 0.12, 0.42, 0, y + 0.06, z);
  b.color(OAK); b.boxAt(0.6, 0.12, 0.3, 0, y + 1.02, z);
}
const baluster = (b: Builder, x: number, y: number, z: number, h: number) => {
  b.color(0xd9b88a);
  b.spin([x, y, z], [0, 1, 0], [[0, 0.05], [h * 0.25, 0.035], [h * 0.5, 0.065], [h * 0.75, 0.035], [h, 0.05]], 6);
};

function cabin(b: Builder, m: Builder, glow: Builder): void {
  const z = SHIP.quarterZ, w = hullHalfWidth(z) - 0.2, y0 = SHIP.deck, y1 = SHIP.quarterdeck - 0.1;
  for (let x = -w; x < w - 0.01; x += w / 8) {
    b.color(TEAL, 0.9 + (Math.abs(Math.round(x * 7)) % 4) * 0.07);
    b.boxAt(w / 8 - 0.02, y1 - y0, 0.1, x + w / 16, (y0 + y1) / 2, z - 0.02);
  }
  b.color(OAK_DARK); b.boxAt(1.02, 1.82, 0.1, 0, y0 + 0.9, z + 0.05);
  b.color(OAK); for (let i = 0; i < 4; i++) b.boxAt(0.2, 1.62, 0.06, -0.315 + i * 0.21, y0 + 0.85, z + 0.11);
  m.color(0x3a3a3f); for (const y of [0.45, 1.3]) m.boxAt(0.8, 0.09, 0.03, 0, y0 + y, z + 0.155);
  m.color(0xd9a13a); m.ball([0.3, y0 + 0.9, z + 0.18], 0.05, 0.05, 0.05, 6, 4);
  for (const s of [1, -1]) {
    const x = s * 0.9;
    glow.disc([x, y0 + 1.28, z + 0.04], [0, 0, 1], 0, 0.17, 12);
    b.color(GOLD); b.disc([x, y0 + 1.28, z + 0.07], [0, 0, 1], 0.16, 0.24, 12);
  }
}

function stairs(b: Builder): void {
  const s = SHIP.stairs, n = 7, w = s.x1 - s.x0;
  for (const side of [1, -1]) {
    const x = side * (s.x0 + s.x1) / 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, y = lerp(SHIP.deck, SHIP.quarterdeck, (i + 1) / n) - 0.05;
      b.color(DECK, 0.92 + (i % 2) * 0.1); b.boxAt(w - 0.12, 0.09, 0.42, x, y, lerp(s.z1, s.z0, t));
    }
    for (const e of [s.x0 + 0.04, s.x1 - 0.04]) {
      const r = new THREE.Matrix4().makeRotationX(Math.atan2(SHIP.quarterdeck - SHIP.deck, s.z1 - s.z0)).setPosition(side * e, (SHIP.deck + SHIP.quarterdeck) / 2 - 0.08, (s.z0 + s.z1) / 2);
      b.color(OAK_DARK); b.box(0.09, 0.3, Math.hypot(2, 2.4) + 0.1, r);
    }
  }
}

function mast(b: Builder, m: Builder): void {
  const M = SHIP.mast;
  b.color(PINE);
  b.bar([0, SHIP.deck - 0.1, M.z], [0, 12, M.z], M.r, 0.27, 14); b.bar([0, 12, M.z], [0, M.top, M.z], 0.24, 0.1, 12);
  m.color(0x35353a); for (const y of [2.9, 4.6, 6.6, 9, 11.6]) m.bar([0, y, M.z], [0, y + 0.16, M.z], M.r + 0.03 - (y - 2) * 0.007, M.r + 0.03 - (y - 2) * 0.007, 14);
  b.color(OAK_DARK); b.spin([0, SHIP.deck, M.z], [0, 1, 0], [[0, 0.62], [0.2, 0.6], [0.28, 0.4]], 10);
  // Rack of belaying pins and coiled lines at the sail station.
  b.color(OAK); b.boxAt(1.5, 0.11, 0.17, 0, SHIP.deck + 0.95, 0.82);
  for (const s of [1, -1]) b.boxAt(0.12, 0.95, 0.12, s * 0.66, SHIP.deck + 0.47, 0.82);
  for (let x = -0.45; x <= 0.46; x += 0.3) {
    b.color(0xe3c08c); b.bar([x, SHIP.deck + 0.78, 0.82], [x, SHIP.deck + 1.18, 0.82], 0.022, 0.034, 6);
    b.color(ROPE); for (let k = 0; k < 4; k++) loop(b, [x, SHIP.deck + 0.72 - k * 0.02, 0.73 - k * 0.012], 0.09 + k * 0.012, 0.2 + k * 0.03);
  }
  // Lookout platform.
  b.color(OAK); b.disc([0, 14.05, M.z], [0, 1, 0], 0.2, 0.95, 14); b.disc([0, 14, M.z], [0, -1, 0], 0.2, 0.95, 14);
  b.color(RED);
  b.path(Array.from({ length: 15 }, (_, i): V => [Math.cos(i / 14 * 6.283) * 0.95, 14.75, M.z + Math.sin(i / 14 * 6.283) * 0.95]), 0.05, 5);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; b.color(OAK_DARK); b.bar([Math.cos(a) * 0.95, 14, M.z + Math.sin(a) * 0.95], [Math.cos(a) * 0.95, 14.75, M.z + Math.sin(a) * 0.95], 0.035, 0.035, 4); }
}
function loop(b: Builder, o: V, rx: number, ry: number): void {
  const p: V[] = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2; p.push([o[0] + Math.sin(a) * rx, o[1] - 0.18 + Math.cos(a) * ry, o[2]]); }
  b.path(p, 0.016, 3);
}

function rigging(b: Builder): void {
  const M = SHIP.mast, top: V = [0, 13.7, M.z];
  for (const s of [1, -1]) {
    const feet = [-1.1, -0.2, 0.7, 1.6].map((d): V => [s * (hullHalfWidth(M.z - 1 + d) + 0.12), 2.75, M.z - 1.1 + d]);
    b.color(0x3d2c1e);
    b.boxAt(0.35, 0.1, 3.4, s * (hullHalfWidth(M.z) + 0.1), 2.7, M.z - 0.8);
    for (const f of feet) b.bar(f, [s * 0.18, top[1], M.z], 0.035, 0.025, 4, false);
    for (let k = 1; k < 20; k++) {
      const t = k / 23, at = (f: V): V => [lerp(f[0], s * 0.18, t), lerp(f[1], top[1], t), lerp(f[2], M.z, t)];
      b.color(ROPE, 0.8); b.bar(at(feet[0]), at(feet[3]), 0.017, 0.017, 3, false);
    }
    b.color(ROPE, 0.7);
    b.bar([s * 2.5, 5.2, -11.6], [0, 17.6, M.z], 0.022, 0.022, 4, false);
  }
  b.color(ROPE, 0.75);
  b.bar([0, 4.1, 15.8], [0, 14.9, M.z + 0.1], 0.028, 0.028, 4, false);
  b.bar([0, 4.12, 15.95], [0, 18.6, M.z], 0.022, 0.022, 4, false);
  // Coils left on deck.
  for (const [x, z, y] of [[-1.55, 4.9, SHIP.deck], [1.5, 7.9, SHIP.forecastle], [-1.5, -10.8, SHIP.quarterdeck]]) for (let k = 0; k < 4; k++) {
    b.color(ROPE, 0.85 + k * 0.07);
    const r = 0.36 - (k % 2) * 0.05;
    b.path(Array.from({ length: 13 }, (_, i): V => [x + Math.cos(i / 12 * 6.283) * r, y + 0.04 + k * 0.065, z + Math.sin(i / 12 * 6.283) * r]), 0.037, 5);
  }
}

function ladders(b: Builder): void {
  for (const l of LADDERS) {
    for (let y = -1.1; y < 3; y += 0.36) {
      const v = clamp((y - SHIP.keel) / (sheer(l.z) - SHIP.keel), 0, 1), x = l.side * (hullHalfWidth(l.z) * hullProfile(v) + 0.13);
      b.color(PINE); b.boxAt(0.16, 0.08, 0.72, x, y, l.z);
    }
    b.color(ROPE);
    for (const s of [0.4, -0.4]) b.path(Array.from({ length: 8 }, (_, i): V => { const y = lerp(3.25, -1.3, i / 7), v = clamp((y - SHIP.keel) / (sheer(l.z) - SHIP.keel), 0, 1); return [l.side * (hullHalfWidth(l.z) * hullProfile(v) + 0.2), y, l.z + s]; }), 0.035, 5);
  }
}

function clutter(b: Builder, m: Builder): void {
  for (const c of CLUTTER) {
    if (c.kind === 'crate') {
      b.color(0xb07c46); b.boxAt(c.size - 0.05, c.size - 0.05, c.size - 0.05, c.x, c.deck + c.size / 2, c.z);
      b.color(OAK_DARK);
      for (const s of [1, -1]) for (const q of [1, -1]) {
        b.boxAt(0.1, c.size, 0.1, c.x + s * (c.size / 2 - 0.03), c.deck + c.size / 2, c.z + q * (c.size / 2 - 0.03));
        b.boxAt(c.size, 0.1, 0.1, c.x, c.deck + c.size / 2 + s * (c.size / 2 - 0.04), c.z + q * (c.size / 2 - 0.03));
        b.boxAt(0.1, 0.1, c.size, c.x + q * (c.size / 2 - 0.03), c.deck + c.size / 2 + s * (c.size / 2 - 0.04), c.z);
      }
    } else barrel(b, m, c.x, c.deck, c.z, c.size, c.size * 2.4);
  }
}
function barrel(b: Builder, m: Builder, x: number, y: number, z: number, r: number, h: number): void {
  const R = (t: number) => r * (0.8 + 0.2 * Math.sin(t * Math.PI));
  b.color(0xa56a38);
  b.spin([x, y, z], [0, 1, 0], [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): [number, number] => [t * h, R(t)]), 14);
  b.color(0x7a4a26); b.disc([x, y + h - 0.04, z], [0, 1, 0], 0, R(1), 14);
  m.color(0x44434a); for (const t of [0.08, 0.3, 0.7, 0.92]) m.bar([x, y + h * t - 0.03, z], [x, y + h * t + 0.03, z], R(t) + 0.014, R(t) + 0.014, 14, false);
}

function cannon(b: Builder, m: Builder, x: number, z: number, side: number): void {
  const y = SHIP.deck, at = (out: number): number => x + side * out;
  // Carriage: two stepped cheeks, axles and small iron-shod wheels.
  b.color(0x8c3a28);
  for (const s of [1, -1]) {
    b.boxAt(1.2, 0.24, 0.1, x, y + 0.32, z + s * 0.24);
    b.boxAt(0.78, 0.2, 0.1, at(0.2), y + 0.52, z + s * 0.24);
  }
  b.color(OAK_DARK); b.boxAt(1.1, 0.08, 0.4, x, y + 0.26, z);
  for (const o of [0.42, -0.42]) for (const s of [1, -1]) {
    b.color(OAK); b.bar([at(o), y + 0.17, z + s * 0.31], [at(o), y + 0.17, z + s * 0.41], 0.17, 0.17, 12);
    m.color(0x3c3c42); m.bar([at(o), y + 0.17, z + s * 0.32], [at(o), y + 0.17, z + s * 0.4], 0.185, 0.185, 12, false);
  }
  // Barrel, muzzle toward the side.
  const o: V = [at(-0.62), y + 0.68, z], d: V = [side, 0.03, 0];
  m.color(0x2e3238);
  m.ball([at(-0.72), y + 0.678, z], 0.075, 0.075, 0.075, 8, 6);
  m.spin(o, d, [[-0.06, 0.05], [0, 0.17], [0.08, 0.2], [0.5, 0.18], [0.54, 0.2], [0.62, 0.2], [0.66, 0.165], [1.25, 0.13], [1.33, 0.13], [1.4, 0.18], [1.52, 0.16], [1.52, 0.085], [1.3, 0.07]], 16, [1, 1, 1, 1.5, 1.5, 1.5, 1, 1, 1.5, 1.5, 1.2, 0.2]);
  m.bar([at(-0.02), y + 0.66, z - 0.3], [at(-0.02), y + 0.66, z + 0.3], 0.06, 0.06, 8);
  // Breeching rope to the ship's side.
  b.color(ROPE);
  for (const s of [1, -1]) b.path([[at(-0.72), y + 0.66, z], [at(-0.5), y + 0.42, z + s * 0.5], [at(0.35), y + 0.36, z + s * 0.7], [side * (hullHalfWidth(z + s * 0.7) - 0.28), y + 0.55, z + s * 0.7]], 0.03, 5);
  // Gun port lid, propped open outside.
  const wx = hullHalfWidth(z) * hullProfile(0.86);
  b.color(0x120c08); b.boxAt(0.06, 0.56, 0.66, side * (wx + 0.05), y + 0.6, z, 0, 0);
  b.color(GOLD); for (const s of [1, -1]) { b.boxAt(0.12, 0.66, 0.07, side * (wx + 0.07), y + 0.6, z + s * 0.36); b.boxAt(0.12, 0.07, 0.76, side * (wx + 0.07), y + 0.6 + s * 0.31, z); }
  const lid = new THREE.Matrix4().makeRotationZ(side * 0.12).setPosition(side * (wx + 0.27), y + 0.83, z);
  b.color(RED); b.box(0.44, 0.06, 0.66, lid);
  // The same opening seen from on deck.
  const inner = hullHalfWidth(z) - 0.22;
  b.color(0x0d0907); b.boxAt(0.05, 0.5, 0.56, side * inner, y + 0.6, z, 0, 0);
  b.color(OAK_DARK); for (const s of [1, -1]) { b.boxAt(0.1, 0.62, 0.08, side * inner, y + 0.6, z + s * 0.31); b.boxAt(0.1, 0.08, 0.7, side * inner, y + 0.6 + s * 0.28, z); }
  m.color(0x2e3238); m.bar([side * (wx - 0.1), y + 0.71, z], [side * (wx + 0.22), y + 0.72, z], 0.15, 0.17, 12);
}

function lantern(m: Builder, glow: Builder, x: number, y: number, z: number): void {
  m.color(0x3b3126);
  m.bar([x, y - 0.1, z], [x, y + 0.12, z], 0.05, 0.05, 6);
  m.spin([x, y + 0.12, z], [0, 1, 0], [[0, 0.02], [0.01, 0.17], [0.06, 0.17]], 6);
  m.spin([x, y + 0.55, z], [0, 1, 0], [[0, 0.19], [0.05, 0.17], [0.17, 0.05], [0.25, 0.03]], 6);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; m.bar([x + Math.cos(a) * 0.15, y + 0.17, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.15, y + 0.56, z + Math.sin(a) * 0.15], 0.014, 0.014, 4, false); }
  glow.bar([x, y + 0.19, z], [x, y + 0.54, z], 0.115, 0.115, 8);
}

function wheelParts(b: Builder): void {
  const n = 8, r = 0.62;
  const ring = (rad: number, thick: number, seg = 24) => b.path(Array.from({ length: seg + 1 }, (_, i): V => [Math.cos(i / seg * 6.2832) * rad, Math.sin(i / seg * 6.2832) * rad, 0]), thick, 6);
  b.color(0x8a4b25); ring(r, 0.05);
  b.color(GOLD); ring(r - 0.075, 0.018);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    b.color(i === 2 ? RED : 0xb9763f); // One painted spoke marks straight ahead.
    b.bar([c * 0.1, s * 0.1, 0], [c * r, s * r, 0], 0.032, 0.026, 6);
    b.bar([c * (r + 0.03), s * (r + 0.03), 0], [c * (r + 0.12), s * (r + 0.12), 0], 0.024, 0.042, 6);
    b.bar([c * (r + 0.12), s * (r + 0.12), 0], [c * (r + 0.25), s * (r + 0.25), 0], 0.042, 0.024, 6);
  }
  b.color(GOLD); b.bar([0, 0, -0.07], [0, 0, 0.09], 0.12, 0.12, 12);
  // Axle back to the stand (turning with the wheel does not show).
  b.color(OAK_DARK); b.bar([0, 0, 0.05], [0, 0, 0.4], 0.06, 0.06, 8);
}
function capstanParts(b: Builder): void {
  b.color(OAK); b.spin([0, 0, 0], [0, 1, 0], [[0, 0.44], [0.12, 0.42], [0.2, 0.28], [0.62, 0.24], [0.74, 0.36], [1, 0.38], [1.06, 0.3], [1.06, 0]], 12);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.color(PINE); b.bar([Math.cos(a) * 0.3, 0.87, Math.sin(a) * 0.3], [Math.cos(a) * 1.0, 0.87, Math.sin(a) * 1.0], 0.045, 0.035, 6); }
  b.color(ROPE); for (let k = 0; k < 5; k++) b.bar([0, 0.24 + k * 0.075, 0], [0, 0.31 + k * 0.075, 0], 0.3, 0.3, 12, false);
}
function anchorParts(b: Builder): void {
  b.color(0x33363c);
  b.bar([0, 0, 0], [0, 1.5, 0], 0.08, 0.06, 8);
  for (const s of [1, -1]) {
    b.bar([0, 0, 0], [0, 0.14, s * 0.35], 0.08, 0.07, 8); b.bar([0, 0.14, s * 0.35], [0, 0.48, s * 0.6], 0.07, 0.03, 8);
    b.boxAt(0.2, 0.22, 0.1, 0, 0.38, s * 0.53);
  }
  b.path(Array.from({ length: 11 }, (_, i): V => [0, 1.62 + Math.sin(i / 10 * 6.283) * 0.13, Math.cos(i / 10 * 6.283) * 0.13]), 0.025, 5);
  b.color(0x6b3d22); b.bar([-0.42, 1.36, 0], [0.42, 1.36, 0], 0.055, 0.055, 6);
}
function yardParts(b: Builder): void {
  b.color(PINE); for (const s of [1, -1]) b.bar([0, 16.45, 0.36], [s * 5.4, 16.35, 0.36], 0.17, 0.08, 10);
  b.color(ROPE);
  for (let x = -4.4; x <= 4.4; x += 0.8) b.bar([x - 0.06, 16.42, 0.36], [x + 0.06, 16.42, 0.36], 0.18, 0.18, 8, false);
  for (const s of [1, -1]) { b.bar([s * 5.1, 16.4, 0.36], [0, 18.6, 0], 0.022, 0.022, 4, false); }
}
