import * as THREE from 'three';
import { smoothstep, windDirection } from '@dreadmates/shared';
import { noiseTexture, rippleNormals } from './textures.ts';
import { DEPTHS_GLSL } from './water.ts';

const c = (hex: number) => new THREE.Color(hex);
const PALETTE = {
  zenith: [c(0x1464b8), c(0x1d2c3b)], horizon: [c(0xffb35c), c(0x6b7f86)], sun: [c(0xffcf86), c(0xb9c8cb)],
  deep: [c(0x065078), c(0x0c3541)], shallow: [c(0x12bfae), c(0x3a9a8e)], cloud: [c(0xffe6c0), c(0x5d6e78)], cloudShade: [c(0xc9857a), c(0x202d38)],
} as const;
type Key = keyof typeof PALETTE;

/** Weather and light. Every shader shares these uniform objects, so sky, sea and fog always agree. */
export class Env {
  readonly u = {
    uTime: { value: 0 }, uStorm: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.78, 0.27, 0.57).normalize() },
    uZenith: { value: c(0) }, uHorizon: { value: c(0) }, uSun: { value: c(0) }, uDeep: { value: c(0) },
    uShallow: { value: c(0) }, uCloud: { value: c(0) }, uCloudShade: { value: c(0) },
    uNoise: { value: noiseTexture() }, uRipple: { value: rippleNormals() },
    uWind: { value: new THREE.Vector2() }, uFlash: { value: 0 },
    /** Sea level near the ship, and whether the camera is under water. */
    uSeaY: { value: 0 }, uUnder: { value: 0 },
  };
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  readonly fog = new THREE.FogExp2(0xffffff, 0.001);
  private static keys = Object.keys(PALETTE) as Key[];
  private static slot: Record<Key, 'uZenith' | 'uHorizon' | 'uSun' | 'uDeep' | 'uShallow' | 'uCloud' | 'uCloudShade'> = {
    zenith: 'uZenith', horizon: 'uHorizon', sun: 'uSun', deep: 'uDeep', shallow: 'uShallow', cloud: 'uCloud', cloudShade: 'uCloudShade',
  };

  constructor(scene: THREE.Scene) {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const cam = s.shadow.camera;
    cam.left = -17; cam.right = 17; cam.top = 19; cam.bottom = -15; cam.near = 5; cam.far = 95;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.07;
    s.shadow.radius = 3;
    scene.add(s, s.target, this.fill);
    scene.fog = this.fog;
    this.update(0, 0);
  }

  update(t: number, storm: number): void {
    const u = this.u, k = smoothstep(0.05, 0.85, storm);
    u.uTime.value = t % 3600;
    u.uStorm.value = storm;
    for (const key of Env.keys) u[Env.slot[key]].value.lerpColors(PALETTE[key][0], PALETTE[key][1], k);
    const w = windDirection(t);
    u.uWind.value.set(Math.sin(w), Math.cos(w));
    this.sun.color.copy(u.uSun.value);
    this.sun.intensity = 4.6 - k * 2.7;
    this.fill.color.copy(u.uZenith.value).lerp(u.uHorizon.value, 0.45);
    this.fill.groundColor.copy(u.uDeep.value).lerp(u.uHorizon.value, 0.35);
    this.fill.intensity = 2.9 + k * 2.6;
    this.fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.25);
    this.fog.density = 0.0011 + k * 0.0032;
  }
  /** How far off the haze hides everything, in metres. What lies beyond need not be drawn. */
  get sight(): number { return 2 / this.fog.density; }
  /** Keep the shadow area over whatever the player is standing on. */
  follow(p: THREE.Vector3): void {
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).addScaledVector(this.u.uSunDir.value, 50);
  }
}

/** Sky colour in a direction, without clouds. Used by the dome, the sea's reflection and the haze. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uHorizon, uSun, uSunDir, uCloud, uCloudShade;
uniform float uStorm, uTime, uFlash;
uniform vec2 uWind;
uniform sampler2D uNoise;
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  float clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
  // Three painted bands: gold, a pale sea green, then blue.
  vec3 band = mix(mix(uHorizon, uZenith, 0.4), vec3(0.42, 0.74, 0.78), clear);
  vec3 c = mix(uHorizon, band, smoothstep(0.0, mix(0.3, 0.2, clear), h));
  c = mix(c, uZenith, smoothstep(0.08, mix(0.8, 0.62, clear), h));
  // Away from the sun the horizon turns rosy and cooler.
  c = mix(c, vec3(0.93, 0.50, 0.42), clear * exp(-h * 9.0) * 0.6 * smoothstep(0.5, -0.8, dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz))));
  c += uSun * (pow(s, 6.0) * 0.2 + pow(s, 48.0) * 0.5 + pow(s, 400.0) * 0.9) * (0.12 + 0.88 * clear);
  return c;
}`;

export function createSky(env: Env): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    uniforms: env.u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      uniform vec3 uDeep, uShallow;
      ${DEPTHS_GLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
        float s = max(dot(d, uSunDir), 0.0);
        // Below the horizon is the deep water you see down through the surface.
        if (d.y < 0.0) c = mix(c, depths(60.0), smoothstep(-0.004, -0.03, d.y));
        else {
          // Two sheets of brushed cloud, lit from the sun's side.
          vec2 p = d.xz / (d.y + 0.16);
          vec2 drift = uWind * uTime * 0.0016;
          vec2 q = p * 0.085 + drift;
          float warp = texture2D(uNoise, q * 0.7).a;
          float n = texture2D(uNoise, q + warp * 0.13).g * 0.72 + texture2D(uNoise, q * 3.1 + warp * 0.3).g * 0.28;
          vec2 toSun = normalize(uSunDir.xz) * 0.028;
          float n2 = texture2D(uNoise, q + toSun + warp * 0.13).g * 0.72 + texture2D(uNoise, (q + toSun) * 3.1 + warp * 0.3).g * 0.28;
          float cover = mix(0.545, 0.30, smoothstep(0.0, 0.8, uStorm));
          n += (texture2D(uNoise, q * 7.3 + warp * 0.5).b - 0.5) * 0.075;
          float a = smoothstep(cover, cover + mix(0.075, 0.24, uStorm), n);
          float lit = clamp(mix(0.6, 0.42, uStorm) + (n - n2) * 6.5 - max(0.0, n - cover - 0.12) * 1.1, 0.0, 1.0);
          vec3 cc = mix(uCloudShade, uCloud, lit);
          cc += uSun * pow(s, 10.0) * 0.55 * (1.0 - a * 0.5) * clear;
          cc += vec3(0.75, 0.85, 1.0) * uFlash * n * 1.6;
          c = mix(c, cc, a * smoothstep(0.015, 0.16, d.y) * 0.94);
          c += uSun * smoothstep(0.99915, 0.9994, s) * 5.0 * (1.0 - a * 0.85) * clear;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
