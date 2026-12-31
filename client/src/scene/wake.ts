import * as THREE from 'three';
import { ROCKS, hullHalfWidth, type ShipDef } from '@dreadmates/shared';
import type { Env } from './env.ts';

export const WAKE_SIZE = 220;
const TEXELS = 512, PUCKS = 640;

/**
 * Foam map: a square of sea around the camera that remembers where foam was made and lets it spread
 * and fade. The ship churns foam into it, so the wake bends by itself when the ship turns.
 */
export class Wake {
  readonly u = { uWake: { value: null as THREE.Texture | null }, uWakeOrigin: { value: new THREE.Vector2() } };
  private targets: THREE.WebGLRenderTarget[];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private fadeScene = new THREE.Scene();
  private puckScene = new THREE.Scene();
  private fade: THREE.ShaderMaterial;
  private pos = new Float32Array(PUCKS * 4);
  private vel = new Float32Array(PUCKS * 4); // vx, vz, life, growth
  private head = 0;
  private emit = [0, 0, 0];
  private rockTimer = 0;
  private attr: THREE.BufferAttribute;
  private origin = new THREE.Vector2(NaN, NaN);

  private def: ShipDef;

  constructor(env: Env, def: ShipDef) {
    this.def = def;
    this.targets = [0, 1].map(() => new THREE.WebGLRenderTarget(TEXELS, TEXELS, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }));
    this.fade = new THREE.ShaderMaterial({
      uniforms: { uPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uDt: { value: 0 }, uNoise: env.u.uNoise, uAt: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uPrev, uNoise; uniform vec2 uShift, uAt; uniform float uDt; varying vec2 vUv;
        void main() {
          vec2 p = vUv + uShift, e = vec2(1.0 / ${TEXELS}.0, 0.0);
          // A slow drift from the noise makes the foam curdle instead of blurring evenly.
          vec2 n = texture2D(uNoise, (uAt + (vUv - 0.5) * ${WAKE_SIZE}.0) * 0.045).ga - 0.5;
          p += n * uDt * 0.0045;
          float c = texture2D(uPrev, p).r;
          float blur = (texture2D(uPrev, p + e).r + texture2D(uPrev, p - e).r + texture2D(uPrev, p + e.yx).r + texture2D(uPrev, p - e.yx).r) * 0.25;
          float v = mix(c, blur, min(1.0, uDt * 2.4));
          v = max(0.0, v * exp(-uDt * 0.17) - uDt * 0.012);
          vec2 b = step(vec2(0.004), p) * step(p, vec2(0.996));
          gl_FragColor = vec4(v * b.x * b.y);
        }`,
    });
    this.fadeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fade));
    const g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 4);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUCKS * 3), 3));
    g.setAttribute('puck', this.attr);
    const m = new THREE.ShaderMaterial({
      uniforms: { uWakeOrigin: this.u.uWakeOrigin }, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `attribute vec4 puck; uniform vec2 uWakeOrigin; varying float vA;
        void main() { vA = puck.w; vec2 p = (puck.xy - uWakeOrigin) / ${(WAKE_SIZE / 2).toFixed(1)};
          gl_Position = vec4(p, 0.0, 1.0); gl_PointSize = puck.w > 0.0 ? puck.z * ${(TEXELS / WAKE_SIZE).toFixed(3)} * 2.0 : 0.0; }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vA * (1.0 - d * d)); }',
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    this.puckScene.add(pts);
  }

  /** Drop a patch of foam that drifts and dies. */
  puck(x: number, z: number, vx: number, vz: number, size: number, strength: number, life: number): void {
    const i = this.head * 4;
    this.head = (this.head + 1) % PUCKS;
    this.pos[i] = x; this.pos[i + 1] = z; this.pos[i + 2] = size; this.pos[i + 3] = strength;
    this.vel[i] = vx; this.vel[i + 1] = vz; this.vel[i + 2] = life; this.vel[i + 3] = strength / life;
  }

  /** `who` is 0 for our ship, and 1 and 2 for the raiders. */
  ship(x: number, z: number, heading: number, way: number, dt: number, d = this.def, who = 0): void {
    const speed = Math.max(0, way);
    const sin = Math.sin(heading), cos = Math.cos(heading), k = Math.min(1, speed / 8), f = d.beam / 3.7, bow = d.bow - 4 * f;
    this.emit[who] += dt * Math.min(30, speed * 3.4);
    while (this.emit[who] > 1) {
      this.emit[who] -= 1;
      const j = Math.random() - 0.5;
      const put = (lx: number, lz: number, out: number, size: number, a: number, life: number) => {
        const v = out * speed;
        this.puck(x + cos * lx + sin * lz, z - sin * lx + cos * lz, cos * v + sin * speed * 0.1, -sin * v + cos * speed * 0.1, size, a, life);
      };
      put(j * 2.4 * f, d.stern - 0.6, j * 0.12, (1.9 + Math.random()) * f, 0.5 + k * 0.4, 0.7 * f);
      // Bow wave: foam thrown outward on both sides, which draws the V.
      for (const s of [1, -1]) {
        put(s * (hullHalfWidth(d, bow) * 0.72 + 0.3), bow, s * 0.36, (1.25 + Math.random() * 0.6) * Math.sqrt(f), (0.6 + 0.5 * k) * Math.sqrt(f), 4.2 * f);
        if (Math.random() < 0.35) put(s * (hullHalfWidth(d, 0) * 0.8 + 0.4), d.bow * 0.4 + Math.random() * (d.stern * 0.75 - d.bow * 0.4), s * 0.07, 0.9, 0.55 * k, 1.1);
      }
    }
  }

  /** Start building its two shaders, so that the first wake does not halt for them. */
  ask(r: THREE.WebGLRenderer): void {
    r.setRenderTarget(this.targets[0]);
    r.compile(this.fadeScene, this.cam); r.compile(this.puckScene, this.cam);
    r.setRenderTarget(null);
  }

  render(r: THREE.WebGLRenderer, cx: number, cz: number, dt: number): void {
    const cell = WAKE_SIZE / TEXELS, ox = Math.round(cx / cell) * cell, oz = Math.round(cz / cell) * cell;
    if (Number.isNaN(this.origin.x)) this.origin.set(ox, oz);
    const f = this.fade.uniforms;
    f.uShift.value.set((ox - this.origin.x) / WAKE_SIZE, (oz - this.origin.y) / WAKE_SIZE);
    f.uAt.value.set(ox, oz);
    f.uDt.value = dt;
    this.origin.set(ox, oz);
    this.u.uWakeOrigin.value.copy(this.origin);

    this.rockTimer -= dt;
    if (this.rockTimer < 0) {
      this.rockTimer = 0.12;
      for (const k of ROCKS) if (Math.abs(k.x - cx) < WAKE_SIZE / 2 && Math.abs(k.z - cz) < WAKE_SIZE / 2) {
        for (let n = 0; n < 3; n++) { const a = Math.random() * 6.283; this.puck(k.x + Math.cos(a) * k.r * 0.98, k.z + Math.sin(a) * k.r * 0.98, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.6 + Math.random() * 1.6, 0.6, 1.5); }
      }
    }
    for (let i = 0; i < PUCKS * 4; i += 4) {
      if (this.pos[i + 3] <= 0) continue;
      this.pos[i] += this.vel[i] * dt; this.pos[i + 1] += this.vel[i + 1] * dt;
      this.pos[i + 2] += dt * 0.35;
      this.pos[i + 3] = Math.max(0, this.pos[i + 3] - this.vel[i + 3] * dt);
    }
    this.attr.needsUpdate = true;

    const [from, to] = this.targets;
    f.uPrev.value = from.texture;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(to);
    r.render(this.fadeScene, this.cam);
    r.render(this.puckScene, this.cam);
    r.setRenderTarget(null);
    r.autoClear = auto;
    this.targets = [to, from];
    this.u.uWake.value = to.texture;
  }
}
