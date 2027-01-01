import * as THREE from 'three';
import { hourAt, lerp, smoothstep, windDirection } from '@dreadmates/shared';
import { Hours, film } from './hours.ts';
import { GREAT } from '../heroes/veiled.ts';
import { noiseTexture, rippleNormals } from './textures.ts';
import { DEPTHS_GLSL } from './water.ts';

/** Must match the renderer's. */
export const EXPOSURE = 0.92;
/** How bright the great fog is beside a cloud in the sky. */
const GLOOM = 0.3;
/** Moonlight and starlight from everywhere at once: enough to walk your own deck by. */
const STARLIGHT = new THREE.Color().setRGB(0.22, 0.36, 0.72), DECKLIGHT = new THREE.Color().setRGB(0.12, 0.17, 0.3);
/** Lantern light, as painted on whatever stands near one. */
const WARM = new THREE.Color().setRGB(1, 0.5, 0.17);
/** How many lights the sea reflects at once. */
export const SEA_LAMPS = 4;

/** How high the still point of the night sky stands over true north, in degrees, and how far the stars go round it in an hour of the game. */
export const POLE = 46;
const WHEELING = 9;
const pole = new THREE.Vector3(0, Math.sin(POLE * Math.PI / 180), Math.cos(POLE * Math.PI / 180)), turning = new THREE.Matrix4();

/** Weather and light. Every shader shares these uniform objects, so sky, sea and fog always agree. */
export class Env {
  readonly hours = new Hours();
  readonly u = {
    uTime: { value: 0 }, uStorm: { value: 0 },
    /** Where the light comes from: the sun by day, the moon by night. */
    uSunDir: { value: new THREE.Vector3(0.78, 0.27, 0.57).normalize() },
    uZenith: { value: this.hours.tint.zenith }, uHorizon: { value: this.hours.tint.horizon }, uBand: { value: this.hours.tint.band }, uSun: { value: new THREE.Color() }, uDeep: { value: this.hours.tint.deep },
    uShallow: { value: this.hours.tint.shallow }, uCloud: { value: this.hours.tint.cloud }, uCloudShade: { value: this.hours.tint.cloudShade },
    /** How white things look: 1 by day, a dim blue at night. */
    uAir: { value: this.hours.tint.air },
    /** How strongly sun or moon shines, how rosy the sky is away from it, and how dark it is. */
    uLit: { value: 1 }, uRose: { value: 1 }, uDark: { value: 0 },
    /** Colour of painted lantern light. Black by day. */
    uLamplight: { value: new THREE.Color(0) },
    /** The lights nearest to you, for the sea to mirror: place and strength. */
    uLamps: { value: Array.from({ length: SEA_LAMPS }, () => new THREE.Vector4()) },
    /** How far below level the sky's own haze must reach, where the sea is not drawn out to the horizon. */
    uDip: { value: 0.004 },
    /** The great fog about the eye: its colour, and 0 to 1 how much of it stands there. */
    uShroud: { value: new THREE.Vector4() },
    uNoise: { value: noiseTexture() }, uRipple: { value: rippleNormals() },
    /** Turns the stars from where they stand at one in the morning to where they are now. */
    uTurn: { value: new THREE.Matrix3() },
    uWind: { value: new THREE.Vector2() }, uFlash: { value: 0 },
    /** The bank of cloud a storm is seen by: which way it lies, and how much of the sky it has taken. And which way the last bolt fell, and how bright it still is. */
    uFront: { value: new THREE.Vector3(0, 1, 0) }, uBolt: { value: new THREE.Vector3(0, 1, 0) },
    /** Sea level near the ship, and whether the camera is under water. */
    uSeaY: { value: 0 }, uUnder: { value: 0 },
    /** For looking about under water: how deep the eye is, the way sunlight falls there once the surface has bent it, its colour, and how murky it is (1 is a clear day). */
    uEyeDeep: { value: 0 }, uSunIn: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() }, uMurk: { value: 1 },
  };
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  readonly fog = new THREE.FogExp2(0xffffff, 0.001);
  private night = new THREE.Color();
  private beat = 0; private riding = false; private fresh = false;
  private then = new THREE.Matrix4(); private cast = new THREE.Matrix4(); private back = new THREE.Matrix4();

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

  /** How dark it is, 0 to 1. */
  get dark(): number { return this.hours.dark; }

  /** `when` is the moment the sky shows, if that is another than the one the sea and the wind are at. */
  update(t: number, storm: number, when = t): void {
    const u = this.u, k = smoothstep(0.05, 0.85, storm), h = this.hours;
    const hour = hourAt(when);
    h.set(hour, storm);
    // East to west about the pole. It starts over at noon, when nobody can see, so every night has the same sky.
    u.uTurn.value.setFromMatrix4(turning.makeRotationAxis(pole, -((hour < 12 ? hour + 24 : hour) - 25) * WHEELING * Math.PI / 180));
    const dark = h.dark, flash = u.uFlash.value;
    u.uTime.value = t % 3600;
    u.uStorm.value = storm;
    u.uSunDir.value.copy(h.light);
    u.uSun.value.copy(h.tint.sun).multiplyScalar(h.lit);
    u.uLit.value = h.lit; u.uRose.value = h.rose; u.uDark.value = dark;
    // Flames are never quite still.
    u.uLamplight.value.copy(WARM).multiplyScalar(smoothstep(0.25, 0.8, dark) * 1.25 * (0.94 + 0.04 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.1)));
    const w = windDirection(t);
    u.uWind.value.set(Math.sin(w), Math.cos(w));
    this.sun.color.copy(h.tint.sun);
    this.sun.intensity = (4.6 - k * 2.7) * h.lit * lerp(1, 0.62, dark);
    this.fill.color.copy(u.uZenith.value).lerp(u.uHorizon.value, 0.45).lerp(STARLIGHT, dark);
    this.fill.groundColor.copy(u.uDeep.value).lerp(u.uHorizon.value, 0.35).lerp(DECKLIGHT, dark);
    // Lightning lights the whole deck for a blink.
    this.fill.intensity = lerp(2.9 + k * 2.6, 0.5 + k * 0.1, dark) + flash * lerp(2.4, 4.6, dark);
    this.fog.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.25);
    if (dark > 0) this.fog.color.lerp(film(this.night.copy(u.uHorizon.value).lerp(u.uBand.value, 0.25).addScalar(flash * 0.05), EXPOSURE), dark);
    this.fog.density = this.haze;
    // Dark, and as grey as it is cold. Things, sea and sky all go into the one colour.
    const g = this.gloom.copy(u.uCloudShade.value).lerp(u.uCloud.value, 0.45), grey = (g.r + g.g + g.b) / 3 * GLOOM + 0.007 * dark;
    g.setRGB(grey * 0.93, grey, grey * 1.1);
    u.uShroud.value.set(g.r, g.g, g.b, this.shroud);
    if (this.shroud > 0) this.fog.color.lerp(film(g, EXPOSURE), this.shroud);
    // With neither sun nor moon there are no shadows to draw. The strength fades first, so none is ever seen to go.
    this.sun.shadow.intensity = smoothstep(0.02, 0.25, h.lit) * (1 - k * dark);
  }
  private under = new THREE.Color(); private gloom = new THREE.Color();
  /** How much of the great fog stands about the eye, 0 to 1. Whoever draws the fog says so, for the next frame. */
  shroud = 0;
  /** How thick the haze is where we are. In the great fog a ship at 45 metres is a shape, and at 70 there is nothing. */
  get haze(): number { return lerp(this.hours.haze, GREAT.haze, this.shroud); }
  /** How much of that is the great fog's, and not the day's. */
  get mist(): number { return Math.max(0, this.haze - this.hours.haze); }
  /** The eye is under water, this deep. Sets what `drown` in water.ts reads, and the plain fog of whatever is not drawn through it, to match. */
  dive(deep: number): void {
    const u = this.u, d = u.uSunDir.value, k = smoothstep(0.1, 0.8, u.uStorm.value), side = 0.75;
    u.uEyeDeep.value = Math.max(0, deep); u.uShroud.value.w = 0;
    u.uSunIn.value.set(d.x * side, Math.sqrt(Math.max(0.05, 1 - side * side * (d.x * d.x + d.z * d.z))), d.z * side).normalize();
    // A low sun mostly glances off, but less light must not mean none: evenings are when people play.
    u.uGlow.value.copy(u.uSun.value).multiplyScalar((0.45 + 0.55 * smoothstep(0.05, 0.6, d.y)) * (1 - k * 0.85) * lerp(1, 0.3, this.dark));
    u.uMurk.value = 1 + k * 0.7 + this.dark * 0.5;
    const f = this.under.copy(u.uShallow.value).multiplyScalar(0.5).lerp(this.night.copy(u.uDeep.value).multiplyScalar(0.8), 1 - Math.exp(-deep * 0.065));
    f.r *= Math.exp(-deep * 0.07); f.g *= Math.exp(-deep * 0.038); f.b *= Math.exp(-deep * 0.026);
    this.fog.color.copy(film(f, EXPOSURE));
    this.fog.density = 0.032 * u.uMurk.value;
  }
  /** How far a diver sees before the water has swallowed everything, in metres. */
  get murkSight(): number { return 62 / this.u.uMurk.value; }
  /** How far off the haze hides everything, in metres. What lies beyond need not be drawn. */
  get sight(): number { return 2.05 / this.haze; }
  /**
   * Keep the shadow area over whatever the player is standing on. On a slow machine shadows are drawn afresh only every
   * so many frames (`every`). In between the old ones are carried along with the ship they fall on, or they would slip across her deck.
   */
  follow(p: THREE.Vector3, ship?: THREE.Matrix4, every = 1): void {
    const s = this.sun.shadow, wanted = s.intensity > 0.001;
    s.autoUpdate = wanted && every <= 1;
    if (wanted && every > 1) {
      if (this.beat++ % every === 0) { s.needsUpdate = true; this.riding = ship !== undefined; if (ship) this.then.copy(ship); this.fresh = true; }
      else {
        if (this.fresh) { this.cast.copy(s.matrix); this.fresh = false; }
        if (this.riding && ship) s.matrix.copy(this.cast).multiply(this.then).multiply(this.back.copy(ship).invert());
      }
    }
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).addScaledVector(this.u.uSunDir.value, 50);
  }
}

/** What the great fog leaves to be seen `far` metres off. As thick as `Env.haze` when it is full. */
export const LEFT = 'uniform vec4 uShroud; float left(float far) { return 1.0 - uShroud.a * (1.0 - exp(-far * far * 0.00084)); }';
/** Sky colour in a direction, without clouds. Used by the dome, the sea's reflection and the haze. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uHorizon, uBand, uAir, uSun, uSunDir, uCloud, uCloudShade;
uniform float uStorm, uTime, uFlash, uLit, uRose, uDark;
uniform vec2 uWind;
uniform sampler2D uNoise;
uniform vec3 uFront, uBolt;
uniform vec4 uShroud;
/** How much of this direction the storm's bank of cloud hides. rag tears its edge. */
float bankOf(vec3 d, float rag) {
  float to = dot(d.xz, uFront.xy) / (length(d.xz) + 1e-4), k = uFront.z;
  float top = mix(0.02, 0.5, k * k) * smoothstep(mix(0.97, -0.1, k), 1.0, to + rag * 0.12) + rag * 0.05 * k;
  // Where there is none its edge lies on the horizon, never below it, or the sky above would count as inside.
  top = max(top, 0.0);
  return smoothstep(top, top * 0.55 - 0.004, d.y) * smoothstep(0.0, 0.12, k);
}
/** Its colour: slate at any hour. A little of the evening's warmth, or it would look cut out, and no more, or it would look like dust. */
vec3 slateOf() { return mix(vec3(dot(uCloudShade, vec3(0.3, 0.55, 0.15))) * vec3(0.84, 0.98, 1.16), uCloudShade, 0.16); }
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  float clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
  // Three painted bands: by day gold, a pale sea green, then blue.
  vec3 band = mix(mix(uHorizon, uZenith, 0.4), uBand, clear);
  vec3 c = mix(uHorizon, band, smoothstep(0.0, mix(0.3, 0.2, clear), h));
  c = mix(c, uZenith, smoothstep(0.08, mix(0.8, 0.62, clear), h));
  // Away from the sun the horizon turns rosy and cooler.
  c = mix(c, vec3(0.93, 0.50, 0.42), clear * uRose * exp(-h * 9.0) * 0.6 * smoothstep(0.5, -0.8, dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz))));
  c += uSun * mix(1.0, 0.16, uDark) * (pow(s, 6.0) * 0.2 + pow(s, 48.0) * 0.5 + pow(s, 400.0) * 0.9) * (0.12 + 0.88 * clear);
  // The storm's bank: slate, darkest at the foot, where its rain hides the horizon.
  c = mix(c, slateOf() * mix(vec3(0.42, 0.46, 0.56), vec3(0.3, 0.34, 0.42), smoothstep(0.3, 0.0, h)), bankOf(d, 0.0) * 0.9);
  // Lightning lights the whole sky, and most of all where it falls. The sea mirrors it, for this is the sky it looks up.
  float toward = 0.5 + 0.5 * pow(max(0.0, dot(d.xz, uBolt.xy)), 4.0);
  c += vec3(0.5, 0.62, 0.85) * uBolt.z * toward * mix(0.46, 0.36, uDark);
  return mix(c, uShroud.rgb, uShroud.a);
}`;

/** How much cloud lies in a direction, 0 to 1, and the workings the sky needs to light it. Needs SKY_GLSL. */
export const CLOUD_GLSL = /* glsl */ `
float cloudiness(vec3 d, out vec2 q, out float warp, out float n, out float cover) {
  q = d.xz / (d.y + 0.16) * 0.085 + uWind * uTime * 0.0016;
  warp = texture2D(uNoise, q * 0.7).a;
  n = texture2D(uNoise, q + warp * 0.13).g * 0.72 + texture2D(uNoise, q * 3.1 + warp * 0.3).g * 0.28;
  cover = mix(0.545 + 0.035 * uDark, 0.30, smoothstep(0.0, 0.8, uStorm));
  n += (texture2D(uNoise, q * 7.3 + warp * 0.5).b - 0.5) * 0.075;
  return smoothstep(cover, cover + mix(0.075, 0.24, uStorm), n);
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
      ${CLOUD_GLSL}
      uniform vec3 uDeep, uShallow; uniform float uDip; uniform mat3 uTurn;
      ${DEPTHS_GLSL}
      varying vec3 vDir;
      vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      // One star at most in each small cell of the sky. Brightness varies widely, so a few stand out from the dust.
      vec3 stars(vec3 d, float size) {
        vec3 cell = floor(d * size), h = hash3(cell);
        float lum = pow(h.z, 7.0) * 1.7 + 0.16 * step(0.3, h.z);
        float far = length(d * size - cell - 0.3 - 0.4 * h);
        float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + h.x * 3.0) + h.y * 40.0);
        return mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.7), h.x) * lum * twinkle * smoothstep(0.17, 0.0, far);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
        float s = max(dot(d, uSunDir), 0.0);
        // Below the horizon is the deep water you see down through the surface.
        if (d.y < 0.0) c = mix(c, depths(60.0), smoothstep(-uDip, -uDip * 1.6 - 0.0236, d.y));
        else {
          float moon = smoothstep(0.99925, 0.99938, s) * uDark * uLit * clear;
          if (uDark > 0.02) {
            // Haze hides the lowest stars, so a dark island never seems to blot them out as it fades.
            vec3 e = d * uTurn;
            // A pale river of stars too far off to tell apart runs right across, with dark shoals in it.
            float bank = dot(e, vec3(0.62, 0.35, 0.70)), along = atan(dot(e, vec3(-0.749, 0.0, 0.663)), dot(e, vec3(0.232, -0.935, 0.262))) * 0.4775,
              mist = textureLod(uNoise, vec2(along, bank * 0.6), 0.0).g * 0.7 + textureLod(uNoise, vec2(along * 3.0, bank * 1.9), 0.0).b * 0.3, river = exp(-bank * bank * 16.0) * smoothstep(0.25, 0.75, mist + 0.12);
            c += (stars(e, 85.0) + stars(e.zxy, 46.0) * 1.3 + (stars(e.yzx, 72.0) + stars(-e.xzy, 97.0)) * (0.75 + river) + vec3(0.075, 0.095, 0.15) * river)
              * uDark * uDark * clear * smoothstep(0.1, 0.42, d.y) * (1.0 - moon);
            // The moon: a pale disc with seas on it, and a ring of light in the damp air.
            vec3 side = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), over = cross(side, uSunDir);
            vec2 face = vec2(dot(d, side), dot(d, over)) * 25.8;
            float seas = texture2D(uNoise, face * 0.09 + 0.37).a * 0.7 + texture2D(uNoise, face * 0.31 + 0.1).g * 0.3;
            c = mix(c, vec3(1.0, 0.95, 0.82) * (1.5 - 0.95 * smoothstep(0.38, 0.62, seas)) * (1.0 - 0.35 * dot(face, face)), moon);
          }
          // Two sheets of brushed cloud, lit from the sun's side.
          vec2 q; float warp, n, cover, a = cloudiness(d, q, warp, n, cover);
          vec2 toSun = normalize(uSunDir.xz) * 0.028;
          float n2 = texture2D(uNoise, q + toSun + warp * 0.13).g * 0.72 + texture2D(uNoise, (q + toSun) * 3.1 + warp * 0.3).g * 0.28;
          float lit = clamp(mix(0.6, 0.42, uStorm) + (n - n2) * 6.5 - max(0.0, n - cover - 0.12) * 1.1, 0.0, 1.0);
          vec3 cc = mix(uCloudShade, uCloud, lit);
          cc += uSun * (pow(s, 10.0) * mix(0.55, 0.05, uDark) + pow(s, 90.0) * 0.35 * uDark) * (1.0 - a * 0.5) * clear;
          cc += vec3(0.75, 0.85, 1.0) * uFlash * n * mix(1.6, 0.75, uDark);
          c = mix(c, cc, a * smoothstep(0.015, 0.16, d.y) * 0.94);
          if (uFront.z > 0.01) {
            // Torn along the top, with rain hanging under it in slanting veils, and lit from inside by its own lightning.
            float rag = texture2D(uNoise, vec2(atan(d.x, d.z) * 1.3, d.y * 1.5) + uTime * 0.0012).g - 0.5 + (texture2D(uNoise, vec2(atan(d.x, d.z) * 4.0, d.y * 5.0)).b - 0.5) * 0.5,
              veil = texture2D(uNoise, vec2(atan(d.x, d.z) * 7.0 + d.y * 2.0, d.y * 0.4 - uTime * 0.01)).g, m = bankOf(d, rag * 2.0);
            vec3 slate = slateOf() * mix(0.3, 0.62, smoothstep(0.02, 0.4, d.y) + rag * 0.5) * mix(vec3(0.85, 0.95, 1.12), vec3(1.0), 0.4) * (0.82 + 0.36 * veil * smoothstep(0.16, 0.0, d.y));
            slate += vec3(0.7, 0.8, 1.0) * uBolt.z * pow(max(0.0, dot(d.xz, uBolt.xy)), 10.0) * (0.5 + rag) * mix(1.2, 0.6, uDark);
            c = mix(c, slate, m * 0.93);
          }
          c += uSun * smoothstep(0.99915, 0.9994, s) * 5.0 * (1.0 - a * 0.85) * clear * (1.0 - uDark);
        }
        gl_FragColor = vec4(mix(c, uShroud.rgb, uShroud.a), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
