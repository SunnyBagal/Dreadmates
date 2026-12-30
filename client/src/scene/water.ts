import * as THREE from 'three';
import type { Env } from './env.ts';

/** Colour the open sea fades to as you look down into it. The sky dome's lower half and everything sunk share it. */
export const DEPTHS_GLSL = /* glsl */ `
vec3 depths(float down) { return mix(uShallow * 0.62, mix(uDeep, uShallow, 0.1) * 0.85, 1.0 - exp(-down * 0.22)); }`;

/** Adds the light of nearby lanterns, worked out once for every corner when the mesh was built. No real light is needed. */
export function lamplit(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, env: Env, light: THREE.IUniform = env.u.uLamplight): void {
  s.uniforms.uLamplight = light;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamp; varying float vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLamp; uniform vec3 uLamplight;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLamplight * vLamp;');
}

/** What a common surface does besides being lit: everything is off unless asked for. */
export interface Ways { /** Fades into the sea below the surface. */ wet?: boolean; /** Lantern light baked in each corner's own `lamp`, in this colour. */ lamp?: THREE.IUniform; /** That light falls from straight above instead. */ above?: boolean; /** Glows by itself after dark, as the hold does. */ hold?: boolean }
const OFF = { value: 0 }, ON = { value: 1 }, NO_LIGHT = { value: new THREE.Color(0) };
/** Fades what is under water into the sea. `vSea` holds the place in the world. */
const SINK = /* glsl */ `
        float down = uSeaY - vSea.y;
        if (SUNK) {
          vec3 toEye = normalize(cameraPosition - vSea);
          float path = down / max(toEye.y, 0.3);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, depths(down), 1.0 - exp(-path * 0.075 - down * down * 0.007));
        }
        #include <tonemapping_fragment>`;
/**
 * One shader for every common surface: ship, crew, loot, pier and tools, wet or dry, lamplit or not. The ways differ only in
 * numbers handed to it. On a first visit every different shader costs the player about a tenth of a second of waiting, so a
 * new surface should go through here, not bring its own. Corners without a `lamp` or a `shine` read as zero.
 */
export function surface<T extends THREE.Material>(mat: T, env: Env, ways: Ways = {}): T {
  mat.onBeforeCompile = (s) => {
    const { uDeep, uShallow, uSeaY, uUnder, uDark } = env.u;
    Object.assign(s.uniforms, { uDeep, uShallow, uSeaY, uUnder, uDark, uLamplight: ways.lamp ?? NO_LIGHT, uWet: ways.wet ? ON : OFF, uAbove: ways.above ? ON : OFF, uHold: ways.hold ? ON : OFF });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamp, shine; varying float vLamp, vShine; varying vec3 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp; vShine = shine;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLamp, vShine; varying vec3 vSea; uniform vec3 uDeep, uShallow, uLamplight; uniform float uSeaY, uUnder, uDark, uWet, uAbove, uHold;\n${DEPTHS_GLSL}`)
      // Metal parts of a wooden thing catch the light.
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.36, vShine);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.45, vShine);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        float lamps = vLamp + uAbove * (0.5 + 0.4 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        totalEmissiveRadiance += diffuseColor.rgb * (uLamplight * lamps + vec3(1.0, 0.72, 0.42) * (uHold * uDark * 0.75));`)
      .replace('#include <tonemapping_fragment>', SINK.replace('SUNK', 'uWet > 0.5 && down > 0.0 && uUnder < 0.5'));
  };
  mat.customProgramCacheKey = () => 'surface';
  return mat;
}

/**
 * Makes a material fade into the sea below the surface. The sea itself is drawn see-through on top,
 * so hulls, legs, anchors and reefs show near the surface and are lost with depth.
 * `extra` adds more code in the same place, with `vSea` holding the world position.
 */
export function submerge<T extends THREE.Material>(mat: T, env: Env, extra?: { key: string; color?: string; normal?: string; head?: string; /** Move with the wind by each corner's own `sway`. */ sway?: boolean; /** Lantern light baked in each corner's own `lamp`, shown after dark. `true` is the common lantern colour. */ lamp?: true | THREE.IUniform }): T {
  // Nothing of its own to add: the common shader will do.
  if (!extra || !(extra.color || extra.normal || extra.head || extra.sway)) return surface(mat, env, { wet: true, lamp: extra?.lamp === true ? env.u.uLamplight : extra?.lamp });
  mat.onBeforeCompile = (s) => {
    const { uDeep, uShallow, uSeaY, uUnder, uNoise } = env.u;
    Object.assign(s.uniforms, { uDeep, uShallow, uSeaY, uUnder, uNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    if (extra?.sway) {
      s.uniforms.uTime = env.u.uTime; s.uniforms.uStorm = env.u.uStorm; s.uniforms.uWind = env.u.uWind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime, uStorm; uniform vec2 uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float gust = sin(uTime * (1.1 + uStorm) + position.x * 0.21 + position.z * 0.17) + 0.4 * sin(uTime * 3.7 + position.x * 1.3 + position.y);
          transformed.xz += uWind * sway * (uStorm * 1.6 + gust * (0.6 + uStorm)); transformed.y -= abs(gust) * sway * 0.25;`);
    }
    if (extra?.lamp) lamplit(s, env, extra.lamp === true ? undefined : extra.lamp);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea; uniform vec3 uDeep, uShallow; uniform float uSeaY, uUnder; uniform sampler2D uNoise;\n${DEPTHS_GLSL}\n${extra?.head ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra?.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra?.normal ?? ''}`)
      .replace('#include <tonemapping_fragment>', SINK.replace('SUNK', 'down > 0.0 && uUnder < 0.5'));
  };
  mat.customProgramCacheKey = () => `sea-${extra?.key ?? ''}${extra?.lamp ? '-lamp' : ''}`;
  return mat;
}
