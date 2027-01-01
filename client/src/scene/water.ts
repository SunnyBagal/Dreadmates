import * as THREE from 'three';
import type { Env } from './env.ts';

/** Colour the open sea fades to as you look down into it. The sky dome's lower half and everything sunk share it. */
export const DEPTHS_GLSL = /* glsl */ `
vec3 depths(float down) { return mix(uShallow * 0.62, mix(uDeep, uShallow, 0.1) * 0.85, 1.0 - exp(-down * 0.22)); }`;

/**
 * Looking about under water, where `uUnder` is 1. `murk` is the light that comes from open water in a direction: green
 * above, blue below, brightest towards the sun. `beams` is sunlight standing in the water in shafts, where the waves let it in.
 * `drown` lays both over something at a point. Everything a diver sees goes through these, so it all fades into the same sea.
 * Needs uShallow, uDeep and uNoise to be declared already.
 */
export const UNDER_GLSL = /* glsl */ `
uniform vec3 uSunIn, uGlow; uniform float uEyeDeep, uMurk, uClock, uNight;
vec3 murk(vec3 v) {
  float z = max(0.0, uEyeDeep - v.y * 10.0);
  vec3 c = mix(uShallow * 0.5, uDeep * 0.8, 1.0 - exp(-z * 0.065)) * exp(-z * vec3(0.07, 0.038, 0.026));
  float s = max(dot(v, uSunIn), 0.0);
  c += uGlow * vec3(0.42, 0.9, 0.8) * (pow(s, 3.0) * 0.16 + pow(s, 14.0) * 0.28) * exp(-uEyeDeep * 0.055);
  return c;
}
float beams(vec3 v, float far) {
  float reach = min(far, 28.0), stepped = reach / 8.0, sum = 0.0;
  float d = stepped * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 slant = uSunIn.xz / uSunIn.y;
  for (int i = 0; i < 8; i++) {
    vec3 p = cameraPosition + v * d;
    float deep = cameraPosition.y + uEyeDeep - p.y;
    vec2 at = p.xz + slant * deep;
    float n = textureLod(uNoise, at * 0.026 + uClock * 0.0024, 3.0).g + textureLod(uNoise, at.yx * 0.045 - uClock * 0.0038, 3.0).a;
    sum += smoothstep(0.98, 1.26, n) * exp(-max(deep, 0.0) * 0.05 - d * 0.035) * step(0.0, deep) * smoothstep(0.0, 4.0, d);
    d += stepped;
  }
  return sum * stepped * 0.06;
}
vec3 drown(vec3 c, vec3 at) {
  vec3 v = at - cameraPosition;
  float d = length(v);
  v /= d;
  float deep = max(0.0, cameraPosition.y + uEyeDeep - at.y);
  // Red goes first. Close to your eyes some of it is left, or nothing down there would have any colour.
  // By night your eyes get used to the dark, enough to tell the bottom from the sea just round you.
  c *= exp(-deep * (1.0 - 0.5 * uNight) * vec3(0.062, 0.027, 0.018)) * (1.0 - 0.72 * uNight) * (1.0 + 2.2 * uNight * exp(-d * 0.16));
  // By moonlight there is little colour in anything.
  c = mix(c, dot(c, vec3(0.3, 0.55, 0.15)) * vec3(0.62, 0.95, 1.15), 0.62 * uNight);
  vec3 k = exp(-d * uMurk * vec3(0.095, 0.052, 0.047));
  float s = pow(max(dot(v, uSunIn), 0.0), 2.0);
  return c * k + murk(v) * (1.0 - k) + uGlow * vec3(0.5, 0.95, 0.85) * beams(v, d) * (0.35 + 0.9 * s);
}`;
/** What `UNDER_GLSL` reads. */
export const underUniforms = (env: Env): Record<string, THREE.IUniform> => ({ uSunIn: env.u.uSunIn, uGlow: env.u.uGlow, uEyeDeep: env.u.uEyeDeep, uMurk: env.u.uMurk, uClock: env.u.uTime, uNight: env.u.uDark });

/** Adds the light of nearby lanterns, worked out once for every corner when the mesh was built. No real light is needed. */
export function lamplit(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, env: Env, light: THREE.IUniform = env.u.uLamplight): void {
  s.uniforms.uLamplight = light;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamp; varying float vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLamp; uniform vec3 uLamplight;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLamplight * vLamp;');
}

/** What a common surface does besides being lit: everything is off unless asked for. */
export interface Ways { /** Fades into the sea below the surface. */ wet?: boolean; /** Lantern light baked in each corner's own `lamp`, in this colour. */ lamp?: THREE.IUniform; /** That light falls from straight above instead. */ above?: boolean; /** Glows by itself after dark, as the hold does. */ hold?: boolean; /** Somebody: lit up a little when far off, so that they stand out from whatever is behind them. */ folk?: boolean; /** One of the raiders' men: his edges glow red, so nobody takes him for one of ours who plays the same pirate. */ hostile?: boolean; /** How far this shows through the haze and the dark, 0 to 1: the flash of a gun gives her away. */ fired?: THREE.IUniform }
const OFF = { value: 0 }, ON = { value: 1 }, NO_LIGHT = { value: new THREE.Color(0) };
/** Fades what is under water into the sea, or, seen from below, drowns it in the light down there. `vSea` holds the place in the world, and `wet` says in GLSL whether to. */
const sink = (wet: string): string => /* glsl */ `
        float down = uSeaY - vSea.y;
        if (${wet} && uUnder > 0.5) {
          // Light the waves have gathered plays over whatever faces up.
          float net = texture2D(uNoise, vSea.xz * 0.11 + uClock * 0.011).r * texture2D(uNoise, vSea.zx * 0.083 - uClock * 0.009).r;
          float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          gl_FragColor.rgb *= 1.0 + (smoothstep(0.18, 0.62, net) * 2.6 - 0.35) * clamp(up * 0.8 + 0.2, 0.0, 1.0) * exp(-max(down, 0.0) * 0.075) * step(0.0, down) * min(1.0, uGlow.g * 1.3);
          // The sea glows faintly from every side. What faces down has only this, and without it a hull overhead is a flat black shape.
          gl_FragColor.rgb += diffuseColor.rgb * (uShallow * 1.1 + uGlow * vec3(0.32, 0.55, 0.5)) * (0.7 - 0.62 * up) * exp(-max(down, 0.0) * 0.045) * step(0.0, down);
          gl_FragColor.rgb = drown(gl_FragColor.rgb, vSea);
        } else if (${wet} && down > 0.0) {
          vec3 toEye = normalize(cameraPosition - vSea);
          float path = down / max(toEye.y, 0.3);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, depths(down), 1.0 - exp(-path * 0.075 - down * down * 0.007));
        }
        #include <tonemapping_fragment>`;
/**
 * Haze lies over the sea, not in it. What is sunk has already faded into the depths, and the surface above it brings its own haze.
 * Hazed twice, the foot of an island stood out pale at dusk against the open sea beside it, with a hard edge where the ground ends.
 */
const hazed = (when: string, spared: string): string => `if (${when}) {
        vec3 plain = gl_FragColor.rgb; float sunk = 1.0 - exp(-max(down, 0.0) * 0.3);
        #include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, plain, ${spared});
      }`;
/**
 * One shader for every common surface: ship, crew, loot, pier and tools, wet or dry, lamplit or not. The ways differ only in
 * numbers handed to it. On a first visit every different shader costs the player about a tenth of a second of waiting, so a
 * new surface should go through here, not bring its own. Corners without a `lamp` or a `shine` read as zero, and so do those
 * without `live`: how far a corner stirs by itself, in metres, and its own light, or below zero how far it has gone up in smoke.
 */
export function surface<T extends THREE.Material>(mat: T, env: Env, ways: Ways = {}): T {
  mat.onBeforeCompile = (s) => {
    const { uDeep, uShallow, uSeaY, uUnder, uDark, uNoise } = env.u;
    Object.assign(s.uniforms, { uDeep, uShallow, uSeaY, uUnder, uDark, uNoise, uLamplight: ways.lamp ?? NO_LIGHT, uWet: ways.wet ? ON : OFF, uAbove: ways.above ? ON : OFF, uHold: ways.hold ? ON : OFF, uFolk: ways.folk ? ON : OFF, uHostile: ways.hostile ? ON : OFF, uFired: ways.fired ?? OFF }, underUniforms(env));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamp, shine; attribute vec2 live; varying float vLamp, vShine, vLive; varying vec3 vSea, vSelf; uniform float uFolk, uClock;')
      // Far off somebody is drawn a little stouter, up to a hand's breadth round the trunk. Never his arms or his height, or he would be seen where no ball can hit him: see `RAIDERS.girth`.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp; vShine = shine; vLive = live.y; vSelf = position;\ntransformed += live.x * vec3(sin(uClock * 2.3 + position.y * 5.0 + position.z * 4.0), 0.25 * sin(uClock * 1.7 + position.x * 6.0), cos(uClock * 1.9 + position.y * 4.0 + position.x * 5.0));')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n#ifdef USE_SKINNING\ntransformed.xz += objectNormal.xz * (uFolk * 0.12 * smoothstep(20.0, 110.0, distance(cameraPosition, modelMatrix[3].xyz)) * (1.0 - smoothstep(0.28, 0.46, length(transformed.xz))));\n#endif')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLamp, vShine, vLive; varying vec3 vSea, vSelf; uniform vec3 uDeep, uShallow, uLamplight; uniform float uSeaY, uUnder, uDark, uWet, uAbove, uHold, uFolk, uHostile, uFired; uniform sampler2D uNoise;\n${DEPTHS_GLSL}\n${UNDER_GLSL}`)
      // Smoke is eaten away from its tips, by holes that climb through it.
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vLive < -0.01 && 0.5 + 0.5 * sin(vSelf.x * 34.0 + 2.2 * sin(vSelf.y * 17.0 - uClock * 2.1)) * sin(vSelf.y * 25.0 - uClock * 3.2 + 2.0 * sin(vSelf.z * 27.0 + vSelf.x * 9.0)) < -vLive) discard;`)
      // Metal parts of a wooden thing catch the light.
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.36, vShine);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.45, vShine);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        float lamps = vLamp + uAbove * (0.5 + 0.4 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        totalEmissiveRadiance += diffuseColor.rgb * (uLamplight * lamps + vec3(1.0, 0.72, 0.42) * (uHold * uDark * 0.75) + max(vLive, 0.0) * (1.0 + 0.18 * sin(uClock * 5.0 + vSelf.x * 21.0)));
        // From fifteen metres on, somebody shows in their own colours whatever the shade, with a pale edge. Far off that is all there is of them.
        float off = uFolk * smoothstep(15.0, 70.0, distance(cameraPosition, vSea));
        float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += (diffuseColor.rgb * 1.5 + vec3(1.0, 0.86, 0.66) * (0.12 + 0.75 * edge * edge)) * off * mix(1.0, 0.3, uDark);
        totalEmissiveRadiance += vec3(1.0, 0.03, 0.015) * uHostile * (0.02 + 1.5 * smoothstep(0.35, 0.95, edge) * smoothstep(0.35, 0.7, edge)) * mix(1.0, 0.45, uDark);`)
      .replace('#include <tonemapping_fragment>', sink('uWet > 0.5'))
      .replace('#include <fog_fragment>', hazed('uWet < 0.5 || uUnder < 0.5', 'max(uFired, uWet * sunk)'));
  };
  mat.customProgramCacheKey = () => 'surface';
  return mat;
}

/**
 * Makes a material fade into the sea below the surface. The sea itself is drawn see-through on top,
 * so hulls, legs, anchors and reefs show near the surface and are lost with depth.
 * `extra` adds more code in the same place, with `vSea` holding the world position.
 */
export function submerge<T extends THREE.Material>(mat: T, env: Env, extra?: { key: string; color?: string; normal?: string; head?: string; /** Move with the wind by each corner's own `sway`. */ sway?: boolean; /** Moves with the swell under water instead, by the same `sway`. */ surge?: boolean; folk?: boolean; fired?: THREE.IUniform; /** Lantern light baked in each corner's own `lamp`, shown after dark. `true` is the common lantern colour. */ lamp?: true | THREE.IUniform }): T {
  // Nothing of its own to add: the common shader will do.
  if (!extra || !(extra.color || extra.normal || extra.head || extra.sway || extra.surge)) return surface(mat, env, { wet: true, lamp: extra?.lamp === true ? env.u.uLamplight : extra?.lamp, folk: extra?.folk, fired: extra?.fired });
  mat.onBeforeCompile = (s) => {
    const { uDeep, uShallow, uSeaY, uUnder, uNoise } = env.u;
    Object.assign(s.uniforms, { uDeep, uShallow, uSeaY, uUnder, uNoise }, underUniforms(env));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    if (extra?.sway) {
      s.uniforms.uTime = env.u.uTime; s.uniforms.uStorm = env.u.uStorm; s.uniforms.uWind = env.u.uWind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime, uStorm; uniform vec2 uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float gust = sin(uTime * (1.1 + uStorm) + position.x * 0.21 + position.z * 0.17) + 0.4 * sin(uTime * 3.7 + position.x * 1.3 + position.y);
          transformed.xz += uWind * sway * (uStorm * 1.6 + gust * (0.6 + uStorm)); transformed.y -= abs(gust) * sway * 0.25;`);
    }
    if (extra?.surge) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uClock;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // The swell leans everything one way and back, and a slower wave runs up each stem.
        float tide = sin(uClock * 0.62 + position.x * 0.05 + position.z * 0.04), curl = sin(uClock * 1.15 + position.y * 0.55 + position.x * 0.9 + position.z * 0.7);
        transformed.x += sway * (tide * 0.75 + curl * 0.32); transformed.z += sway * (tide * 0.4 + cos(uClock * 0.9 + position.y * 0.5 + position.z) * 0.34); transformed.y -= sway * tide * tide * 0.12;`);
    if (extra?.lamp) lamplit(s, env, extra.lamp === true ? undefined : extra.lamp);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea; uniform vec3 uDeep, uShallow; uniform float uSeaY, uUnder; uniform sampler2D uNoise;\n${DEPTHS_GLSL}\n${UNDER_GLSL}\n${extra?.head ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra?.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra?.normal ?? ''}`)
      .replace('#include <tonemapping_fragment>', sink('true'))
      .replace('#include <fog_fragment>', hazed('uUnder < 0.5', 'sunk'));
  };
  mat.customProgramCacheKey = () => `sea-${extra?.key ?? ''}${extra?.lamp ? '-lamp' : ''}${extra?.surge ? '-surge' : ''}`;
  return mat;
}
