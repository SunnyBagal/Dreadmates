import * as THREE from 'three';
import { TRIM_MAX, lerp } from '@dreadmates/shared';
import type { V } from './build.ts';

/** Tarred standing rigging, and paler hemp for what is hauled on. */
export const TARRED = 0x1f1915, HEMP = 0x6f5c42, BLOCK = 0x3a281a;
/** What hangs within arm's length of your eye is not drawn, or a rope or a sail you walk past would shut out the view. */
const OFF_THE_EYE = 'if (dot(vViewPosition, vViewPosition) < 0.8) discard;';
/** An end that goes with a yard: how much of the yard's swing it takes, and how far it rises when the sail comes in. One that is `loose` is taken in with its sail, to its other end. */
export interface End { swing?: number; lift?: number; loose?: boolean }

/**
 * All the lines of a ship in one piece. Each stretch is one flat strip that always turns its face to you and is lit as if it
 * were round, so a rope costs two triangles. Far off it is never drawn thinner than a dot, or it would break up and crawl.
 */
export class Ropes {
  private here: number[] = []; private there: number[] = []; private turn: number[] = []; private edge: number[] = []; private colour: number[] = []; private index: number[] = [];
  private c = new THREE.Color();

  /** One straight stretch from `a` to `b`, `r` metres thick through half. `z` is the mast its moving ends turn about. */
  line(a: V, b: V, r: number, hex = TARRED, z = 0, from: End = {}, to: End = {}): this {
    const at = this.here.length / 3;
    this.c.setHex(hex);
    for (const [p, q, e, f, way] of [[a, b, from, to, 1], [b, a, to, from, -1]] as const) for (const side of [1, -1]) {
      this.here.push(...p); this.there.push(...q); this.turn.push(z, e.swing ?? 0, f.swing ?? 0, r);
      this.edge.push(side * way, e.loose ? -99 : e.lift ?? 0, f.loose ? -99 : f.lift ?? 0); this.colour.push(this.c.r, this.c.g, this.c.b);
    }
    this.index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    return this;
  }
  /** A slack line, hanging `sag` metres below straight in the middle. */
  slack(a: V, b: V, sag: number, r: number, hex = HEMP, parts = 5): this {
    const p = (t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)];
    for (let i = 0; i < parts; i++) this.line(p(i / parts), p((i + 1) / parts), r, hex);
    return this;
  }
  /** Shrouds from the ship's side up to one place on the mast, with ratlines to climb by. `side` is where each is made fast, from first to last. */
  shrouds(foot: V[], top: V, r: number, gap: number): this {
    const at = (p: V, t: number): V => [lerp(p[0], top[0], t), lerp(p[1], top[1], t), lerp(p[2], top[2], t)];
    for (const p of foot) { this.line(p, top, r); this.line(at(p, 0.004), at(p, 0.03), r * 3.2, BLOCK); }
    const first = foot[0], last = foot[foot.length - 1], tall = top[1] - first[1], n = Math.floor(tall * 0.94 / gap);
    for (let i = 1; i <= n; i++) this.line(at(first, 0.035 + i / n * 0.9), at(last, 0.035 + i / n * 0.9), r * 0.6);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [['position', this.here, 3], ['there', this.there, 3], ['turn', this.turn, 4], ['edge', this.edge, 3], ['color', this.colour, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n));
    g.setIndex(this.index);
    g.computeBoundingSphere(); g.boundingSphere!.radius += 2;
    return g;
  }
}

/** Ropes and their shader. `uTrim` swings the ends that go with the yards. */
export class RopesMesh {
  readonly mesh: THREE.Mesh;
  private u = { uTrim: { value: 0 }, uSet: { value: 1 } };
  constructor(ropes: Ropes) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
        attribute vec3 there, edge; attribute vec4 turn; uniform float uTrim, uSet; varying float vEdge, vThin; varying vec3 vSide;
        vec3 swung(vec3 p, float by, float lift) { float a = uTrim * by, c = cos(a), s = sin(a), z = p.z - turn.x; return vec3(p.x * c + z * s, p.y + lift * (1.0 - uSet), z * c - p.x * s + turn.x); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <project_vertex>', /* glsl */ `
        vec4 mvPosition = modelViewMatrix * vec4(edge.y < -50.0 ? mix(there, position, max(uSet, 0.01)) : swung(position, turn.y, edge.y), 1.0);
        vec3 far = (modelViewMatrix * vec4(edge.z < -50.0 ? there : swung(there, turn.z, edge.z), 1.0)).xyz;
        vSide = normalize(cross(far - mvPosition.xyz, mvPosition.xyz) + vec3(1e-6)) * edge.x;
        // Half a dot at least, whatever the lens. Finer than that it fades instead.
        float dot1 = max(0.0, -mvPosition.z) / projectionMatrix[1][1] * 0.0011;
        float wide = max(turn.w, dot1);
        vThin = clamp(turn.w / wide * 1.5, 0.0, 1.0); vEdge = edge.x > 0.0 ? 1.0 : -1.0;
        mvPosition.xyz += vSide * wide;
        gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin; varying vec3 vSide;')
        .replace('#include <map_fragment>', `#include <map_fragment>\n${OFF_THE_EYE} if (vThin < 0.08) discard; diffuseColor.a = vThin;`)
        // Lit as a round thing: outwards at its edges, towards you in the middle.
        .replace('#include <normal_fragment_maps>', 'normal = normalize(vSide * 0.9 + normalize(vViewPosition) * 0.5);');
    };
    m.customProgramCacheKey = () => 'ropes';
    this.mesh = new THREE.Mesh(ropes.build(), m);
    this.mesh.name = 'ropes';
  }
  update(trim: number, set: number): void { this.u.uTrim.value = trim * TRIM_MAX; this.u.uSet.value = set; }
}
