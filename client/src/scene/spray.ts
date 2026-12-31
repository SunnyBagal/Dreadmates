import * as THREE from 'three';
import type { Env } from './env.ts';

const COUNT = 700, RAIN = 2600;

/** Pooled droplets, and rain that lives entirely in the vertex shader. Two draw calls, nothing created while playing. */
export class Spray {
  readonly group = new THREE.Group();
  private p = new Float32Array(COUNT * 4);
  private v = new Float32Array(COUNT * 4);
  private head = 0;
  private attr: THREE.BufferAttribute;
  private rain: THREE.LineSegments;
  private live = 0;

  constructor(env: Env) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    this.attr = new THREE.BufferAttribute(this.p, 4);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('drop', this.attr);
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...env.u, uScale: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 drop; varying float vA;
        void main() { vec4 m = viewMatrix * vec4(drop.xyz, 1.0); vA = min(1.0, drop.w * 1.6); gl_Position = projectionMatrix * m;
          gl_PointSize = drop.w <= 0.0 ? 0.0 : clamp((0.16 + (1.0 - vA) * 0.4) * 900.0 / -m.z, 1.0, 90.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uSun, uHorizon, uAir; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vA <= 0.0) discard;
          gl_FragColor = vec4(mix(vec3(0.85, 0.93, 0.95) * uAir, uSun, 0.35) * (0.35 + 0.65 * uHorizon), (1.0 - d * d) * vA * 0.62);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 8;

    const rg = new THREE.BufferGeometry(), seed = new Float32Array(RAIN * 6);
    for (let i = 0; i < RAIN; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      seed.set([x, y, z, x, y, z], i * 6);
    }
    rg.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    rg.setAttribute('tip', new THREE.BufferAttribute(Float32Array.from({ length: RAIN * 2 }, (_, i) => i % 2), 1));
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
      uniforms: env.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute float tip; uniform float uTime, uStorm; uniform vec2 uWind; uniform sampler2D uNoise; varying float vA;
        void main() {
          vec3 box = vec3(34.0, 22.0, 34.0), fall = vec3(uWind.x * 9.0, -24.0, uWind.y * 9.0);
          vec3 p = position * box + fall * uTime * (0.85 + position.x * 0.3);
          p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
          p -= fall * tip * 0.028;
          // It comes in sheets that sweep by on the wind.
          float sheet = textureLod(uNoise, (p.xz - uWind * uTime * 13.0) * 0.011, 0.0).g;
          vA = smoothstep(0.35, 0.95, uStorm) * (1.0 - tip) * step(position.z, smoothstep(0.3, 0.9, uStorm)) * (0.45 + 1.1 * smoothstep(0.35, 0.62, sheet));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'varying float vA; uniform vec3 uAir; uniform float uFlash, uDark; void main() { gl_FragColor = vec4(vec3(0.72, 0.82, 0.86) * mix(vec3(1.0), uAir + uFlash * 0.6, uDark), vA * 0.34); }',
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 9;
    this.group.add(pts, this.rain);
  }

  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number): void {
    const i = this.head * 4;
    this.head = (this.head + 1) % COUNT;
    this.p[i] = x; this.p[i + 1] = y; this.p[i + 2] = z; this.p[i + 3] = life;
    this.v[i] = vx; this.v[i + 1] = vy; this.v[i + 2] = vz;
    this.live = 3;
  }
  splash(x: number, y: number, z: number, power: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = Math.random() * power;
      this.drop(x + Math.cos(a) * 0.4, y, z + Math.sin(a) * 0.4, Math.cos(a) * s * 0.55, power * (0.5 + Math.random() * 0.8), Math.sin(a) * s * 0.55, 0.5 + Math.random() * 0.7);
    }
  }
  update(dt: number, storm: number): void {
    this.rain.visible = storm > 0.3;
    if (this.live <= 0) return;
    this.live -= dt;
    for (let i = 0; i < COUNT * 4; i += 4) {
      if (this.p[i + 3] <= 0) continue;
      this.v[i + 1] -= 11 * dt;
      this.p[i] += this.v[i] * dt; this.p[i + 1] += this.v[i + 1] * dt; this.p[i + 2] += this.v[i + 2] * dt;
      this.p[i + 3] -= dt;
    }
    this.attr.needsUpdate = true;
  }
}
