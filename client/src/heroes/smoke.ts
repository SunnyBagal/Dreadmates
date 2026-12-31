import * as THREE from 'three';
import { FLARE, HERO, WORK, flareAt, flareAway, sees, type Vec3, type Work } from '@dreadmates/shared';
import { Builder } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { submerge } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, workOf } from './place.ts';
import { bodies } from './woes.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), WAITS = 1.1, MARKS = 10;

interface Flight { on: boolean; slot: number; sure: boolean; born: number; late: number; from: Vec3; v: Vec3 }

/** The lighthouse that is not there, on rocks that are. */
function tower(): THREE.BufferGeometry {
  const b = new Builder();
  for (const [x, z, w, h, t] of [[0, 0, 3.4, 1.5, 0], [2.8, 1.6, 1.5, 2.1, 0.3], [-2.9, 1.2, 1.7, 1.6, -0.25], [1.2, -3, 1.4, 2.5, 0.2], [-2, -2.6, 1.3, 1.2, -0.2], [4.4, -1.3, 0.9, 1.3, 0.35], [-4.6, -0.8, 0.9, 1.0, -0.3]]) {
    b.color(0x5b5652); b.bar([x, -3, z], [x + t, h * 0.55, z], w, w * 0.62, 7); b.color(0x736c65); b.bar([x + t, h * 0.55, z], [x + t * 1.6, h, z + 0.1], w * 0.62, w * 0.2, 7);
  }
  for (let i = 0; i < 5; i++) { b.color(i % 2 ? 0xb8382a : 0xeee2c6); const at = (k: number): number => 1.62 - k * 0.13; b.bar([0, 1.1 + i * 1.5, 0], [0, 2.6 + i * 1.5, 0], at(i), at(i + 1), 14, false); }
  b.color(0x2b272d); b.bar([0, 8.5, 0], [0, 8.75, 0], 1.45, 1.45, 14); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; b.bar([Math.cos(a) * 0.85, 8.75, Math.sin(a) * 0.85], [Math.cos(a) * 0.85, 10.2, Math.sin(a) * 0.85], 0.05, 0.05, 4, false); }
  b.bar([0, 10.2, 0], [0, 11.5, 0], 1.15, 0.05, 12); b.color(0xffd070, 3); b.ball([0, 9.45, 0], 0.6, 0.62, 0.6, 12, 8);
  return b.build();
}
/** Two shafts of light, bright at the lamp and nothing at their ends. */
function shafts(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], at: number[] = [];
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI, n = pos.length / 3, c = Math.cos(a), q = Math.sin(a);
    // Flat blades through one line, so it is a beam from wherever it is seen.
    for (const [x, w, g] of [[0.6, 0.25, 0.5], [34, 4.2, 0]]) for (const k of [-1, 0, 1]) { pos.push(s * x, 9.45 - x * 0.05 + q * w * k, c * w * k); const m = k ? 0 : g; col.push(1, 0.78, 0.4, m); }
    for (const [u, v, w] of [[0, 1, 3], [1, 4, 3], [1, 2, 4], [2, 5, 4]]) at.push(n + u, n + v, n + w);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(at);
  return g;
}
/** A round of light that fades to nothing at its rim. */
function halo(): THREE.BufferGeometry {
  const pos = [0, 0, 0], col = [1, 0.96, 0.82, 1], at: number[] = [], N = 28, R: [number, number][] = [[0.1, 1], [0.17, 0.85], [0.42, 0.4], [1, 0]];
  R.forEach(([k, a], j) => { for (let i = 0; i < N; i++) { const g = i / N * Math.PI * 2, o = 1 + j * N; pos.push(Math.cos(g) * k, Math.sin(g) * k, 0); col.push(1, [0.86, 0.46, 0.2, 0.12][j], [0.55, 0.12, 0.05, 0.03][j], a); const n = (i + 1) % N; if (!j) at.push(0, o + i, o + n); else at.push(o - N + i, o + i, o + n, o - N + i, o + n, o - N + n); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(at);
  return g;
}
/** Somebody's outline, head and shoulders and all, flat and facing us. */
function outline(): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(-0.2, 0); s.lineTo(-0.24, 0.75); s.lineTo(-0.42, 0.78); s.lineTo(-0.34, 1.3); s.lineTo(-0.12, 1.38); s.absarc(0, 1.58, 0.21, Math.PI * 1.25, -Math.PI * 0.25, true); s.lineTo(0.34, 1.3); s.lineTo(0.42, 0.78); s.lineTo(0.24, 0.75); s.lineTo(0.2, 0); s.closePath();
  return new THREE.ShapeGeometry(s, 5);
}

/** Smoke's flare, whoever it shows up, how it dazzles us, and the false beacon. */
export class SmokeView implements HeroView {
  readonly group = new THREE.Group();
  private flights: Flight[] = Array.from({ length: 2 }, () => ({ on: false, slot: 0, sure: false, born: 0, late: 0, from: vec(), v: vec() }));
  private marks: THREE.InstancedMesh; private halo: THREE.Mesh; private lamp: THREE.Mesh;
  private house!: THREE.Mesh; private beam: THREE.Mesh;
  private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private a = vec(); private q = new THREE.Quaternion(); private flat = new THREE.Euler(0, 0, 0, 'YXZ');
  private veil: HTMLDivElement; private white = 0; private burning = -1; private spent = 0;
  private spell = { from: -1, dark: 0, x: 0, z: 0, on: false };

  constructor() {
    const mark = (color: number, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    this.marks = new THREE.InstancedMesh(outline(), mark(0xffa726, 0.5), MARKS); this.marks.renderOrder = 18;
    const glow = (g: THREE.BufferGeometry): THREE.Mesh => { const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); o.renderOrder = 7; o.visible = false; this.group.add(o); return o; };
    this.beam = glow(shafts()); this.halo = glow(halo()); this.lamp = glow(this.halo.geometry);
    this.marks.frustumCulled = false; this.marks.visible = false; this.marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.marks);
    this.veil = Object.assign(document.createElement('div'), { className: 'glare' });
    Object.assign(this.veil.style ?? {}, { position: 'fixed', inset: '0', background: '#fff6dc', opacity: '0', pointerEvents: 'none', zIndex: '3' });
    document.body?.append?.(this.veil);
  }
  make(env: Env): void { this.house = new THREE.Mesh(tower(), submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), env)); this.house.castShadow = true; this.house.visible = false; this.group.add(this.house); }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot(m.x - v.eye.x, m.z - v.eye.z), { fx } = v.fight;
    if (k === 'throw') {
      const own = m.slot === v.net.slot ? this.flights.find((f) => f.on && !f.sure) : undefined, f = own ?? this.cast(m.slot, m.t);
      f.sure = true; f.late = own ? Math.max(0, Math.min(1, m.t - f.born)) : 0; Object.assign(f.from, { x: m.x, y: m.y, z: m.z }); Object.assign(f.v, { x: m.vx, y: m.vy, z: m.vz });
      if (!own) this.strike(v, far);
    } else if (k === 'burst') {
      for (const f of this.flights) if (f.slot === m.slot) f.on = false;
      for (let i = 0; i < 46; i++) { const a = r() * 6.283, up = off(2), s = 5 + r() * 6; fx.sparkAt(m.x, m.y, m.z, Math.cos(a) * s, up * 4 + 2, Math.sin(a) * s, 0.09, 0.5 + r() * 0.7); }
      // A white burst, and by day that is what is seen first.
      for (let i = 0; i < 12; i++) { const a = r() * 6.283; fx.puffAt(m.x, m.y, m.z, Math.cos(a) * 3.4, off(3), Math.sin(a) * 3.4, 0.5, 1.4, 0.3, 0.8); }
      v.audio.play(far, 70, (g, a) => { a.tone(0.6 * g, 340, 80, 0.2, 0, 'triangle'); a.hiss(0.7 * g, 5200, 1400, 0.6, 0, 'highpass'); for (const n of [1568, 2093, 2637]) a.tone(0.09 * g, n, n * 0.995, 1.6, 0.05, 'sine'); });
    } else if (k === 'wreck') {
      v.fight.shake = Math.max(v.fight.shake, Math.max(0, 0.9 - far / 70));
      for (let i = 0; i < 3; i++) v.spray.splash(m.x + off(4), 0.2, m.z + off(4), 8, 36);
      for (let i = 0; i < 16; i++) fx.puffAt(m.x + off(4), 0.6 + r() * 1.4, m.z + off(4), off(4), 1 + r() * 3, off(4), 0.7 + r() * 0.6, 1.2 + r(), -0.3, 0.75);
      // Timber on stone, for longer than anybody likes.
      v.audio.play(far, 130, (g, a) => { a.tone(0.9 * g, 110, 38, 0.6); a.hiss(0.8 * g, 900, 180, 1.3, 0, 'bandpass'); for (let i = 0; i < 7; i++) a.tone(0.26 * g, 260 - i * 18, 90, 0.12, 0.08 + i * 0.13 + r() * 0.04, 'square'); });
    } else if (k === 'hit') { for (let i = 0; i < 14; i++) fx.sparkAt(m.x, m.y, m.z, off(9), r() * 6, off(9), 0.09, 0.8); v.audio.play(far, 100, (g, a) => { a.hiss(0.6 * g, 4200, 900, 0.4, 0, 'highpass'); for (let i = 0; i < 4; i++) a.tone(0.14 * g, 1800 + r() * 1500, 900, 0.15, i * 0.05, 'triangle'); }); }
  }
  ult(k: string, _m: unknown, v: View): void {
    // A bell under the light, a little out of tune.
    if (k === 'on') v.audio.play(20, 90, (g, a) => { for (const t of [0, 0.75, 1.5]) for (const [n, l] of [[392, 0.3], [933, 0.14], [1171, 0.09]]) a.tone(l * g, n, n * 0.996, 1.3, t, 'sine'); });
  }
  private strike(v: View, far: number): void { v.audio.play(far, 18, (g, a) => { a.hiss(0.4 * g, 3000, 6400, 0.16, 0, 'highpass'); a.hiss(0.3 * g, 600, 2200, 0.2, 0.06, 'bandpass'); }); }
  private cast(slot: number, t: number): Flight { const f = this.flights.find((o) => !o.on) ?? this.flights[0]; f.on = true; f.slot = slot; f.sure = false; f.born = t; f.late = 0; return f; }

  draw(v: View): void { this.halo.visible = this.lamp.visible = false; this.throwing(v); this.flare(v); this.beacon(v); }
  /** A round of light that faces us. */
  private shine(v: View, o: THREE.Mesh, x: number, y: number, z: number, size: number): void { o.visible = true; o.position.set(x, y, z); o.quaternion.copy(v.camera.quaternion); o.scale.setScalar(size); }

  private throwing(v: View): void {
    if (v.press && v.net.self.hero === HERO.SMOKE) { const f = this.cast(v.net.slot, v.t); Object.assign(f.from, v.eye); flareAway(v.look, f.v); this.strike(v, 0); }
    for (const f of this.flights) {
      if (!f.on) continue;
      const since = v.t - f.born, age = Math.max(0, since - f.late * Math.min(1, since / 0.4));
      if (since > FLARE.fuse + 0.5 || (!f.sure && since > WAITS)) { f.on = false; continue; }
      const a = flareAt(f.from, f.v, age, this.a);
      this.shine(v, this.halo, a.x, a.y, a.z, 0.3 + Math.min(1.2, age * 3));
      // The smoke of its fuse draws the arc on the sky, and it sheds sparks, once it is far enough off: close to our eyes a puff is a fog, and by night one spark is a ball of fire.
      const clear = Math.hypot(a.x - v.eye.x, a.y - v.eye.y, a.z - v.eye.z) > 5;
      if (clear && r() < v.dt * 45) v.fight.fx.puffAt(a.x, a.y, a.z, 0, 0.3, 0, 0.16, 0.9, 0.3, 0.7);
      if (clear && r() < v.dt * 50) v.fight.fx.sparkAt(a.x, a.y, a.z, off(1.5), off(1.5), off(1.5), 0.08, 0.35);
    }
  }
  private flare(v: View): void {
    const w = workOf(v, WORK.FLARE), on = w !== undefined && v.t >= w.from; let shown = 0, stare = 0;
    if (on) {
      const at = inWorld(v, w.frame, w.x, w.y, w.z, this.p), { x, y, z } = at, left = w.until - v.t, age = v.t - w.from, k = Math.min(1, left / 1.2) * (1 + 1.6 * Math.exp(-age * 5)), beat = 0.92 + 0.08 * Math.sin(v.clock * 31) + 0.05 * Math.sin(v.clock * 17);
      this.shine(v, this.halo, x, y, z, 4.6 * k * beat);
      if (r() < v.dt * 40) v.fight.fx.sparkAt(x + off(0.4), y - 0.2, z + off(0.4), off(1.2), -1 - r() * 1.5, off(1.2), 0.07, 0.8 + r() * 0.8);
      // By day it is the smoke that shows where it hangs.
      if (r() < v.dt * 12) v.fight.fx.puffAt(x, y + 0.5, z, off(0.4), 1.6, off(0.4), 0.5, 2.6, 0.5, 0.75);
      bodies(v, (b) => {
        if (shown >= MARKS || Math.hypot(b.x - x, b.y - y, b.z - z) > FLARE.marks) return;
        const size = b.tall / 1.79;
        this.marks.setMatrixAt(shown++, this.m.compose(this.s.set(b.x, b.y, b.z), this.q.setFromEuler(this.flat.set(0, Math.atan2(v.camera.position.x - b.x, v.camera.position.z - b.z), 0)), this.p.setScalar(size)));
      });
      // It is no kinder to our own eyes: look straight at it, and there is nothing else to see for a moment. Once.
      if (this.burning !== w.from) { this.burning = w.from; this.spent = 0; }
      const dx = x - v.eye.x, dy = y - v.eye.y, dz = z - v.eye.z, far = Math.hypot(dx, dy, dz) || 1, facing = (dx * v.look.x + dy * v.look.y + dz * v.look.z) / far;
      if (v.awake && this.spent < FLARE.glare && facing > 0.93 && far < 26 && sees(v.eye, x, y, z)) { stare = (facing - 0.93) * 9 * (1 - far / 40); this.spent += v.dt; }
    }
    for (let i = shown; i < MARKS; i++) this.marks.setMatrixAt(i, GONE);
    this.marks.visible = shown > 0; if (shown) this.marks.instanceMatrix.needsUpdate = true;
    const was = this.white; this.white += (Math.min(0.6, stare) - was) * (1 - Math.exp(-v.dt * (stare > was ? 14 : 1.8)));
    if (this.white < 0.004) this.white = 0;
    if (this.white !== was) this.veil.style.opacity = this.white.toFixed(3);
  }

  private beacon(v: View): void {
    const w = workOf(v, WORK.BEACON), { house, beam, spell } = this;
    if (!w || v.t < w.from) {
      if (spell.on) { spell.on = false; for (let i = 0; i < 22; i++) v.fight.fx.puffAt(spell.x + off(5), r() * 10, spell.z + off(5), off(2), 0.8 + r(), off(2), 1.6 + r(), 1.8 + r(), 0, 0.7); v.audio.play(Math.hypot(spell.x - v.eye.x, spell.z - v.eye.z), 100, (g, a) => a.hiss(0.5 * g, 2400, 240, 1, 0, 'bandpass')); }
      house.visible = beam.visible = false; return;
    }
    if (!spell.on) { spell.on = true; spell.x = w.x; spell.z = w.z; for (let i = 0; i < 26; i++) v.fight.fx.puffAt(w.x + off(8), r() * 5, w.z + off(8), off(3), 1 + r() * 2, off(3), 2 + r(), 1.8 + r(), 0.1, 0.7); }
    this.stand(v, w);
  }
  private stand(v: View, w: Work): void {
    const { house, beam } = this, rise = 1 - Math.pow(1 - Math.min(1, (v.t - w.from) / 0.8), 3), dim = w.n / 3;
    house.visible = beam.visible = true;
    house.position.set(w.x, (rise - 1) * 12, w.z); beam.position.copy(house.position);
    beam.rotation.y = v.clock * 1.5; (beam.material as THREE.MeshBasicMaterial).opacity = rise * (0.35 + 0.65 * dim) * (dim < 1 && Math.sin(v.clock * 37) > 0.75 ? 0.3 : 1);
    this.shine(v, this.lamp, w.x, house.position.y + 9.45, w.z, (4 + 0.3 * Math.sin(v.clock * 9)) * rise);
    if (r() < v.dt * 16) { const a = r() * 6.283; v.spray.splash(w.x + Math.cos(a) * 5, 0.2, w.z + Math.sin(a) * 5, 2.6, 4); }
  }
}
