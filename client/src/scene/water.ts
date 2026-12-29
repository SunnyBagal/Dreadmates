import type * as THREE from 'three';
import type { Env } from './env.ts';

/** Colour the open sea fades to as you look down into it. The sky dome's lower half and everything sunk share it. */
export const DEPTHS_GLSL = /* glsl */ `
vec3 depths(float down) { return mix(uShallow * 0.62, mix(uDeep, uShallow, 0.1) * 0.85, 1.0 - exp(-down * 0.22)); }`;

/**
 * Makes a material fade into the sea below the surface. The sea itself is drawn see-through on top,
 * so hulls, legs, anchors and reefs show near the surface and are lost with depth.
 * `extra` adds more code in the same place, with `vSea` holding the world position.
 */
export function submerge<T extends THREE.Material>(mat: T, env: Env, extra?: { key: string; color?: string; normal?: string; head?: string; /** Move with the wind by each corner's own `sway`. */ sway?: boolean }): T {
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
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea; uniform vec3 uDeep, uShallow; uniform float uSeaY, uUnder; uniform sampler2D uNoise;\n${DEPTHS_GLSL}\n${extra?.head ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra?.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra?.normal ?? ''}`)
      .replace('#include <tonemapping_fragment>', /* glsl */ `
        float down = uSeaY - vSea.y;
        if (down > 0.0 && uUnder < 0.5) {
          vec3 toEye = normalize(cameraPosition - vSea);
          float path = down / max(toEye.y, 0.3);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, depths(down), 1.0 - exp(-path * 0.075 - down * down * 0.007));
        }
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => `sea-${extra?.key ?? ''}`;
  return mat;
}
