import * as THREE from 'three';
import { TIDE, tideAt, RAIDER, SWELL, Sea, WAVES, WAVE_COUNT, hullSectionGLSL, surfGLSL, waveBodyGLSL, type ShipDef } from '@dreadmates/shared';
import { SEA_LAMPS, SKY_GLSL, type Env } from './env.ts';
import { SLICES, arcOf, fanOf, sliceOf } from './fan.ts';
import { UNDER_GLSL, underUniforms } from './water.ts';
import { WAKE_SIZE, type Wake } from './wake.ts';

const CELL = 0.6, CELLS = 96, LEVELS = 7;
/** Every vertex always lands on the same world grid, because the mesh moves in steps of its coarsest cell. */
const SNAP = CELL * 2 ** (LEVELS - 2);

/** How far a wave may carry a corner of the grid sideways, in metres. */
const SPILL = 5;
/** Which grids are drawn together. The first lies round the camera and is always drawn; the rest only where you look, and only as far as you can see. */
const RINGS = [[0, 0], [1, 3], [4, 4], [5, 6]] as const;
/** How far a level's grid reaches from its middle, and where it begins. */
const reach = (l: number): number => (CELL * CELLS / 2) * 2 ** l, begins = (l: number): number => (l ? reach(l - 1) : 0);

/** Rings of grid, each twice as coarse as the last, joined without gaps. All share one set of corners. */
function rings(): { geometry: THREE.BufferGeometry; starts: number[] }[] {
  const pos: number[] = [], levels: number[][] = [];
  for (let l = 0; l < LEVELS; l++) {
    const c = CELL * 2 ** l, h = CELLS / 2, base = pos.length / 3, n = CELLS + 1, idx: number[] = (levels[l] = []);
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) pos.push((i - h) * c, 0, (j - h) * c);
    const id = (i: number, j: number): number => {
      // On the outer edge, odd vertices fold onto their neighbour to match the coarser ring outside.
      if (l < LEVELS - 1) {
        if ((j === 0 || j === CELLS) && i % 2) i--;
        if ((i === 0 || i === CELLS) && j % 2) j--;
      }
      return base + j * n + i;
    };
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      if (l > 0 && i >= h / 2 && i < h * 1.5 && j >= h / 2 && j < h * 1.5) continue;
      const a = id(i, j), b = id(i + 1, j), d = id(i, j + 1), e = id(i + 1, j + 1);
      if (a !== d && d !== b && a !== b) idx.push(a, d, b);
      if (b !== d && d !== e && b !== e) idx.push(b, d, e);
    }
  }
  const position = new THREE.Float32BufferAttribute(pos, 3);
  return RINGS.map(([from, to]) => {
    const geometry = new THREE.BufferGeometry(), starts: number[] = [0];
    geometry.setAttribute('position', position);
    if (to === 0) { geometry.setIndex(levels[0]); return { geometry, starts }; }
    // Sort the triangles into slices, nearest first in each, and go round twice: any run of slices is then one piece of the list.
    const slices: number[][] = Array.from({ length: SLICES }, () => []);
    for (let l = from; l <= to; l++) for (let k = 0; k < levels[l].length; k += 3) {
      const t = levels[l].slice(k, k + 3);
      slices[sliceOf(t.reduce((s, i) => s + pos[i * 3], 0), t.reduce((s, i) => s + pos[i * 3 + 2], 0))].push(...t);
    }
    const idx: number[] = [];
    for (let turn = 0; turn < 2; turn++) for (const s of slices) { for (const i of s) idx.push(i); starts.push(idx.length); }
    geometry.setIndex(idx);
    return { geometry, starts };
  });
}

const slopes = (): string => WAVES.map((w, i) => {
  const kx = (w.k * w.dx).toFixed(8), kz = (w.k * w.dz).toFixed(8);
  return `{ float s = sin(a${i}) * uAmp[${i}] * lee, c = c${i};
    dx += vec3(-(${w.dx.toFixed(8)}) * (${kx}) * c, -(${kx}) * s, -(${w.dz.toFixed(8)}) * (${kx}) * c);
    dz += vec3(-(${w.dx.toFixed(8)}) * (${kz}) * c, -(${kz}) * s, -(${w.dz.toFixed(8)}) * (${kz}) * c); }`;
}).join('\n');

export class Ocean {
  readonly mesh = new THREE.Group();
  private rings: { mesh: THREE.Mesh; starts: number[]; from: number; to: number }[];
  private arc = { mid: 0, left: 0, right: 0 }; private fan = { from: 0, n: 0 };
  private u: Record<string, THREE.IUniform>;
  private inverse = new THREE.Matrix4(); private within = new THREE.Matrix4();

  constructor(env: Env, wake: Wake, d: ShipDef) {
    this.u = {
      ...env.u, ...underUniforms(env), ...wake.u,
      uAmpW: { value: new Float32Array(WAVE_COUNT) }, uPhase: { value: new Float32Array(WAVE_COUNT) }, uTide: { value: 0 },
      uLength: { value: WAVES.map((w) => w.length) }, uSwell: { value: new THREE.Vector4() }, uSwellHigh: { value: 0 }, uPit0: { value: new THREE.Vector4() }, uPit1: { value: new THREE.Vector4() },
      uOrigin: { value: new THREE.Vector2() }, uShipInv: { value: this.inverse }, uFog: { value: 0 }, uSunk: { value: 0 }, uHerInv: { value: this.within }, uHers: { value: 0 },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      // See-through, but it still hides what is behind the nearest wave.
      transparent: true, depthWrite: true,
      vertexShader: /* glsl */ `
        uniform float uAmpW[${WAVE_COUNT}]; uniform float uPhase[${WAVE_COUNT}]; uniform float uLength[${WAVE_COUNT}]; uniform vec4 uSwell, uPit0, uPit1; uniform float uSwellHigh, uTide;
        uniform vec2 uOrigin;
        varying float vEbb; varying vec3 vWorld; varying vec3 vN; varying vec2 vRest; varying float vFold, vSurf; varying vec3 vCurl;
        void main() {
          float px = position.x + uOrigin.x, pz = position.z + uOrigin.y;
          float dist = length(vec2(px, pz) - cameraPosition.xz);
          float uAmp[${WAVE_COUNT}];
          // Drop each wave before the grid gets too coarse to draw it.
          for (int i = 0; i < ${WAVE_COUNT}; i++) uAmp[i] = uAmpW[i] * (1.0 - smoothstep(uLength[i] * 11.0, uLength[i] * 19.0, dist));
          ${waveBodyGLSL()}
          vec3 dx = vec3(1.0, 0.0, 0.0), dz = vec3(0.0, 0.0, 1.0);
          ${slopes()}
          dx.y += (swx - pix) * lee; dz.y += (swz - piz) * lee;
          vN = normalize(cross(dz, dx));
          vFold = dx.x * dz.z - dx.z * dz.x;
          // The great wave: how far ahead of its crest this is, how far along it, and how hard it breaks here.
          vCurl = vec3(0.0);
          if (uSwellHigh > 0.0) { vec2 to = vec2(px, pz) - uSwell.xy; float along = dot(to, vec2(uSwell.w, -uSwell.z)); vCurl = vec3(dot(to, uSwell.zw), along, lee * smoothstep(2.0, 6.0, uSwellHigh) * (1.0 - smoothstep(${(SWELL.wide - 15).toFixed(1)}, ${(SWELL.wide + SWELL.soft * 0.6).toFixed(1)}, abs(along)))); }
          ${surfGLSL()}
          vSurf = surf; vEbb = ebb;
          vRest = vec2(px, pz);
          vWorld = vec3(px + ox, oy, pz + oz);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform vec3 uDeep, uShallow; uniform sampler2D uRipple, uWake; uniform vec2 uWakeOrigin; uniform mat4 uShipInv; uniform mat4 uHerInv; uniform float uFog, uUnder, uSunk, uHers; uniform vec3 uLamplight; uniform vec4 uLamps[${SEA_LAMPS}];
        varying vec3 vWorld; varying vec3 vN; varying vec2 vRest; varying float vFold, vSurf; varying vec3 vCurl; varying float vEbb; uniform vec4 uSwell, uPit0, uPit1; uniform float uSwellHigh;
        ${UNDER_GLSL}
        ${hullSectionGLSL(d)}
        ${hullSectionGLSL(RAIDER).replaceAll('hullHalfWidth', 'herHalfWidth').replaceAll('hullSection', 'herSection')}
        /** The surface from beneath: overhead a bright round window on the sky, broken by the ripples. All round it the water below, mirrored. */
        vec3 fromBelow(vec3 v, vec3 n, float dist, float wake) {
          float cosIn = max(dot(v, n), 0.0), bent = 1.776 * (1.0 - cosIn * cosIn), open = 1.0 - smoothstep(0.7, 1.04, bent);
          vec3 c = murk(reflect(v, -n)) * 1.25 + uShallow * 0.05 * (1.0 - uDark);
          if (open > 0.0) {
            vec3 out1 = normalize(vec3((v.xz - n.xz * cosIn) * 1.333, 0.0).xzy + n * sqrt(max(0.02, 1.0 - bent)));
            out1.y = max(out1.y, 0.03);
            vec3 sky = skyBase(normalize(out1)) * mix(vec3(0.62, 0.95, 0.92), vec3(0.75, 0.9, 1.0), uDark);
            sky += uGlow * (pow(max(dot(normalize(out1), uSunDir), 0.0), 240.0) * 9.0 + pow(max(dot(normalize(out1), uSunDir), 0.0), 18.0) * 0.5);
            c = mix(c, sky, open * 0.92);
          }
          // The bright rim of the window, and threads of light over the rest.
          float web = texture2D(uNoise, vRest * 0.085 + n.xz * 0.25).r * texture2D(uNoise, vRest * 0.061 - n.xz * 0.2).r;
          c += (uShallow * 0.35 + uGlow * vec3(0.3, 0.5, 0.45)) * smoothstep(0.2, 0.75, web) * (0.35 + 0.65 * open) * (1.0 - 0.7 * uStorm);
          c = mix(c, vec3(0.75, 0.95, 0.92) * (0.18 + 0.5 * uAir) * mix(uShallow * 2.0 + 0.2, vec3(1.0), 0.4) * mix(1.0, 0.25, uDark), clamp(wake * 0.85, 0.0, 0.8));
          vec3 k = exp(-dist * uMurk * vec3(0.06, 0.04, 0.038));
          float s = pow(max(dot(v, uSunIn), 0.0), 2.0);
          return c * k + murk(v) * (1.0 - k) + uGlow * vec3(0.5, 0.95, 0.85) * beams(v, dist) * (0.35 + 0.9 * s);
        }
        /** Water running round and down a hole in the sea: arms of foam wound tighter towards the eye, and a boiling ring round it. x is foam, y how far down its throat this is. */
        vec2 whirl(vec4 pit) {
          vec2 to = vWorld.xz - pit.xy; float r = length(to), u = r / pit.z;
          if (pit.w < 0.2 || u > 1.0) return vec2(0.0);
          float on = smoothstep(0.2, 6.0, pit.w), turn = atan(to.x, to.y), wound = 9.0 * log(0.08 + u) - uTime * 2.6;
          // Torn along the way it runs. The noise is laid round the eye in polar form, with its seam hidden by reading it twice half a turn apart.
          float a = texture2D(uNoise, vec2(turn / 6.2832 * 2.0 - uTime * 0.13, u * 1.7 + uTime * 0.05)).r;
          float arm = pow(0.5 + 0.5 * sin(turn * 3.0 - wound + (a - 0.5) * 3.2), 2.2), fine = pow(0.5 + 0.5 * sin(turn * 8.0 - wound * 1.7 + a * 5.0), 3.0);
          float ring = smoothstep(0.17, 0.09, u), k = 1.0 - u;
          return vec2(on * max(ring * 0.95, (arm * 0.72 + fine * 0.26) * smoothstep(0.0, 0.3, k)), on * k * k);
        }
        void main() {
          vec3 view = cameraPosition - vWorld;
          float dist = length(view);
          view /= dist;
          // No sea inside the ship: cut it away wherever this point is within the hull, up to above head height.
          float hug = 0.0;
          if (dist < 260.0 && uSunk < 0.5) {
            vec3 s = (uShipInv * vec4(vWorld, 1.0)).xyz;
            if (abs(s.x) < ${(d.beam + 3).toFixed(1)} && s.z > ${(d.stern - 3).toFixed(1)} && s.z < ${(d.bow + 2).toFixed(1)} && s.y < 7.0) {
              float w = hullSection(s.z, s.y);
              if (abs(s.x) < w - 0.05 && s.y > ${(d.keel - 0.2).toFixed(1)}) discard;
              float over = max(max(${d.stern.toFixed(1)} - s.z, s.z - ${(d.bow - 1.2).toFixed(1)}), 0.0);
              hug = 1.0 - smoothstep(0.0, 1.0, length(vec2(max(abs(s.x) - w, 0.0), over)));
            }
          }
          // Nor inside a raider while somebody can look down into her.
          if (uHers > 0.5 && dist < 60.0) {
            vec3 s = (uHerInv * vec4(vWorld, 1.0)).xyz;
            if (s.y > ${(RAIDER.keel - 0.2).toFixed(1)} && s.y < 7.0 && abs(s.x) < herSection(s.z, s.y) - 0.05) discard;
          }
          if (uUnder > 0.5) {
            vec2 flow = uWind * uTime;
            vec2 q1 = texture2D(uRipple, vRest * 0.1 + flow * 0.016).xy * 2.0 - 1.0, q2 = texture2D(uRipple, vRest.yx * 0.043 - flow.yx * 0.009).xy * 2.0 - 1.0;
            vec2 wuv = (vWorld.xz - uWakeOrigin) / ${WAKE_SIZE}.0 + 0.5;
            float churn = texture2D(uWake, wuv).r * step(0.0, min(min(wuv.x, wuv.y), min(1.0 - wuv.x, 1.0 - wuv.y)));
            churn = max(churn * smoothstep(0.25, 0.7, texture2D(uNoise, vRest * 0.16).r + churn * 0.5), hug * 0.5);
            gl_FragColor = vec4(fromBelow(-view, normalize(vec3(vN.x, vN.y, vN.z) + vec3(q1.x + q2.x, 0.0, q1.y + q2.y) * mix(0.13, 0.26, uStorm)), dist, churn), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return;
          }
          float near = 1.0 / (1.0 + dist * 0.012);
          vec2 drift = uWind * uTime;
          vec2 r1 = texture2D(uRipple, vRest * 0.12 + drift * 0.016).xy * 2.0 - 1.0;
          vec2 r2 = texture2D(uRipple, vRest.yx * 0.047 - drift.yx * 0.009).xy * 2.0 - 1.0;
          vec2 r3 = texture2D(uRipple, vRest * 0.37 + drift.yx * 0.035).xy * 2.0 - 1.0;
          vec2 rip = (r1 * 0.55 + r2 * 0.6 + r3 * 0.3 * near) * mix(0.24, 0.46, uStorm) * mix(0.3, 1.0, near);
          vec3 n = normalize(vN + vec3(rip.x, 0.0, rip.y));
          if (!gl_FrontFacing) n = -n;

          float clear = 1.0 - smoothstep(0.1, 0.7, uStorm);
          float facing = max(dot(n, view), 0.0);
          float fresnel = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
          vec3 refl = reflect(-view, n);
          refl.y = abs(refl.y) + 0.02;
          vec3 sky = skyBase(normalize(refl));

          // Body of the water: deep blue, turning turquoise where light passes through a crest.
          float scale = mix(0.85, 4.2, uStorm);
          float crest = smoothstep(-0.25, 1.0, (vWorld.y + vEbb) / scale);
          float towardSun = uLit * pow(max(dot(-view, normalize(vec3(uSunDir.x, 0.05, uSunDir.z))), 0.0), 2.5);
          float tilt = pow(clamp(1.0 - vN.y, 0.0, 1.0) * mix(26.0, 6.0, uStorm), 0.8);
          float through = clamp(crest * crest * (0.32 + 1.25 * towardSun) * (0.35 + tilt) + (1.0 - facing) * crest * 0.12, 0.0, 1.0);
          float patches = texture2D(uNoise, vRest * 0.0042 + drift * 0.0004).a;
          vec3 body = mix(uDeep * (0.78 + patches * 0.6), uShallow, clamp(through + smoothstep(0.42, 0.8, patches) * 0.34 * clear, 0.0, 1.0));
          body += uShallow * uSun * through * through * 0.42 * clear;
          float light = 0.68 + 0.4 * max(dot(n, uSunDir), 0.0) * (0.3 + clear) * uLit;
          vec3 c = mix(body * light, sky, fresnel * mix(0.82, 0.68, uStorm));

          // Sun path: broken into brush-stroke glints.
          vec3 hv = normalize(uSunDir + view);
          float g = max(dot(n, hv), 0.0);
          c += uSun * (pow(g, 420.0) * 3.4 + pow(g, 60.0) * mix(0.26, 0.09, uDark)) * clear;
          // Lanterns: a warm pool on the water round each, and its light drawn out in a broken streak towards you.
          vec3 pool = vec3(0.0);
          if (uDark > 0.2) {
            for (int i = 0; i < ${SEA_LAMPS}; i++) {
              vec3 to = uLamps[i].xyz - vWorld;
              float far = length(to);
              to /= far;
              vec3 hl = normalize(to + view);
              float glint = pow(max(dot(normalize(vec3(n.x, n.y * 1.35, n.z)), hl), 0.0), 190.0);
              pool += uLamplight * uLamps[i].w * (glint * 3.4 / (1.0 + far * 0.03) + max(dot(n, to), 0.0) * 1.9 / (4.0 + far * far));
            }
            c += pool * (0.35 + 0.65 * clear) * exp(-dist * 0.006);
          }

          // Foam: lace on breaking crests, a churned wake, and a collar around the hull.
          vec2 wuv = (vWorld.xz - uWakeOrigin) / ${WAKE_SIZE}.0 + 0.5;
          float edge = step(0.0, min(min(wuv.x, wuv.y), min(1.0 - wuv.x, 1.0 - wuv.y)));
          float wake = texture2D(uWake, wuv).r * edge;
          float lace = texture2D(uNoise, vRest * 0.115 + rip * 0.05).r;
          float fine = texture2D(uNoise, vRest * 0.37 - drift * 0.004).r;
          float pattern = lace * 0.66 + fine * 0.34;
          float breaking = smoothstep(mix(0.90, 0.86, uStorm), mix(0.77, 0.52, uStorm), vFold + (patches - 0.5) * 0.18) * smoothstep(-0.05, 0.5, (vWorld.y + vEbb) / scale);
          float streak = texture2D(uNoise, vec2(dot(vRest, uWind) * 0.012, dot(vRest, vec2(-uWind.y, uWind.x)) * 0.09)).b;
          // Surf: a line of foam that runs up each beach and slides back, with a thinner one following it in.
          float lull = texture2D(uNoise, vRest * 0.013).a * 9.0;
          float run = vSurf - 0.5 - 1.1 * sin(uTime * 0.8 + lull), swell = 11.0 - 9.0 * fract(uTime * 0.09 + lull * 0.3);
          float surf = max((1.0 - smoothstep(0.0, 1.7, abs(run))) * 0.86, (1.0 - smoothstep(0.0, 1.0, abs(vSurf - swell))) * 0.5 * smoothstep(12.0, 6.0, vSurf));
          // The great wave breaks in a ragged lip along its crest, throws fingers of foam down its face, and leaves old lace on its back.
          float curl = 0.0;
          if (uSwellHigh > 0.0) {
            float torn = texture2D(uNoise, vec2(vCurl.y * 0.045, vCurl.x * 0.011 + uTime * 0.05)).r, a = vCurl.x + (torn - 0.5) * 9.0;
            curl = vCurl.z * max(max(0.9 * smoothstep(3.2, 0.6, a) * smoothstep(-6.5, -1.5, a), smoothstep(-26.0, -4.0, a) * step(a, 0.0) * 0.56), smoothstep(13.0, 2.0, vCurl.x) * step(-1.0, vCurl.x) * smoothstep(0.52, 0.72, torn) * 0.62);
          }
          vec2 maw = uPit0.w + uPit1.w > 0.0 ? max(whirl(uPit0), whirl(uPit1)) : vec2(0.0);
          c *= 1.0 - 0.6 * maw.y;
          float amount = max(max(max(max(max(breaking, curl), wake), surf), maw.x), hug * (0.62 + 0.2 * sin(uTime * 1.7 + vRest.x)));
          float foam = smoothstep(1.02 - amount * 1.05, 1.2 - amount * 0.95, pattern + 0.16 * amount);
          vec3 foamColor = mix(vec3(0.66, 0.76, 0.78), vec3(1.0, 0.95, 0.86), clear) * mix(vec3(1.0), uAir * 0.62, uDark) * (0.92 + 0.45 * max(dot(vN, uSunDir), 0.0) * uLit) + pool * 0.6;
          foamColor *= 1.0 - 0.34 * curl * (1.0 - smoothstep(0.3, 0.7, fine));
          foamColor += vec3(0.45, 0.55, 0.7) * uFlash * uDark * 0.35;
          c = mix(c, uShallow * mix(0.75, 1.15, clear), clamp(wake * 0.65 + hug * 0.3 + breaking * 0.3, 0.0, 0.7) * (1.0 - fresnel));
          // Wind-torn threads of old foam, thin enough to see the water through.
          float threads = smoothstep(0.5, 0.85, streak) * smoothstep(0.35, 0.8, pattern) * uStorm;
          c = mix(c, foamColor, max(foam * 0.95, threads * 0.42));

          // How much of what lies below shows through: most when looking straight down, close by, on a calm day.
          float see = mix(0.77, 0.38, uStorm) * pow(1.0 - fresnel, 2.0) * smoothstep(0.02, 0.5, facing) * exp(-dist * 0.011);
          see *= 1.0 - clamp(max(foam, threads * 0.6) + wake * 0.35 + maw.y * 4.0, 0.0, 1.0);
          // Threads of light wandering over whatever is below, so clear water still has a surface.
          float web = texture2D(uNoise, vRest * 0.085 + rip * 0.16 + drift * 0.006).r * texture2D(uNoise, vRest * 0.061 - rip * 0.12 - drift * 0.005).r;
          c += (uShallow * 1.5 + uSun * 0.25) * see * smoothstep(0.12, 0.85, web) * 0.2 * clear;
          c += body * see * dot(rip, uSunDir.xz) * 2.4;
          // Lightning strikes a cold light from the face of every wave.
          c += vec3(0.32, 0.44, 0.6) * uFlash * (0.1 + 0.5 * fresnel + 0.3 * smoothstep(0.0, 1.0, (vWorld.y + vEbb) / scale)) * mix(0.6, 0.45, uDark);
          // Haze takes the colour of the sky behind it, so the far edge melts into the horizon.
          vec3 haze = skyBase(normalize(vec3(-view.x, 0.012, -view.z)));
          c = mix(c, haze, 1.0 - exp(-pow(dist * uFog, 1.6)));
          gl_FragColor = vec4(c, 1.0 - see);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.rings = rings().map(({ geometry, starts }, i) => {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.name = `sea${i}`;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.mesh.add(mesh);
      return { mesh, starts, from: begins(RINGS[i][0]), to: reach(RINGS[i][1]) };
    });
  }

  /** Draw only what lies in the picture, and no further out than you can see. Returns how far out the sea is drawn. Call once the camera is placed. */
  look(camera: THREE.PerspectiveCamera, sight: number): number {
    camera.updateMatrixWorld();
    const o = this.u.uOrigin.value as THREE.Vector2, x = camera.position.x - o.x, z = camera.position.z - o.y;
    arcOf(camera, this.arc);
    let far = 0;
    for (const r of this.rings) {
      r.mesh.visible = r.from < sight + SNAP;
      if (!r.mesh.visible) continue;
      far = r.to;
      if (r.from === 0) continue;
      const f = fanOf(this.arc, x, z, r.from, SPILL, this.fan);
      if (f.n === SLICES) r.mesh.geometry.setDrawRange(0, r.starts[SLICES]);
      else r.mesh.geometry.setDrawRange(r.starts[f.from], r.starts[f.from + f.n] - r.starts[f.from]);
    }
    return far;
  }

  update(sea: Sea, camera: THREE.Vector3, ship: THREE.Matrix4, env: Env, sunk: boolean, /** A raider whose hold can be seen into. */ hers?: THREE.Matrix4): void {
    // Once she founders, the sea is let in.
    this.u.uSunk.value = sunk ? 1 : 0;
    (this.u.uAmpW.value as Float32Array).set(sea.amp);
    (this.u.uPhase.value as Float32Array).set(sea.phase);
    this.u.uTide.value = TIDE.drop * tideAt(sea.t);
    this.u.uSwellHigh.value = sea.crest.high;
    (this.u.uSwell.value as THREE.Vector4).set(sea.crest.x, sea.crest.z, sea.crest.dx, sea.crest.dz);
    (this.u.uPit0.value as THREE.Vector4).set(sea.pits[0].x, sea.pits[0].z, sea.pits[0].wide, sea.pits[0].deep);
    (this.u.uPit1.value as THREE.Vector4).set(sea.pits[1].x, sea.pits[1].z, sea.pits[1].wide, sea.pits[1].deep);
    (this.u.uOrigin.value as THREE.Vector2).set(Math.round(camera.x / SNAP) * SNAP, Math.round(camera.z / SNAP) * SNAP);
    this.inverse.copy(ship).invert();
    this.u.uHers.value = hers ? 1 : 0; if (hers) this.within.copy(hers).invert();
    // The same haze as on everything else, in the form this shader has it.
    this.u.uFog.value = env.hours.haze * (0.79 + 0.33 * env.dark);
  }
}
