import * as THREE from 'three';
import { TORNADO, clamp, rng, tornadoAt, tornadoForce, type Sea, type Tornado } from '@dreadmates/shared';
import type { Audio } from '../audio.ts';
import type { BattleFx } from './battle.ts';
import type { Env } from './env.ts';

/** Sides and rings of the column, puffs of spray round its foot, and boards in the air. */
const SIDES = 28, RINGS = 34, PUFFS = 64, BOARDS = 90;
/** Seconds for which the pieces of a ship come down. */
const RAINS = 7;

/** The line its middle follows, `h` from the sea (0) to the cloud (1): leaning away with the wind, and never still. */
const AXIS = /* glsl */ `
  uniform float uTime, uForce; uniform vec2 uWind; uniform vec3 uFoot;
  vec2 axis(float h) { return uFoot.xz + uWind * ${TORNADO.lean.toFixed(1)} * h * h + vec2(sin(h * 6.0 - uTime * 0.9), cos(h * 5.0 - uTime * 0.7)) * 9.0 * h * (1.15 - h); }
`;
/** What the great fog leaves to be seen `far` metres off. As thick as `Env.haze` when it is full. */
const LEFT = 'uniform vec4 uShroud; float left(float far) { return 1.0 - uShroud.a * (1.0 - exp(-far * far * 0.00084)); }';
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** The tornado as it is seen and heard: a column from the cloud to the sea, the spray it stands in, and whatever it is carrying. Three draw calls while there is one and none when there is not; everything moves in the shaders. */
export class TornadoView {
  readonly group = new THREE.Group();
  private u: Record<string, { value: any }>;
  private boards: THREE.Mesh;
  private broke = -99; private p = { x: 0, z: 0 };

  constructor(env: Env) {
    this.u = { ...env.u, uForce: { value: 0 }, uFoot: { value: new THREE.Vector3() }, uFog: { value: env.fog.color }, uBroke: { value: 99 }, uFrom: { value: new THREE.Vector3() } };
    const uniforms = this.u, around: number[] = [], idx: number[] = [];
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SIDES; i++) around.push(i / SIDES, (j / RINGS) ** 1.35, 0);
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < SIDES; i++) { const a = j * (SIDES + 1) + i, b = a + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(around, 3)); g.setIndex(idx);
    const column = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `${AXIS} varying vec3 vP, vOut; varying vec2 vAt; varying float vEnd;
        void main() {
          // It comes down out of the cloud, thin end first, and goes back the same way.
          float low = 0.86 * (1.0 - smoothstep(0.0, 0.85, uForce)), h = mix(low, 1.0, position.y), g = position.x * 6.28318;
          float tip = mix(1.0, smoothstep(0.0, 0.4, position.y), smoothstep(0.0, 0.08, low));
          // Narrow at the sea and opening all the way up: seen from far off it is the funnel that tells it from a squall of rain.
          float r = (3.4 + 5.0 * exp(-h * 26.0) + 27.0 * pow(h, 1.25) + 44.0 * pow(h, 4.0)) * tip * (0.55 + 0.45 * uForce);
          r *= 1.0 + 0.07 * sin(g * 3.0 + h * 22.0 - uTime * 5.0);
          vOut = vec3(sin(g), 0.0, cos(g)); vP = vec3(axis(h), 0.0).xzy + vOut * r; vP.y = uFoot.y - 1.5 + h * ${TORNADO.tall.toFixed(1)};
          vAt = vec2(position.x, h); vEnd = h - low;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: /* glsl */ `${LEFT} uniform sampler2D uNoise; uniform float uTime, uForce, uDark, uFlash; uniform vec3 uCloudShade, uHorizon, uAir, uSunDir, uFog; varying vec3 vP, vOut; varying vec2 vAt; varying float vEnd;
        void main() {
          vec3 to = cameraPosition - vP; float far = length(to), h = vAt.y, face = abs(dot(vOut, normalize(vec3(to.x, 0.0, to.z))));
          // Wound round it, faster below than above. Whole turns in the texture, so there is no seam.
          float a = texture2D(uNoise, vec2(vAt.x * 2.0 + h * 2.6 + uTime * 0.42, h * 2.2 - uTime * 0.11)).g, b = texture2D(uNoise, vec2(vAt.x * 5.0 + h * 7.0 + uTime * 0.8, h * 6.0 - uTime * 0.2)).r;
          float n = a * 0.65 + b * 0.35;
          float edge = smoothstep(0.02, 0.7, face + (n - 0.5) * 0.95), top = 1.0 - smoothstep(0.62, 0.97, h + (a - 0.5) * 0.25);
          float alpha = edge * top * (0.62 + 0.6 * smoothstep(0.25, 0.7, n)) * smoothstep(0.0, 0.05, vEnd + 0.03) * min(1.0, uForce * 3.0);
          float side = 0.8 + 0.34 * dot(vOut, normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-4));
          vec3 c = mix(uCloudShade * 0.26, uHorizon * 0.7, 0.5 * exp(-h * 11.0) + 0.3 * smoothstep(0.45, 0.8, n)) * side;
          c += vec3(0.5, 0.56, 0.68) * uFlash * (0.04 + 0.26 * n);
          // Haze takes less of it than of anything else out there. It has to be feared from 400 m.
          c = mix(uFog, c, exp(-far * far * 0.0000009));
          gl_FragColor = vec4(c, min(0.95, alpha) * left(far));
          ${END}
        }`,
    }));
    const quads = (n: number, base: number[], index: number[]): THREE.InstancedBufferGeometry => {
      const q = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4), r = rng(n + 5);
      q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base), 3)); q.setIndex(index);
      for (let i = 0; i < n; i++) at.set([i / n, r(), r(), r()], i * 4);
      q.setAttribute('a', new THREE.InstancedBufferAttribute(at, 4)); q.instanceCount = n;
      return q;
    };
    const skirt = new THREE.Mesh(quads(PUFFS, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `${AXIS} attribute vec4 a; varying vec2 vQ; varying vec3 vK; varying float vFar;
        void main() {
          float k = fract(a.x * 7.0 + uTime * (0.28 + a.w * 0.22)), g = a.y * 6.28318 - uTime * (1.5 + a.z) - k * 2.2, r = mix(5.0, 13.0 + a.z * 9.0, k), w = (2.4 + 5.2 * k) * (0.7 + 0.6 * a.w);
          vec2 m = axis(0.0); vec3 p = vec3(m.x + sin(g) * r, uFoot.y + 0.4 + (1.0 - (1.0 - k) * (1.0 - k)) * (5.0 + 9.0 * a.w), m.y + cos(g) * r);
          vec4 v = viewMatrix * vec4(p, 1.0); vFar = -v.z; float s = a.w * 6.28 + uTime * (a.y - 0.5) * 2.0;
          v.xy += mat2(cos(s), sin(s), -sin(s), cos(s)) * position.xy * w; vQ = position.xy; vK = vec3(k, a.y, a.z);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `${LEFT} uniform sampler2D uNoise; uniform float uForce, uDark, uFlash; uniform vec3 uHorizon, uAir, uFog; varying vec2 vQ; varying vec3 vK; varying float vFar;
        void main() {
          float d = length(vQ), n = texture2D(uNoise, vQ * 0.2 + vK.yz).g;
          float al = smoothstep(1.0, 0.2, d + (n - 0.5) * 1.1) * smoothstep(0.0, 0.12, vK.x) * (1.0 - smoothstep(0.4, 1.0, vK.x)) * 0.6 * smoothstep(0.35, 0.9, uForce) * smoothstep(2.0, 12.0, vFar);
          vec3 c = mix(uHorizon * 0.8, vec3(0.86, 0.92, 0.94) * mix(vec3(1.0), uAir, uDark), 0.45 + n * 0.3) * (0.75 + 0.4 * n) + uFlash * 0.25;
          gl_FragColor = vec4(mix(uFog, c, exp(-vFar * vFar * 0.0000022)), al * left(vFar));
          ${END}
        }`,
    }));
    // Boards: a few always going round, and all of them when a ship has come apart, out and down into the sea about it.
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.boards = new THREE.Mesh(quads(BOARDS, [...box.attributes.position.array], [...box.index!.array]), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `${AXIS} attribute vec4 a; uniform float uBroke; uniform vec3 uFrom; varying float vL, vFar, vCloth;
        void main() {
          vec3 p; float on = 0.0, i = a.x * ${BOARDS}.0;
          if (uBroke < ${RAINS}.0) {
            float t = uBroke - a.w * 0.35, land = 1.6 + a.z * 3.6, k = clamp(t / land, 0.0, 1.0), g = a.y * 6.28318 + k * 0.9, r = mix(2.0, 14.0 + 74.0 * a.w, k);
            p = uFrom + vec3(sin(g) * r, 0.0, cos(g) * r); p.y = mix(uFrom.y, uFoot.y - 1.0, k * k) + 26.0 * k * (1.0 - k) * a.w; on = step(t, land) * step(0.0, t);
          } else {
            float h = 0.02 + 0.1 * a.w + 0.03 * sin(uTime * 0.8 + a.y * 9.0), g = a.y * 6.28318 - uTime * (1.3 + a.z * 0.8), r = 8.0 + 8.0 * a.z; vec2 m = axis(h);
            p = vec3(m.x + sin(g) * r, uFoot.y + h * ${TORNADO.tall.toFixed(1)}, m.y + cos(g) * r); on = step(i, 13.5) * step(0.6, uForce);
          }
          // When she breaks there are whole beams among them, and pieces of her sail.
          float big = step(uBroke, 90.0) * step(i, 13.5); vCloth = step(uBroke, 90.0) * step(13.5, i) * step(i, 25.5);
          vec3 q = position * mix(vec3(0.42, 0.12, 1.4 + 2.4 * a.z) * mix(1.0, 2.6, big), vec3(2.0 + 2.2 * a.z, 0.05, 1.6 + 2.0 * a.y), vCloth) * on; float s = uTime * (2.0 + a.w * 4.0) + a.y * 20.0, e = uTime * (1.0 + a.z * 3.0);
          q.yz = mat2(cos(s), sin(s), -sin(s), cos(s)) * q.yz; q.xz = mat2(cos(e), sin(e), -sin(e), cos(e)) * q.xz;
          vL = 0.55 + 0.45 * a.z; vec4 v = viewMatrix * vec4(p + q, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `${LEFT} uniform vec3 uHorizon, uFog; uniform float uFlash; varying float vL, vFar, vCloth;
        void main() { gl_FragColor = vec4(mix(uShroud.rgb, mix(uFog, mix(vec3(0.34, 0.23, 0.14), vec3(0.62, 0.58, 0.5), vCloth) * vL * (uHorizon * 1.5 + 0.05 + uFlash * 0.6), exp(-vFar * vFar * 0.0000022)), left(vFar)), 1.0);
          ${END}
        }`,
    }));
    for (const [i, o] of [column, skirt, this.boards].entries()) { o.frustumCulled = false; o.renderOrder = i === 2 ? 0 : 6 + i * 0.1; this.group.add(o); }
    this.group.visible = false;
  }

  /** A ship has come apart: a crack, a burst of splinters and dust, and then her pieces come down. */
  receive(m: { t: number; x: number; y: number; z: number }, eye: THREE.Vector3, fx: BattleFx, audio: Audio): void {
    this.broke = m.t; this.u.uFrom.value.set(m.x, m.y + 2, m.z);
    const R = Math.random, far = eye.distanceTo(this.u.uFrom.value);
    for (let k = 0; k < 34; k++) { const g = k * 2.4, out = 5 + R() * 13; fx.puffAt(m.x + (R() - 0.5) * 6, m.y + 2 + R() * 4, m.z + (R() - 0.5) * 6, Math.sin(g) * out, (R() - 0.35) * 12, Math.cos(g) * out, 1.2 + R() * 1.6, 1 + R() * 1.3, k % 3 ? 0 : -0.4, 0.75); }
    audio.crash(far * 0.5); audio.crash(far * 0.8); audio.boom(far * 0.6);
  }

  /** Gives how hard it shakes the view, 0 to 1. */
  update(t: number, w: Tornado | undefined, eye: THREE.Vector3, sea: Sea, audio: Audio): number {
    const force = tornadoForce(w, t), rains = t - this.broke < RAINS && t >= this.broke;
    this.group.visible = force > 0 || rains;
    if (!this.group.visible) { audio.howl(0, 0); return 0; }
    this.u.uForce.value = force; this.u.uBroke.value = rains ? t - this.broke : 99;
    if (force <= 0) { this.u.uFoot.value.y = 0; audio.howl(0, 0); return 0; }
    const { x, z } = tornadoAt(w!, t, this.p), far = Math.hypot(eye.x - x, eye.z - z);
    this.u.uFoot.value.set(x, sea.height(x, z) + 1, z);
    // Heard long before it is near: a low roar first, and the wail on top of it close by.
    audio.howl(force * clamp(1 - far / 480, 0, 1) ** 1.3, force * clamp(1 - far / 130, 0, 1));
    return force * clamp(1 - far / 60, 0, 1) * 0.22;
  }
}
