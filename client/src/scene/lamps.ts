import * as THREE from 'three';
import { FOES, ISLANDS, PIER, groundHeight, smoothstep, type Island } from '@dreadmates/shared';
import { SEA_LAMPS, type Env } from './env.ts';
import { shopLamps } from './shop.ts';
import { BELL } from './tollwater.ts';

/** A light that stays where it is: a lantern, or a fire. `size` 1 is a ship's lantern. */
export interface Lamp { x: number; y: number; z: number; size: number; /** Someone else draws the lantern. */ hung?: boolean; fire?: boolean; /** How many times larger than itself its glow is drawn. */ glow?: number }

/** Where the lights of an island are. Everything here follows from its own plan, so a new pier or hut is lit by itself. */
export function shoreLamps(i: Island): Lamp[] {
  const out: Lamp[] = [];
  if (i.pier) {
    for (const z of [-7.8, 7.8]) out.push({ x: i.quay.x - i.side * 0.15, y: PIER.top + 1.08, z: i.quay.z + z, size: 1 });
    // One where the pier meets the shore, to walk towards.
    const p = i.piers.posts[1];
    out.push({ x: p.x, y: PIER.top + 0.96, z: p.z, size: 0.9 });
  }
  if (i.pier || i.shoals) for (const o of i.props) {
    const x = i.x + o.x, z = i.z + o.z, y = groundHeight(x, z);
    if (o.kind === 'fire') out.push({ x, y: y + 0.42, z, size: 1.5, fire: true });
    else if (o.kind === 'belltower') out.push({ x, y: y + BELL.lamp, z, size: 1.7, hung: true });
    else if (o.kind === 'tower-watch') out.push({ x, y: y + 3.3 * o.size, z, size: 1.5 });
    else if (o.kind === 'structure-roof') out.push({ x, y: y + 1.75 * o.size, z, size: 1.1 });
  }
  // The fire in a crater: seen on the clouds of its own smoke long before the island is.
  if (i.fire) out.push({ x: i.x + i.fire.x, y: groundHeight(i.x + i.fire.x, i.z + i.fire.z) + 2.4, z: i.z + i.fire.z, size: 3.4, hung: true, glow: 2.6 });
  // The stall's own two, already hung there.
  if (i.trader) for (const [x, y, z] of shopLamps()) out.push({ x, y, z, size: 1.2, hung: true });
  return out;
}

const MOST = 32;
const v = new THREE.Vector3();

/**
 * Everything that shines at night. Only two real lights are used, and they follow you: the ship's lanterns on deck, or the
 * nearest lamp ashore. All other light is baked into the meshes, with one glow card each, seen from far beyond the haze.
 */
export class Lamps {
  readonly group = new THREE.Group();
  /** Colour of each raider's own painted lamplight. They sail dark until they are close. */
  readonly foeLights = Array.from({ length: FOES }, () => ({ value: new THREE.Color(0) }));
  /** 0 to 1: how far each has opened her lanterns. */
  readonly foeLit = this.foeLights.map(() => 0);
  private real = [new THREE.PointLight(0xffa04a, 0, 13, 1.7), new THREE.PointLight(0xffa04a, 0, 13, 1.7)];
  private shore: Lamp[] = ISLANDS.flatMap(shoreLamps);
  private at = new Float32Array(MOST * 4);
  private attr = new THREE.InstancedBufferAttribute(this.at, 4);
  private glow: THREE.Mesh; private geometry = new THREE.InstancedBufferGeometry();
  private n = 0;
  private near = new Float32Array(MOST);
  private down = 0; private under = new THREE.Matrix4();
  private lent = -1; private lentBright = 0;
  private env: Env;

  constructor(env: Env) {
    this.env = env;
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('at', this.attr);
    this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: env.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 at; uniform float uTime, uStorm, uDark; varying vec2 vP; varying float vA, vNear;
        void main() {
          vP = position.xy;
          vec4 m = viewMatrix * vec4(at.xyz, 1.0);
          float far = length(m.xyz), flick = 0.93 + 0.05 * sin(uTime * 9.0 + at.x * 3.0) + 0.04 * sin(uTime * 23.0 + at.z);
          // Never smaller than a few dots on the screen, so a light still calls to you from far out at sea.
          float size = at.w * max(1.05, far * 0.034);
          vNear = smoothstep(26.0, 5.0, far);
          vA = flick * uDark * smoothstep(0.7, 2.2, far) * exp(-far * mix(0.0026, 0.006, uStorm)) * smoothstep(760.0, 520.0, far);
          // In front of its own lantern, but still hidden by a mast or a sail.
          m.xyz *= 1.0 - min(0.35, far * 0.3) / far;
          m.xy += position.xy * size;
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying float vA, vNear;
        void main() {
          float r = length(vP); if (r > 1.0) discard;
          float edge = (1.0 - r) * (1.0 - r);
          float halo = edge * exp(-r * 3.2), core = exp(-r * r * 130.0) * (1.0 - vNear);
          gl_FragColor = vec4((vec3(1.0, 0.5, 0.17) * halo * mix(1.25, 0.75, vNear) + vec3(1.0, 0.84, 0.56) * core * 1.3) * vA, 1.0);
        }`,
    }));
    this.glow.name = 'glow';
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 8;
    this.group.add(this.glow, ...this.real);
  }

  private add(x: number, y: number, z: number, size: number): void {
    if (this.n >= MOST) return;
    this.at.set([x, y, z, size], this.n++ * 4);
  }

  /** `ours` and `theirs` are the ships' lanterns, `ship` and `foes` where each ship is: a raider we do not see is left out. `feet` is where you stand; `away` how far that is from your ship. */
  update(ours: readonly V3[], ship: THREE.Matrix4, afloat: boolean, theirs: readonly V3[], foes: readonly (THREE.Matrix4 | undefined)[], feet: THREE.Vector3, away: number, eye: THREE.Vector3, dt: number, /** You are down in a raider: where she is, and her lanterns there. */ below?: THREE.Matrix4, hung: readonly V3[] = []): void {
    const u = this.env.u, dark = this.env.dark, on = smoothstep(0.2, 0.75, dark);
    this.n = 0;
    this.glow.visible = on > 0;
    for (let i = 0; i < FOES; i++) {
      const e = foes[i]?.elements, lit = e ? 1 - smoothstep(80, 122, Math.hypot(e[12] - eye.x, e[14] - eye.z)) : 0;
      this.foeLit[i] += (lit - this.foeLit[i]) * (1 - Math.exp(-dt * 2));
      this.foeLights[i].value.copy(u.uLamplight.value).multiplyScalar(this.foeLit[i]);
    }
    if (!on) { this.real[0].intensity = this.real[1].intensity = 0; this.lentBright = 0; this.down = 0; return; }

    if (afloat) for (const l of ours) { v.set(l[0], l[1], l[2]).applyMatrix4(ship); this.add(v.x, v.y, v.z, 1); }
    for (let i = 0; i < FOES; i++) { const foe = foes[i]; if (foe && this.foeLit[i] > 0.02) for (const l of theirs) { v.set(l[0], l[1], l[2]).applyMatrix4(foe); this.add(v.x, v.y, v.z, this.foeLit[i]); } }
    for (const l of this.shore) if (Math.hypot(l.x - eye.x, l.z - eye.z) < 760) this.add(l.x, l.y, l.z, l.size * (l.glow ?? (l.hung ? 1.5 : 1)));
    this.geometry.instanceCount = this.n;
    this.attr.needsUpdate = true;

    // The real lights. One hangs at the mast. The other hangs at the stern, unless you are ashore: then the lamp nearest you borrows it, fading over.
    const [mast, stern] = this.real, flick = 0.95 + 0.05 * Math.sin(u.uTime.value * 7.3);
    const bright = afloat ? on * flick : 0;
    v.set(...ours[2]).applyMatrix4(ship);
    mast.position.copy(v); mast.intensity = 13 * bright;
    let want = -1;
    if (away > 22) { let best = 16; this.shore.forEach((l, i) => { const d = Math.hypot(l.x - feet.x, l.z - feet.z); if (d < best) { best = d; want = i; } }); } else want = -2;
    if (want !== this.lent) { this.lentBright = Math.max(0, this.lentBright - dt * 2.5); if (this.lentBright === 0) this.lent = want; }
    else this.lentBright = Math.min(1, this.lentBright + dt * 1.5);
    if (this.lent === -2) { v.set((ours[0][0] + ours[1][0]) / 2, ours[0][1] + 0.35, ours[0][2] + 0.5).applyMatrix4(ship); stern.position.copy(v); stern.intensity = 10 * bright * this.lentBright; }
    else if (this.lent >= 0) { const l = this.shore[this.lent]; stern.position.set(l.x, l.y, l.z); stern.intensity = 7 * on * l.size * flick * this.lentBright; }
    else stern.intensity = 0;

    // Down in a raider both hang there, or whatever is not painted wood would be black. They go out before they move, and come up again.
    if (below) this.under.copy(below);
    this.down = below ? Math.min(1, this.down + dt * 4) : Math.max(0, this.down - dt * 4);
    if (this.down > 0) {
      const k = Math.abs(this.down * 2 - 1);
      if (this.down < 0.5) for (const l of this.real) l.intensity *= k;
      else this.real.forEach((l, i) => { v.set(...hung[i]).applyMatrix4(this.under); l.position.copy(v); l.intensity = 3.2 * on * flick * k; });
    }

    // The sea mirrors the few that are nearest. Each fades as it is about to give up its place, so none winks out.
    for (let i = 0; i < this.n; i++) this.near[i] = Math.hypot(this.at[i * 4] - eye.x, this.at[i * 4 + 2] - eye.z);
    let cut = 190;
    for (let k = 0; k < SEA_LAMPS + 1; k++) {
      let best = -1;
      for (let i = 0; i < this.n; i++) if (this.near[i] >= 0 && (best < 0 || this.near[i] < this.near[best])) best = i;
      if (k === SEA_LAMPS) { if (best >= 0) cut = Math.min(cut, this.near[best]); break; }
      const o = u.uLamps.value[k];
      if (best < 0) { o.w = 0; continue; }
      o.set(this.at[best * 4], this.at[best * 4 + 1], this.at[best * 4 + 2], this.at[best * 4 + 3]);
      this.picked[k] = this.near[best]; this.near[best] = -1;
    }
    for (let k = 0; k < SEA_LAMPS; k++) { const o = u.uLamps.value[k]; if (o.w) o.w *= 1 - smoothstep(cut * 0.75, cut, this.picked[k]); }
  }
  private picked = new Float32Array(SEA_LAMPS);
}
type V3 = readonly [number, number, number];
