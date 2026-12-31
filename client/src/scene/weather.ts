import * as THREE from 'three';
import { SOUND, STORM, bankAt, clamp, deckHeight, groundHeight, gustAt, hullHalfWidth, rng, type Front, type ShipDef } from '@dreadmates/shared';
import type { Audio } from '../audio.ts';
import type { BattleFx } from './battle.ts';
import type { Env } from './env.ts';

interface Bolt { t: number; x: number; z: number; mast: number; heard: boolean; size: number; turn: number; shape: number }
/** Metres from which a bolt starts, and how many drops strike the deck at once. */
const TALL = 260, DROPS = 260;
/** How many different bolts there are, and corners in each. */
const SHAPES = 4;

/**
 * Bolts, one after another in one mesh, each one high in its own space with its foot at the middle. A way is bent in two at its middle over and over,
 * so it is as jagged close by as far off, and limbs run out from it and fork again. Each carries a second, wide ribbon for the air that glows about it.
 */
function forks(): { g: THREE.BufferGeometry; each: number } {
  const r = rng(43), pos: number[] = [], out: number[] = [], k: number[] = [];
  type P = [number, number];
  const bend = (a: P, b: P, deep: number, wild: number): P[] => {
    if (!deep) return [a];
    const dx = b[0] - a[0], dy = b[1] - a[1], off = (r() - 0.5) * wild, m: P = [(a[0] + b[0]) / 2 - dy * off, (a[1] + b[1]) / 2 + dx * off * 0.6];
    return [...bend(a, m, deep - 1, wild), ...bend(m, b, deep - 1, wild)];
  };
  const ribbon = (p: P[], air: number, w: number, dim: number, ends: number): void => {
    const side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (let i = 0; i + 1 < p.length; i++) for (const [j, s] of [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]]) {
      const t = 1 - (1 - ends) * j / (p.length - 1);
      pos.push(p[j][0], p[j][1], 0); out.push(...side[j]); k.push(air, w * t, s, dim * (air ? t : 0.4 + 0.6 * t));
    }
  };
  const limb = (a: P, b: P, deep: number, w: number, dim: number, ends: number): P[] => {
    const p = [...bend(a, b, deep, 0.62), b];
    ribbon(p, 0, w, dim, ends); ribbon(p.filter((_, i) => i % 4 === 0), 1, w, dim, ends);
    return p;
  };
  for (let n = 0; n < SHAPES; n++) {
    const main = limb([(r() - 0.5) * 0.3, 1], [0, 0], 6, 1, 1, 0.8);
    for (let i = 0; i < 3; i++) {
      const from = main[Math.round((0.24 + i * 0.2 + r() * 0.1) * 64)], way = ((i + n) % 2 ? 1 : -1), long = 0.2 + r() * 0.18, lean = 0.5 + r() * 0.5;
      const arm = limb(from, [from[0] + way * long * lean, Math.max(0.05, from[1] - long)], 4, 0.6, 0.75, 0.25), at = arm[7 + Math.floor(r() * 4)];
      limb(at, [at[0] + way * (r() * 0.5 - 0.12) * long, Math.max(0.03, at[1] - long * 0.6)], 3, 0.4, 0.5, 0.2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('out2', new THREE.Float32BufferAttribute(out, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 4));
  return { g, each: pos.length / 3 / SHAPES };
}

/** Lightning, thunder, the bank of cloud a storm is seen by, and rain where it strikes the deck. One draw call for the rain, and one more for the third of a second a bolt is seen. */
export class WeatherView {
  readonly group = new THREE.Group();
  private bolts: Bolt[] = [];
  private streak: THREE.Mesh; private bright = { value: 0 }; private tall = { value: 1 }; private far = { value: 1 }; private each: number;
  private patter: THREE.Mesh | undefined; private patterOn = { value: 0 };
  private env: Env;
  private still = matchMedia('(prefers-reduced-motion: reduce)');
  /** Until when her masthead hums. */
  private hums = 0;
  private p = new THREE.Vector3();

  constructor(env: Env) {
    this.env = env;
    const { g, each } = forks(); this.each = each;
    this.streak = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uBright: this.bright, uTall: this.tall, uFar: this.far }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      // As wide on the screen a kilometre off as close by, or it would be lost: a hair of white in a wide blue air.
      vertexShader: `attribute vec2 out2; attribute vec4 k; uniform float uTall, uFar; varying vec4 vK; varying float vY;
        void main() { vK = k; vY = position.y; float wide = uFar * k.y * mix(0.0052, 0.055, k.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy + out2 * k.z * wide / uTall, 0.0, 1.0); }`,
      fragmentShader: `uniform float uBright; varying vec4 vK; varying float vY;
        void main() {
          float a = 1.0 - abs(vK.z); vec3 core = mix(vec3(0.5, 0.62, 1.0), vec3(1.5), smoothstep(0.35, 0.7, a)) * smoothstep(0.0, 0.5, a), air = vec3(0.3, 0.42, 1.0) * a * a * a * 0.5;
          gl_FragColor = vec4(mix(core, air, vK.x) * vK.w * uBright * smoothstep(1.0, 0.86, vY), 1.0);
        }`,
    }));
    this.streak.visible = false; this.streak.frustumCulled = false; this.streak.renderOrder = 7;
    this.group.add(this.streak);
  }

  /** Where rain strikes: little crowns of water on her deck, which go where she goes. `hull` is her own group. */
  board(def: ShipDef, hull: THREE.Object3D): void {
    if (this.patter) { this.patter.removeFromParent(); this.patter.geometry.dispose(); }
    const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(DROPS * 4), r = rng(6);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    for (let i = 0; i < DROPS; i++) {
      const z = def.stern + 0.5 + r() * (def.bow - def.stern - 1.2), x = (r() * 2 - 1) * Math.max(0, hullHalfWidth(def, z) - 0.45), { open } = def.hold;
      // None on the open hatch, where there is no deck.
      const hole = z > open.z0 - 0.1 && z < open.z1 + 0.1 && Math.abs(x) < open.x + 0.1;
      at.set([x, hole ? -50 : deckHeight(def, z) + 0.025, z, r()], i * 4);
    }
    g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = DROPS;
    this.patter = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.env.u, uOn: this.patterOn }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `attribute vec4 at; uniform float uTime, uOn; varying vec2 vP; varying float vK;
        void main() {
          float beat = uTime * (2.1 + at.w) + at.w * 17.0, n = floor(beat); vK = fract(beat); vP = position.xz;
          // Never twice running in the same place.
          vec2 hop = (fract(sin(vec2(n * 12.9898 + at.x * 7.0, n * 78.233 + at.z * 3.0)) * 43758.5453) - 0.5) * 0.7;
          float size = (0.03 + 0.1 * vK) * step(at.w, uOn);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x + hop.x + position.x * size, at.y, at.z + hop.y + position.z * size, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uAir; uniform float uDark, uFlash; varying vec2 vP; varying float vK;
        void main() { float d = length(vP); if (d > 1.0) discard;
          float a = (smoothstep(0.55, 0.85, d) * smoothstep(1.0, 0.9, d) + smoothstep(0.35, 0.0, d) * (1.0 - vK)) * (1.0 - vK);
          gl_FragColor = vec4(vec3(0.72, 0.82, 0.86) * mix(vec3(1.0), uAir + uFlash * 0.6, uDark), a * 0.55); }`,
    }));
    this.patter.frustumCulled = false; this.patter.renderOrder = 2; this.patter.visible = false;
    hull.add(this.patter);
  }

  receive(type: string, m: { t: number; id?: string; x: number; z: number; mast: number }): void {
    if (type === 'bolt') this.bolts.push({ t: m.t, x: m.x, z: m.z, mast: m.mast, heard: false, size: 0.8 + Math.random() * 0.5, turn: Math.random() < 0.5 ? 1 : -1, shape: Math.floor(Math.random() * SHAPES) });
    else if (m.id === 'mast-hums') this.hums = m.t + STORM.hums;
    else if (m.id === 'mast-struck') this.hums = 0;
  }

  /** `head` is the masthead, in the world. Gives how hard a near bolt shakes the view, 0 to 1. */
  update(t: number, storm: number, front: Front | undefined, eye: THREE.Vector3, head: THREE.Vector3, dry: boolean, fx: BattleFx, audio: Audio, dt: number): number {
    const u = this.env.u, calm = this.still.matches;
    let shake = 0;
    // The bank: where it comes from, and once it has passed, where it has gone.
    const bank = front?.from ? bankAt(t - front.from, front.holds) : 0, dir = (front?.dir ?? 0) + (bank < 0 ? Math.PI : 0);
    u.uFront.value.set(Math.sin(dir), Math.cos(dir), Math.abs(bank));

    let flash = 0, seen: Bolt | undefined;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i], age = t - b.t, far = Math.hypot(b.x - eye.x, b.z - eye.z);
      if (age < 0) continue;
      if (!b.heard && age >= far / SOUND) {
        b.heard = true; audio.thunder(far);
        if (b.mast) {
          shake = 1;
          for (let k = 0; k < 22; k++) { const g = Math.random() * 6.28; fx.sparkAt(head.x, head.y - Math.random() * 3, head.z, Math.sin(g) * 5, 1 + Math.random() * 5, Math.cos(g) * 5, 0.09, 1 + Math.random() * 0.6); }
          for (let k = 0; k < 8; k++) fx.puffAt(head.x, head.y - k * 0.5, head.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0.5, 1.6, 0.5, 0.7);
        }
      }
      if (age > 4) { this.bolts.splice(i, 1); continue; }
      if (age > 0.6) continue;
      // Two beats and gone. For whoever asked for less motion, one slow and faint breath of light.
      const beat = calm ? Math.sin(Math.min(1, age / 0.6) * Math.PI) * 0.22 : Math.exp(-age * 9) + (age > 0.18 ? Math.exp(-(age - 0.18) * 13) * 0.65 : 0), near = clamp(1.15 - far / 1100, 0.2, 1);
      if (beat * near > flash) { flash = beat * near; seen = b; }
    }
    u.uFlash.value = flash;
    if (seen) { const far = Math.hypot(seen.x - eye.x, seen.z - eye.z) || 1; u.uBolt.value.set((seen.x - eye.x) / far, (seen.z - eye.z) / far, flash); }
    else u.uBolt.value.z = 0;
    // The fork itself, unless light is to be spared.
    const s = this.streak, show = seen && !dry && !calm && t - seen.t < 0.42;
    s.visible = !!show;
    if (show) {
      const y = seen!.mast ? head.y : Math.max(-1, groundHeight(seen!.x, seen!.z)), tall = seen!.mast ? 110 : TALL * seen!.size;
      if (seen!.mast) s.position.set(head.x, y, head.z); else s.position.set(seen!.x, y, seen!.z);
      this.tall.value = tall; this.far.value = Math.max(70, Math.hypot(s.position.x - eye.x, s.position.z - eye.z));
      s.geometry.setDrawRange(seen!.shape * this.each, this.each);
      s.scale.set(tall * seen!.turn, tall, 1); s.rotation.y = Math.atan2(eye.x - s.position.x, eye.z - s.position.z);
      // From within the great fog only its light is seen, unless it falls close by.
      const off = Math.hypot(s.position.x - eye.x, s.position.z - eye.z) * 0.029;
      this.bright.value = Math.min(1, flash * 1.9) * (1 - this.env.shroud * (1 - Math.exp(-off * off)));
    }
    // Blue fire at the masthead, before it is struck.
    if (this.hums > t && t > this.hums - STORM.hums - 1) {
      const p = this.p.copy(head), k = 1 - (this.hums - t) / STORM.hums;
      if (Math.random() < dt * (14 + k * 40)) { const g = Math.random() * 6.28; fx.sparkAt(p.x + Math.sin(g) * 0.3, p.y + (Math.random() - 0.7) * 1.2, p.z + Math.cos(g) * 0.3, Math.sin(g) * 1.5, 1.5 + Math.random() * 2, Math.cos(g) * 1.5, 0.05 + k * 0.05, 0.3); }
      const beat = Math.floor(t * (5 + k * 6)); if (beat !== this.zap) { this.zap = beat; audio.hum(k); }
    }
    const gust = gustAt(t, storm);
    this.patterOn.value = clamp((storm - 0.35) / 0.5, 0, 1);
    if (this.patter) this.patter.visible = storm > 0.35 && !dry && Math.hypot(head.x - eye.x, head.z - eye.z) < 45;
    audio.weather(clamp((storm - 0.3) / 0.6, 0, 1), clamp(storm * 0.75 + gust * 0.6, 0, 1.3));
    return shake;
  }
  private zap = 0;
}
