import * as THREE from 'three';
import { BANKS, DEEP, WRECKS, clamp, rng, seaBed, smoothstep } from '@dreadmates/shared';
import type { Env } from './env.ts';
import type { Patch } from './garden.ts';
import { Shoals } from './fish.ts';
import { lattice, woodTextures } from './textures.ts';
import { DEPTHS_GLSL, UNDER_GLSL, submerge, underUniforms } from './water.ts';
import { wreck } from './wreck.ts';

/** Metres of sea floor drawn round a diver. */
const FLOOR = 150;
const SPECKS = 420, BUBBLES = 260;

/** Everything that is only there for a diver: the open water, the floor of the sea, what grows on it, fish, specks and bubbles. Nothing of it is drawn from above. */
export class Underworld {
  readonly group = new THREE.Group();
  readonly shoals: Shoals;
  private floor: THREE.Mesh; private banks: { mesh: THREE.Mesh; x: number; z: number; r: number }[] = [];
  private alive: THREE.Material; private patches: { mesh: THREE.Mesh; at: Patch }[] = [];
  private hulks: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private bubbles: THREE.BufferAttribute; private rise = new Float32Array(BUBBLES * 4); private next = 0; private live = 0;

  constructor(env: Env) {
    this.group.add(this.open(env));
    const sand = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), env, {
      key: 'bed',
      color: /* glsl */ `
        { float a = texture2D(uNoise, vSea.xz * 0.11).g, b = texture2D(uNoise, vSea.xz * 0.53).b, c = texture2D(uNoise, vSea.xz * 0.027).a;
          diffuseColor.rgb *= 0.66 + a * 0.3 + b * 0.24 + (c - 0.5) * 0.4; }`,
      // Ripples left by the swell, long crests that wander and fork.
      normal: /* glsl */ `
        { vec2 w = vec2(texture2D(uNoise, vSea.xz * 0.021).a, texture2D(uNoise, vSea.zx * 0.023).g) * 9.0;
          float ph = dot(vSea.xz, vec2(3.1, 1.7)) + w.x * 2.2 + w.y;
          vec3 lean = (viewMatrix * vec4(3.1, 0.0, 1.7, 0.0)).xyz;
          normal = normalize(normal - lean * cos(ph) * (0.03 + 0.06 * texture2D(uNoise, vSea.xz * 0.013).b) * (1.0 - smoothstep(6.0, 26.0, length(vViewPosition)))); }`,
    });
    const plane = new THREE.PlaneGeometry(FLOOR, FLOOR, 1, 1).rotateX(-Math.PI / 2), n = plane.getAttribute('position').count;
    plane.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0.62, 0.55, 0.42]).flat(), 3));
    this.floor = this.add(new THREE.Mesh(plane, sand));
    this.floor.position.y = DEEP - 0.02;
    for (const b of BANKS) this.banks.push({ mesh: this.add(new THREE.Mesh(bank(b), sand)), x: b.x, z: b.z, r: b.r + b.skirt });
    const alive = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), env, { key: 'alive', surge: true, color: /* glsl */ `{ /* Whatever grows right against your eyes thins away, so a coral never fills the view. */ if (uUnder > 0.5 && length(vSea - cameraPosition) < 0.7 + 0.55 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; vec2 g = vec2(vSea.x + vSea.y * 0.7, vSea.z - vSea.y * 0.6); float a = texture2D(uNoise, g * 0.9).b, b = texture2D(uNoise, g * 0.31).g; diffuseColor.rgb *= (0.62 + a * 0.6 + b * 0.55) * 1.05; }`, normal: /* glsl */ `if (!gl_FrontFacing) normal = -normal;
      // Pits and polyps, felt only from close by.
      { vec2 g = vec2(vSea.x + vSea.y * 0.7, vSea.z - vSea.y * 0.6) * 1.3; vec3 rub = vec3(texture2D(uNoise, g).b, texture2D(uNoise, g.yx + 0.37).b, texture2D(uNoise, g * 1.6 + 0.71).g) - 0.5; normal = normalize(normal + rub * 0.6 * (1.0 - smoothstep(4.0, 16.0, length(vViewPosition)))); }` });
    this.alive = alive;
    const timber = submerge(new THREE.MeshStandardMaterial({ ...woodTextures(), vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), env, { key: 'wreck' }), shape = wreck();
    for (const w of WRECKS) {
      const mesh = this.add(new THREE.Mesh(shape, timber));
      mesh.position.set(w.x, w.y, w.z); mesh.rotation.y = w.yaw;
      this.hulks.push({ mesh, x: w.x, z: w.z });
    }
    this.shoals = new Shoals(env);
    this.group.add(this.shoals.mesh, this.specks(env));
    const [pts, attr] = this.pool(env);
    this.bubbles = attr;
    this.group.add(pts);
    this.group.traverse((o) => { o.castShadow = false; });
    this.group.visible = false;
  }
  /** What grows on the sea floor arrives a moment after the rest. */
  plant(gardens: Patch[]): void { for (const at of gardens) { const mesh = this.add(new THREE.Mesh(at.geometry, this.alive)); mesh.castShadow = false; this.patches.push({ mesh, at }); } }
  private add<T extends THREE.Mesh>(m: T): T { m.receiveShadow = false; this.group.add(m); return m; }

  /** Open water in every direction, drawn where nothing else is. */
  private open(env: Env): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), new THREE.ShaderMaterial({
      uniforms: { ...env.u, ...underUniforms(env) }, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww; }',
      fragmentShader: /* glsl */ `
        uniform vec3 uDeep, uShallow; uniform sampler2D uNoise; varying vec3 vDir;
        ${DEPTHS_GLSL}
        ${UNDER_GLSL}
        void main() {
          vec3 v = normalize(vDir);
          float s = pow(max(dot(v, uSunIn), 0.0), 2.0);
          gl_FragColor = vec4(murk(v) + uGlow * vec3(0.5, 0.95, 0.85) * beams(v, 30.0) * (0.35 + 0.9 * s), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Long dark blends show steps on a screen without a little grain.
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uClock) * 5.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 160.0;
        }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 5;
    return mesh;
  }

  /** Motes that hang in the water round you. After dark a few of them glow. */
  private specks(env: Env): THREE.Points {
    const r = rng(91), seed = Float32Array.from({ length: SPECKS * 3 }, () => r()), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...env.u, ...underUniforms(env) }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `uniform float uTime, uDark, uEyeDeep; varying float vA, vG;
        void main() {
          vec3 box = vec3(16.0, 12.0, 16.0), drift = vec3(0.12, -0.05, 0.08) * uTime + 0.35 * sin(uTime * vec3(0.31, 0.23, 0.27) + position.zxy * 40.0);
          vec3 p = mod(position * box + drift - cameraPosition, box) - box * 0.5 + cameraPosition;
          vec4 m = viewMatrix * vec4(p, 1.0);
          float d = -m.z, odd = fract(position.x * 57.0);
          vG = step(0.8, odd) * uDark * (0.5 + 0.5 * sin(uTime * (0.7 + odd) + position.y * 50.0));
          vA = smoothstep(8.0, 3.0, d) * smoothstep(0.3, 1.2, d) * step(p.y, cameraPosition.y + uEyeDeep);
          gl_Position = projectionMatrix * m;
          gl_PointSize = clamp((9.0 + 15.0 * fract(position.y * 91.0) + vG * 10.0) / d, 1.0, 9.0);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uShallow, uGlow; varying float vA, vG;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          vec3 c = (uShallow * 0.7 + uGlow * 0.4 + 0.02) * 0.4 + vec3(0.1, 0.75, 0.6) * vG;
          gl_FragColor = vec4(c, (1.0 - d * d) * vA * 0.5);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    pts.frustumCulled = false; pts.renderOrder = 7;
    return pts;
  }

  private pool(env: Env): [THREE.Points, THREE.BufferAttribute] {
    const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(BUBBLES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BUBBLES * 3), 3));
    g.setAttribute('drop', a);
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...env.u, ...underUniforms(env) }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 drop; varying float vD; void main() { vec4 m = viewMatrix * vec4(drop.xyz, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; gl_PointSize = drop.w <= 0.0 ? 0.0 : clamp(drop.w * 1500.0 / -m.z, 1.5, 70.0); }',
      fragmentShader: /* glsl */ `uniform vec3 uShallow, uGlow, uAir; uniform float uMurk, uDark; varying float vD;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * 2.0; float d = length(p); if (d > 1.0) discard;
          // A thin bright skin, a glint from above, and hardly anything in the middle.
          float skin = smoothstep(0.55, 0.95, d) * smoothstep(1.0, 0.92, d), glint = smoothstep(0.34, 0.1, length(p - vec2(-0.25, -0.42))), under = smoothstep(0.5, 0.2, length(p - vec2(0.2, 0.55))) * 0.35;
          vec3 c = (uShallow * 1.5 + uGlow * 0.5 + 0.12 * uAir) * mix(1.0, 0.7, uDark);
          gl_FragColor = vec4(c * (0.75 + glint), (0.1 + skin * 0.7 + glint * 0.85 + under) * exp(-vD * 0.05 * uMurk));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    pts.frustumCulled = false; pts.renderOrder = 8;
    return [pts, a];
  }

  /** One bubble, `size` metres across, let go here. */
  bubble(x: number, y: number, z: number, size: number): void {
    const a = this.bubbles.array as Float32Array, i = this.next * 4;
    this.next = (this.next + 1) % BUBBLES;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = size;
    this.rise[i] = Math.random() * 6.28; this.rise[i + 1] = 0.7 + Math.sqrt(size) * 3.4; this.rise[i + 2] = 9;
    this.live = 10;
  }
  /** A gulp of air let out by somebody's mouth. */
  gulp(x: number, y: number, z: number, n: number): void { for (let k = 0; k < n; k++) this.bubble(x + (Math.random() - 0.5) * 0.25, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.25, 0.012 + Math.random() ** 2 * 0.05); }

  /** Call with the camera placed. `under` is whether the eye is, and `level` the height of the surface there. */
  update(eye: THREE.Vector3, under: boolean, level: number, sight: number, t: number, dt: number): void {
    this.group.visible = under;
    if (this.live > 0) {
      this.live -= dt;
      const a = this.bubbles.array as Float32Array, v = this.rise;
      for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 0) {
        a[i + 1] += v[i + 1] * dt; v[i] += dt * 5; v[i + 2] -= dt;
        a[i] += Math.sin(v[i]) * dt * 0.22; a[i + 2] += Math.cos(v[i] * 0.8) * dt * 0.22;
        if (a[i + 1] > level - 0.05 || v[i + 2] < 0) a[i + 3] = 0;
      }
      if (under) this.bubbles.needsUpdate = true;
    }
    if (!under) return;
    this.floor.visible = eye.y < DEEP + sight;
    this.floor.position.x = Math.round(eye.x / 10) * 10; this.floor.position.z = Math.round(eye.z / 10) * 10;
    const near = (x: number, z: number, r: number): boolean => Math.hypot(eye.x - x, eye.z - z) - r < sight;
    for (const b of this.banks) b.mesh.visible = near(b.x, b.z, b.r);
    for (const w of this.hulks) w.mesh.visible = near(w.x, w.z, 11);
    for (const p of this.patches) {
      p.mesh.visible = near(p.at.x, p.at.z, p.at.r);
      // The small things only where they can be made out.
      p.mesh.geometry.drawRange.count = Math.hypot(eye.x - p.at.x, eye.z - p.at.z) - p.at.r < 14 ? p.at.all : p.at.main;
    }
    this.shoals.update(eye, sight, t, dt);
  }
  /** Everything at once, for drawing each material before play. */
  all(): void { this.group.visible = true; for (const o of this.group.children) o.visible = true; }
}

function bank(b: (typeof BANKS)[number]): THREE.BufferGeometry {
  const seg = 56, rows = 18, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), d = new THREE.Color(), n1 = lattice(16, 131), n2 = lattice(32, 132);
  for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) {
    const g = (i / seg) * 6.28319, out = (b.r + b.skirt) * (j / rows) ** 1.1, x = b.x + Math.sin(g) * out, z = b.z + Math.cos(g) * out, a = n1(x * 0.1 + 30, z * 0.1 + 30);
    // The last ring goes just under the floor, so no seam shows.
    pos.push(x, j === rows ? DEEP - 1 : seaBed(x, z), z);
    c.setHex(0xd9c493).lerp(d.setHex(0x6f8a68), smoothstep(0.45, 0.75, a) * 0.6).lerp(d.setHex(0xa89368), clamp((out - b.r) / b.skirt, 0, 1) * 0.6).multiplyScalar(0.85 + n2(x * 0.4 + 50, z * 0.4 + 50) * 0.3);
    col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, p = j * seg + i, q = j * seg + k; idx.push(p, p + seg, q, q, p + seg, q + seg); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
