import * as THREE from 'three';
import { HERO, IRON, RAIDER, WHALE, WORK, foeOf, ironAt, ironAway, onFoe, type Vec3, type Work } from '@dreadmates/shared';
import { Builder, type V } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { submerge } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, workOf } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), ALONG = new THREE.Vector3(0, 0, 1);
/** Irons that can be seen at once, how long our own waits for the server's word, and metres of line to the cask. */
const IRONS = 4, WAITS = 1.1, LINE = 9;
const SLATE = 0x4a626c, PALE = 0xb9bdaa;

interface Flight { on: boolean; slot: number; sure: boolean; born: number; late: number; from: Vec3; v: Vec3 }

/** An iron as long as a man, its head at the origin and its shaft out behind along -z. */
function iron(): THREE.BufferGeometry {
  const b = new Builder();
  b.color(0xc9d2d6); b.spin([0, 0, -0.26], [0, 0, 1], [[0, 0.012], [0.03, 0.085], [0.3, 0.004]], 6); b.bar([0, 0, -0.85], [0, 0, -0.24], 0.02, 0.016, 6);
  b.color(0x9a6c3e); b.bar([0, 0, -2.3], [0, 0, -0.8], 0.042, 0.05, 6); b.color(0xd8402c); b.bar([0, 0, -1.2], [0, 0, -0.84], 0.066, 0.066, 6); b.color(0xf0e3c4); b.bar([0, 0, -2.3], [0, 0, -1.9], 0.062, 0.062, 6);
  return b.build();
}
function cask(): THREE.BufferGeometry {
  const b = new Builder();
  b.color(0xb8453a); b.spin([0, 0, -0.55], [0, 0, 1], [[0, 0], [0, 0.34], [0.28, 0.43], [0.82, 0.43], [1.1, 0.34], [1.1, 0]], 12);
  b.color(0xf0e3c4); b.bar([0, 0, -0.1], [0, 0, 0.1], 0.442, 0.442, 12, false); b.color(0x3a3f42); for (const z of [-0.36, 0.36]) b.bar([0, 0, z - 0.03], [0, 0, z + 0.03], 0.41, 0.41, 12, false);
  return b.build();
}
/** Nose up, its middle at the origin: a blunt head, a long jaw, a pale belly. */
function body(): THREE.BufferGeometry {
  const b = new Builder(), P: [number, number][] = [[0, 0.35], [1.6, 0.85], [3.6, 1.5], [6, 2.05], [8.5, 2.3], [11, 2.25], [12.4, 1.95], [13.1, 1.3], [13.4, 0]];
  b.color(SLATE); b.spin([0, -7, 0], [0, 1, 0], P, 14, [0.82, 0.88, 0.94, 1, 1.04, 1.08, 1.1, 1.12]);
  // The jaw hangs a little open, with its teeth showing.
  b.color(PALE); b.ball([0, 1.6, 1.0], 1.15, 4.6, 1.6, 10, 8); b.bar([0, 1.6, 2.35], [0, 5.5, 2.75], 0.62, 0.28, 8);
  b.color(0xf4eed8); for (let i = 0; i < 5; i++) for (const s of [1, -1]) b.bar([s * 0.32, 2.6 + i * 0.6, 2.5 + i * 0.05], [s * 0.3, 2.65 + i * 0.6, 2.15 + i * 0.05], 0.09, 0.01, 5);
  for (const s of [1, -1]) {
    b.color(SLATE, 0.8); b.bar([s * 1.9, -0.4, 0.6], [s * 3.9, -2.0, 1.2], 0.62, 0.2, 7);
    b.color(0xf0ead6); b.ball([s * 2.1, 2.2, 0.75], 0.2, 0.26, 0.26, 8, 6); b.color(0x120f12); b.ball([s * 2.24, 2.22, 0.82], 0.12, 0.17, 0.17, 7, 5);
  }
  // Old scars.
  b.color(0x93a4a8); for (const [x, y] of [[-0.9, 4.4], [-0.55, 3.9], [0.8, 3.3]]) b.bar([x, y, -2.02], [x + 0.7, y - 1.1, -2.08], 0.05, 0.02, 4);
  return b.build();
}
function tail(): THREE.BufferGeometry {
  const b = new Builder();
  b.color(SLATE); b.spin([0, -5, 0], [0, 1, 0], [[0, 1.5], [3, 1.05], [6, 0.6], [8, 0.42]], 10, [0.85, 0.95, 1]);
  for (const s of [1, -1]) {
    const p: V[] = [[0, 2.7, 0], [s * 1.7, 4.3, 0], [s * 3.7, 4.5, 0], [s * 1.6, 3.0, 0]], q = p.map(([x, y]): V => [x, y, x ? 0.08 : 0.34]), k = p.map(([x, y]): V => [x, y, x ? -0.08 : -0.34]);
    b.color(SLATE, 0.92); b.quad(q[0], q[1], q[2], q[3], [0, 0, 1]); b.color(SLATE, 0.78); b.quad(k[0], k[1], k[2], k[3], [0, 0, -1]);
    b.color(0x6f858c); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(q[i], q[j], k[j], k[i], [p[i][0] + p[j][0] - s * 3.4, p[i][1] + p[j][1] - 7.2, 0]); }
  }
  return b.build();
}

/** Marlow's irons, the cask they tow, and the whale. */
export class MarlowView implements HeroView {
  readonly group = new THREE.Group();
  private flights: Flight[] = Array.from({ length: 2 }, () => ({ on: false, slot: 0, sure: false, born: 0, late: 0, from: vec(), v: vec() }));
  private irons!: THREE.InstancedMesh; private float!: THREE.Mesh; private line!: THREE.Mesh; private beast!: THREE.Mesh; private flukes!: THREE.Mesh;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private one = new THREE.Vector3(1, 1, 1);
  private p = new THREE.Vector3(); private d = new THREE.Vector3(); private a = vec(); private b = vec();
  /** Where the cask drifts, and which iron it belongs to. */
  private drift = new THREE.Vector3(); private towed = -1;
  /** An iron is in the air, and the line runs out behind it. */
  private flying = false;
  private seen = { from: -1, down: false, turn: 0 };

  make(env: Env): void {
    const wood = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), env), rope = new Builder();
    rope.color(0xcbb489); rope.bar([0, 0, 0], [0, 0, 1], 0.03, 0.03, 4, false);
    this.irons = new THREE.InstancedMesh(iron(), wood, IRONS); this.irons.frustumCulled = false; this.irons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.float = new THREE.Mesh(cask(), wood); this.line = new THREE.Mesh(rope.build(), wood); this.beast = new THREE.Mesh(body(), wood); this.flukes = new THREE.Mesh(tail(), wood);
    this.irons.castShadow = this.beast.castShadow = this.flukes.castShadow = true;
    for (const o of [this.irons, this.float, this.line, this.beast, this.flukes]) { o.visible = false; this.group.add(o); }
  }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot((m.x ?? v.eye.x) - v.eye.x, (m.z ?? v.eye.z) - v.eye.z), { fx } = v.fight;
    if (k === 'throw') {
      const own = m.slot === v.net.slot ? this.flights.find((f) => f.on && !f.sure) : undefined, f = own ?? this.cast(m.slot, m.t);
      f.sure = true; f.late = own ? Math.max(0, Math.min(1, m.t - f.born)) : 0; Object.assign(f.from, { x: m.x, y: m.y, z: m.z }); Object.assign(f.v, { x: m.vx, y: m.vy, z: m.vz });
      if (!own) this.heft(v, far);
    } else if (k === 'bit') {
      for (const f of this.flights) if (f.slot === m.slot) f.on = false;
      if (m.on === 'sea') { v.spray.splash(m.x, 0.1, m.z, 4, 18); v.audio.play(far, 30, (g, a) => a.hiss(0.3 * g, 1400, 500, 0.3, 0, 'bandpass')); }
      else if (m.on === 'flesh') {
        for (let i = 0; i < 9; i++) fx.puffAt(m.x + off(0.3), m.y, m.z + off(0.3), off(3.4), r() * 2, off(3.4), 0.24, 0.6, 0, 0.8);
        v.audio.play(far, 40, (g, a) => { a.tone(0.55 * g, 190, 60, 0.16, 0, 'triangle'); a.hiss(0.4 * g, 2200, 400, 0.1); a.tone(0.2 * g, 96, 92, 0.7, 0.06, 'sawtooth'); });
      } else if (m.on !== 'gone') {
        for (let i = 0; i < 9; i++) { fx.sparkAt(m.x, m.y, m.z, off(6), r() * 4, off(6), 0.09, 0.5); fx.puffAt(m.x, m.y, m.z, off(4), r() * 2.4, off(4), 0.3, 0.8, 0, 0.8); }
        // A knock, and the shaft sings in the wood.
        v.audio.play(far, 60, (g, a) => { a.tone(0.7 * g, 210, 74, 0.12, 0, 'triangle'); a.hiss(0.5 * g, 1800, 300, 0.1); a.tone(0.16 * g, 143, 138, 0.9, 0.05, 'sawtooth'); if (m.on === 'hull') a.hiss(0.22 * g, 3400, 900, 1.1, 0.15, 'bandpass'); });
      }
    } else if (k === 'cut') v.audio.play(20, 60, (g, a) => { a.tone(0.4 * g, 520, 90, 0.18, 0, 'sawtooth'); a.hiss(0.3 * g, 3000, 700, 0.2); });
    else if (k === 'breach') {
      v.fight.shake = Math.max(v.fight.shake, Math.max(0.15, 1.3 - far / 60));
      for (let i = 0; i < 4; i++) v.spray.splash(m.x + off(5), 0.2, m.z + off(5), 11 + r() * 5, 60);
      for (let i = 0; i < 30; i++) { const a = r() * 6.28, s = 3 + r() * 7; fx.puffAt(m.x + Math.cos(a) * 3, 0.6, m.z + Math.sin(a) * 3, Math.cos(a) * s, 3 + r() * 7, Math.sin(a) * s, 1.4 + r(), 1.4 + r(), 0.25, 0.75); }
      v.audio.play(far, 150, (g, a) => { a.hiss(1 * g, 420, 90, 1.7); a.hiss(0.7 * g, 2600, 500, 1.3, 0.05, 'bandpass'); a.tone(0.8 * g, 74, 30, 1.1); if (m.n) for (const t of [0, 0.09, 0.2, 0.33]) a.tone(0.35 * g, 240 - t * 200, 70, 0.14, t, 'square'); this.song(a, 0.32 * g, 0.35); });
    } else if (k === 'slap') {
      v.fight.shake = Math.max(v.fight.shake, Math.max(0, 0.9 - far / 60));
      for (let i = 0; i < 3; i++) v.spray.splash(m.x + off(6), 0.2, m.z + off(6), 9, 50);
      v.audio.play(far, 130, (g, a) => { a.tone(1 * g, 120, 34, 0.5); a.hiss(0.9 * g, 1900, 200, 0.7); });
    }
  }
  ult(k: string, _m: unknown, v: View): void { if (k === 'call') v.audio.play(20, 90, (g, a) => this.song(a, 0.3 * g, 0.5)); }
  /** A long call from under the sea, that bends up and then down. */
  private song(a: Parameters<Parameters<View['audio']['play']>[2]>[1], g: number, wait: number): void {
    for (const [k, l] of [[1, 1], [2.01, 0.4], [3.02, 0.16]]) { a.tone(g * l, 88 * k, 176 * k, 0.8, wait, 'sine'); a.tone(g * l, 176 * k, 66 * k, 1.3, wait + 0.75, 'sine'); }
  }
  private heft(v: View, far: number): void { v.audio.play(far, 20, (g, a) => { a.hiss(0.4 * g, 500, 2600, 0.2, 0, 'bandpass'); a.tone(0.25 * g, 150, 88, 0.2, 0, 'sawtooth'); }); }
  private cast(slot: number, t: number): Flight { const f = this.flights.find((o) => !o.on) ?? this.flights[0]; f.on = true; f.slot = slot; f.sure = false; f.born = t; f.late = 0; return f; }

  draw(v: View): void { this.throwing(v); this.stuck(v); this.whale(v); }

  private throwing(v: View): void {
    if (v.press && v.net.self.hero === HERO.MARLOW) { const f = this.cast(v.net.slot, v.t); Object.assign(f.from, v.eye); f.from.y -= 0.1; ironAway(v.look, f.v); this.heft(v, 0); }
    this.count = 0; this.flying = false;
    for (const f of this.flights) {
      if (!f.on) continue;
      const since = v.t - f.born, age = Math.max(0, since - f.late * Math.min(1, since / 0.4));
      if (since > IRON.life + 0.3 || (!f.sure && since > WAITS)) { f.on = false; continue; }
      ironAt(f.from, f.v, age, this.a); ironAt(f.from, f.v, age + 0.03, this.b);
      this.p.set(this.a.x, this.a.y, this.a.z); this.d.set(this.b.x - this.a.x, this.b.y - this.a.y, this.b.z - this.a.z).normalize();
      this.lay(this.p, this.d);
      // Its line whips out behind it, and a little spray off that, so the eye can follow where it goes.
      this.flying = true; ironAt(f.from, f.v, Math.max(0, age - 0.24), this.b);
      const { line, d, p } = this; p.addScaledVector(d, -2.2); d.set(this.b.x - p.x, this.b.y - p.y, this.b.z - p.z); const long = d.length() || 1; d.divideScalar(long);
      line.position.copy(p); line.quaternion.setFromUnitVectors(ALONG, d); line.scale.set(1.5, 1.5, long);
      // Not before our own eyes, where one puff is a fog.
      if (age > 0.2 && r() < v.dt * 45) v.fight.fx.puffAt(p.x, p.y, p.z, 0, 0.1, 0, 0.13, 0.5, 0.2, 0.5);
    }
  }
  private count = 0;
  private lay(at: THREE.Vector3, way: THREE.Vector3): void { if (this.count < IRONS) this.irons.setMatrixAt(this.count++, this.m.compose(at, this.q.setFromUnitVectors(ALONG, way), this.one)); }

  /** Those that have bitten, and the cask. */
  private stuck(v: View): void {
    const works = v.net.voyage.works; let cask: Work | undefined;
    if (works) for (let i = 0; i < works.length; i++) {
      const w = works[i];
      if (w.kind !== WORK.IRON || v.t < w.from) continue;
      inWorld(v, w.frame, w.x, w.y, w.z, this.p);
      const f = onFoe(w.frame) ? v.fight.foes[foeOf(w.frame)] : undefined;
      if (w.n) {
        // Through his coat and into the planks.
        this.d.set(0.25, -0.86, 0.35).normalize(); this.p.y -= 0.75 - 0.02 * Math.sin(v.clock * 40) * Math.max(0, 1 - (v.t - w.from) * 2); this.lay(this.p, this.d);
      } else if (f) {
        cask = w; const s = w.x < 0 ? 1 : -1, h = f.pose.heading;
        this.d.set(Math.cos(h) * s, -0.12, -Math.sin(h) * s).normalize(); this.lay(this.p, this.d);
        this.tow(v, w, this.p.addScaledVector(this.d, -1.9), f.pose.heading, s);
      }
    }
    this.float.visible = !!cask; this.line.visible = !!cask || this.flying; if (!cask) this.towed = -1;
    for (let i = this.count; i < IRONS; i++) this.irons.setMatrixAt(i, GONE);
    this.irons.visible = this.count > 0; if (this.count) this.irons.instanceMatrix.needsUpdate = true;
  }
  private tow(v: View, w: Work, end: THREE.Vector3, heading: number, side: number): void {
    const { drift, d } = this;
    if (this.towed !== w.from) { this.towed = w.from; drift.set(end.x - Math.cos(heading) * side * 3, 0, end.z + Math.sin(heading) * side * 3); v.spray.splash(drift.x, 0.1, drift.z, 5, 26); }
    // It is dragged when the line is taut, and otherwise lies where it is.
    d.set(drift.x - end.x, 0, drift.z - end.z); const gap = d.length();
    if (gap > LINE) { d.multiplyScalar(LINE / gap); if (r() < v.dt * 24) v.spray.splash(drift.x, 0.1, drift.z, 2.4, 3); drift.x = end.x + d.x; drift.z = end.z + d.z; }
    drift.y = v.sea.height(drift.x, drift.z) + 0.12;
    this.float.position.copy(drift); this.float.rotation.set(Math.sin(v.clock * 2.1) * 0.15, Math.atan2(d.x, d.z), Math.sin(v.clock * 1.6) * 0.3);
    d.copy(drift).sub(end); const long = d.length() || 1; d.divideScalar(long);
    this.line.position.copy(end); this.line.quaternion.setFromUnitVectors(ALONG, d); this.line.scale.set(1, 1, long);
  }

  private whale(v: View): void {
    const w = workOf(v, WORK.WHALE), { beast, flukes, seen } = this;
    for (const f of v.fight.foes) f.whale = w;
    const age = w ? v.t - w.from : -1;
    if (!w || age < 0) { beast.visible = flukes.visible = false; return; }
    // Beside her keel, not through it, and on the side towards our own ship, where we can see it.
    if (seen.from !== w.from) { seen.from = w.from; seen.down = false; seen.turn = (v.pose.x - w.x) * Math.cos(w.yaw) - (v.pose.z - w.z) * Math.sin(w.yaw) < 0 ? Math.PI : 0; }
    const yaw = w.yaw + seen.turn, sin = Math.sin(yaw), cos = Math.cos(yaw), out = RAIDER.beam + 1.6, x = w.x + cos * out, z = w.z - sin * out;
    if (age < WHALE.rises) {
      // The sea goes dark and boils over it: this is where it will be.
      if (r() < v.dt * 40) { const a = r() * 6.28, s = r() * WHALE.full; v.spray.splash(w.x + Math.cos(a) * s, 0.1, w.z + Math.sin(a) * s, 1.5 + age * 3, 5); }
      if (r() < v.dt * 14) v.wake.puck(w.x + off(8), w.z + off(8), 0, 0, 1.4 + age, 0.7, 1.4);
    }
    const up = age - WHALE.rises + 0.12;
    beast.visible = up > -0.1 && up < 2.7;
    if (beast.visible) {
      const rise = Math.min(1, Math.max(0, up / 0.6)), fall = Math.max(0, (up - 0.95) / 1.5), ease = 1 - (1 - rise) ** 2, lean = -0.12 - 1.25 * Math.min(1, fall) ** 2;
      beast.position.set(x + cos * fall * 3, -13 + ease * 17 - fall * fall * 9, z - sin * fall * 3);
      beast.quaternion.setFromEuler(this.e.set(0, yaw + Math.PI / 2, 0)).multiply(this.q.setFromAxisAngle(XWARD, -lean));
      if (up > 0 && r() < v.dt * 60) v.spray.splash(beast.position.x + off(4), beast.position.y + 2 + r() * 5, beast.position.z + off(4), 2, 3);
      if (!seen.down && fall > 0.85) { seen.down = true; for (let i = 0; i < 4; i++) v.spray.splash(x + cos * (4 + i * 2), 0.2, z - sin * (4 + i * 2), 8, 36); }
    }
    const t = age - (WHALE.slap - 0.9);
    flukes.visible = t > 0 && t < 2.1;
    if (flukes.visible) {
      const rise = Math.min(1, t / 0.55), hit = Math.min(1, Math.max(0, (t - 0.6) / 0.3)), sink = Math.max(0, t - 1.05);
      flukes.position.set(x + cos * 1.5, -5 + rise * 6.5 - sink * 8, z - sin * 1.5);
      // It leans away, and then comes down across her.
      flukes.quaternion.setFromEuler(this.e.set(0, yaw + Math.PI / 2, 0)).multiply(this.q.setFromAxisAngle(XWARD, 0.35 * rise * (1 - hit) - 1.15 * hit * hit));
    }
  }
}
const XWARD = new THREE.Vector3(1, 0, 0);
