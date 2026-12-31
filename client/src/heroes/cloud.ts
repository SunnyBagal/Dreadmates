import * as THREE from 'three';
import type { Vec3 } from '@dreadmates/shared';
import type { Env } from '../scene/env.ts';
import { CLOSES, hides, type Veil } from './veiled.ts';

/**
 * One great soft shape of smoke or fog, billowing slowly. From outside it is a skin that nothing shows through. From inside it is a veil before the eye, thicker the further
 * one looks through it. Whichever it is, it is one draw call, however big.
 */
const VERTEX = /* glsl */ `
uniform vec3 uAt, uSize; uniform float uInside, uTime, uLump; varying vec3 vDir, vPos; varying float vHeap;
void main() {
  vDir = normalize(position); vHeap = 0.5;
  // Seen from inside it only carries the picture, so it goes with the eye.
  if (uInside > 0.5) { vPos = cameraPosition + position; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); return; }
  // Billows: rounded heaps with creases between them, that swell and sink.
  vec3 p = vDir * uLump; float t = uTime * 0.35;
  float a = abs(sin(p.x * 1.7 + sin(p.z * 1.3 + t) + t * 0.4)) * abs(sin(p.z * 1.9 - t * 0.5 + sin(p.y * 1.6))), b = abs(sin(p.x * 3.7 - t * 0.6 + p.y * 2.0)) * abs(sin(p.z * 3.3 + t * 0.7 + p.y * 2.9));
  vHeap = a * 0.65 + b * 0.35;
  vPos = uAt + vDir * uSize * (0.84 + 0.15 * a + 0.09 * b + 0.03 * sin(p.x * 7.1 + t) * sin(p.y * 6.3 - t) * sin(p.z * 6.7));
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 uAt, uSize, uTint, uSunDir, uCloud, uCloudShade, uHorizon, uAir, uGlowAt; uniform vec4 uShroud; uniform float uInside, uTime, uThick, uSoot, uVeil, uGlow, uDark; uniform sampler2D uNoise; varying vec3 vDir, vPos; varying float vHeap;
void main() {
  vec3 v = normalize(vPos - cameraPosition), n = normalize(vDir / uSize); float alpha, lit;
  float size = min(uSize.x, uSize.y);
  // How near this look goes by the last gun that fired.
  vec3 to = uGlowAt - cameraPosition; float by = length(to - v * max(dot(to, v), 0.0)), glow = uGlow * exp(-by * by * 0.018);
  if (uInside > 0.5) {
    // As far as the edge of it, or down to the water.
    vec3 o = (cameraPosition - uAt) / uSize, d = v / uSize; float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0;
    float far = c < 0.0 ? (-b + sqrt(b * b - a * c)) / a : 0.0; if (v.y < -0.01) far = min(far, max(0.0, cameraPosition.y - uAt.y) / -v.y + size * 0.1);
    vec2 q = vec2(atan(v.x, v.z) * 0.32, v.y * 0.7);
    float m = texture2D(uNoise, q + vec2(uTime * 0.008, -uTime * 0.005)).g * 0.6 + texture2D(uNoise, q * 2.3 - vec2(uTime * 0.013, 0.0)).a * 0.4;
    lit = 0.45 + 0.4 * v.y + (m - 0.5) * 0.9;
    alpha = uVeil * (1.0 - exp(-far / size * ${CLOSES.toFixed(1)})) * (0.72 + 0.9 * (m - 0.35)) * uThick;
  } else {
    // Laid on from three sides, so that it is nowhere drawn out.
    vec3 w = abs(n); w /= w.x + w.y + w.z; vec3 p = vDir * uSize / size * 0.42; float t = uTime * 0.01;
    float m = texture2D(uNoise, p.zy + t).g * w.x + texture2D(uNoise, p.xz - t).g * w.y + texture2D(uNoise, p.xy + vec2(t, -t)).g * w.z;
    float f = texture2D(uNoise, p.zy * 3.1 - t).a * w.x + texture2D(uNoise, p.xz * 3.1 + t).a * w.y + texture2D(uNoise, p.xy * 3.1 + t).a * w.z;
    float face = -dot(n, v);
    // The tops of the heaps catch the light, and it is dim down in the creases and near the sea.
    lit = 0.16 + 0.32 * dot(n, uSunDir) + 0.22 * n.y + 0.5 * smoothstep(-0.1, 0.6, vHeap) + (m - 0.5) * 1.3 + (f - 0.5) * 0.8;
    // Frayed at the rim, and gone where it would touch the eye.
    alpha = smoothstep(0.02, mix(0.5, 0.34, uSoot), face + (m - 0.5) * 1.1 + (f - 0.5) * 0.8) * smoothstep(0.0, size * 0.35, length(vPos - cameraPosition)) * uThick;
  }
  lit = clamp(lit, 0.0, 1.0);
  // The colour it has about the eye as well, darker in the creases and paler where the light falls on it.
  vec3 fog = uShroud.rgb * mix(0.45, 1.45, lit) * uTint, soot = mix(vec3(0.018, 0.017, 0.022), vec3(0.17, 0.165, 0.185), lit) * mix(vec3(1.0), uAir, uDark);
  vec3 c = mix(fog, soot, uSoot) + vec3(2.6, 1.15, 0.32) * glow;
  gl_FragColor = vec4(c, clamp(alpha + glow * 0.3 * uThick, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Cloud {
  readonly group = new THREE.Group();
  private out: THREE.Mesh; private veil: THREE.Mesh;
  private own: { uAt: { value: THREE.Vector3 }; uSize: { value: THREE.Vector3 }; uTint: { value: THREE.Color }; uThick: { value: number }; uSoot: { value: number }; uVeil: { value: number }; uLump: { value: number }; uGlow: { value: number }; uGlowAt: { value: THREE.Vector3 } };
  private under: { value: number };
  private now: Veil = { x: 0, y: 0, z: 0, wide: 1, high: 1, thick: 0, veil: 0 };

  /** `soot` is 1 for black smoke and 0 for fog, `veil` how much it hides from somebody inside, and `lump` how many heaps it has. */
  constructor(env: Env, soot: number, veil: number, lump: number) {
    this.under = env.u.uUnder; this.now.veil = veil;
    this.own = { uAt: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uThick: { value: 0 }, uSoot: { value: soot }, uVeil: { value: veil }, uLump: { value: lump }, uGlow: { value: 0 }, uGlowAt: { value: new THREE.Vector3() } };
    const make = (g: THREE.BufferGeometry, inside: number): THREE.Mesh => {
      const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...env.u, ...this.own, uInside: { value: inside } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: !inside, side: inside ? THREE.BackSide : THREE.FrontSide, fog: false }));
      // Over the sea, and over every spray and lamp that is in it.
      o.renderOrder = 10; o.frustumCulled = false; o.visible = false; o.matrixAutoUpdate = false; this.group.add(o); return o;
    };
    this.out = make(new THREE.IcosahedronGeometry(1, 20), 0); this.veil = make(new THREE.IcosahedronGeometry(0.6, 2), 1);
  }
  /** `x y z` is its middle, `wide` and `high` from there to its edge, and `thick` 0 to 1. Says how far the eye is inside, 0 to 1. */
  show(eye: Vec3, x: number, y: number, z: number, wide: number, high: number, thick: number): number {
    const { own } = this, far = Math.hypot((eye.x - x) / wide, (eye.y - y) / high, (eye.z - z) / wide), on = thick > 0.004 && this.under.value < 0.5;
    own.uAt.value.set(x, y, z); own.uSize.value.set(wide, high, wide); own.uThick.value = thick;
    Object.assign(this.now, { x, y, z, wide, high, thick: on ? thick : 0 });
    this.out.visible = on && far > 0.8; this.veil.visible = on && far < 1;
    return on ? Math.max(0, Math.min(1, (1.05 - far) * 4)) : 0;
  }
  /** A gun has gone off in it, so bright now. */
  glow(x: number, y: number, z: number, bright: number): void { this.own.uGlowAt.value.set(x, y, z); this.own.uGlow.value = bright; }
  /** How much of whoever is there it hides from this eye, 0 to 1. */
  hides(eye: Vec3, at: Vec3): number { return hides(this.now, eye, at); }
  hide(): void { this.now.thick = 0; this.out.visible = this.veil.visible = false; }
}
