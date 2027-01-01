import * as THREE from 'three';
import { BODIES, FOES, FOE_MEN, GUARD_POSTS, HEART, HERO, PLIGHT, heartAt, type Vec3 } from '@dreadmates/shared';
import { Builder, type V } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { FIGS, FigsMesh, PERCH } from '../scene/figs.ts';
import { surface } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { bodies } from './woes.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Hearts that can be seen at once, small ones that fly about among them, and how long our own waits for the server's word. */
const HEARTS = 72, BITS = 44, WAITS = 1.1;
/** How a charmed man blushes, by lamplight and by day. */
const BLUSH = new THREE.Color(0.42, 0.05, 0.19);

interface Flight { on: boolean; slot: number; sure: boolean; born: number; late: number; from: Vec3; dir: Vec3 }
interface Bit { left: number; life: number; size: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; fall: number }

/** A plump heart, a metre across, its point down and its broad side along z. */
function heart(): THREE.BufferGeometry {
  const b = new Builder(), N = 18, rim = Array.from({ length: N }, (_, i) => { const t = (i / N) * Math.PI * 2, s = Math.sin(t); return [16 * s ** 3 / 33, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) / 33]; });
  const at = (i: number, k: number, z: number): V => [rim[i % N][0] * k, rim[i % N][1] * k, z];
  for (const [k0, z0, k1, z1, shade] of [[1, 0, 0.86, 0.13, 0.8], [0.86, 0.13, 0.5, 0.22, 1], [0.5, 0.22, 0, 0.24, 1.12]]) for (const s of [1, -1]) for (let i = 0; i < N; i++) {
    b.color(0xf0285f, shade); b.quad(at(i, k0, z0 * s), at(i + 1, k0, z0 * s), at(i + 1, k1, z1 * s), at(i, k1, z1 * s), [(rim[i][0] + rim[(i + 1) % N][0]) * 0.5, (rim[i][1] + rim[(i + 1) % N][1]) * 0.5, s]);
  }
  return b.build();
}

/** Juno's hearts: the one she throws, those over the heads of whoever has lost his own, and all that fly about when she calls for them. And Figs, on her shoulder. */
export class JunoView implements HeroView {
  readonly group = new THREE.Group();
  private figs: FigsMesh; private hearts: THREE.InstancedMesh; private count = 0;
  private flights: Flight[] = Array.from({ length: 2 }, () => ({ on: false, slot: 0, sure: false, born: 0, late: 0, from: vec(), dir: vec() }));
  private bits: Bit[] = Array.from({ length: BITS }, () => ({ left: 0, life: 1, size: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0 })); private next = 0;
  /** When each enemy was first seen to be charmed, or -1. */
  private since = new Float64Array(FOES * FOE_MEN + GUARD_POSTS.length).fill(-1);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private a = vec(); private wake = 0; private said = 0;

  constructor(env: Env) {
    this.figs = new FigsMesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
    // Bright of itself, so that it is as plain by night as by day.
    this.hearts = new THREE.InstancedMesh(heart(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: 0xc01848, emissiveIntensity: 0.75 }), env), HEARTS);
    this.hearts.frustumCulled = false; this.hearts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const o of [this.figs.group, this.hearts]) { o.visible = false; this.group.add(o); }
  }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot(m.x - v.eye.x, m.y - v.eye.y, m.z - v.eye.z), { fx } = v.fight;
    if (k === 'heart') {
      const own = m.slot === v.net.slot ? this.flights.find((f) => f.on && !f.sure) : undefined, f = own ?? this.cast(m.slot, m.t);
      f.sure = true; f.late = own ? Math.max(0, Math.min(1, m.t - f.born)) : 0; Object.assign(f.from, { x: m.x, y: m.y, z: m.z }); Object.assign(f.dir, { x: m.vx, y: m.vy, z: m.vz });
      if (!own) this.blown(v, far);
    } else if (k === 'kiss') {
      for (const f of this.flights) if (f.slot === m.slot) f.on = false;
      if (m.on === 'flesh') {
        this.burst(m.x, m.y, m.z, 11, 3.4, 0.15); for (let i = 0; i < 5; i++) fx.puffAt(m.x + off(0.4), m.y + off(0.4), m.z + off(0.4), off(2), r(), off(2), 0.14, 0.45, 0, 0.5);
        // Two bells, and a heart that misses a beat.
        v.audio.play(far, 60, (g, a) => { a.tone(0.34 * g, 784, 790, 0.32, 0, 'triangle'); a.tone(0.3 * g, 1175, 1181, 0.5, 0.09, 'triangle'); this.beat(a, 0.5 * g, 0.12); this.beat(a, 0.4 * g, 0.62); });
      } else if (m.on === 'sea') { v.spray.splash(m.x, 0.1, m.z, 2.4, 10); v.audio.play(far, 30, (g, a) => a.hiss(0.22 * g, 1400, 500, 0.25, 0, 'bandpass')); }
      else if (m.on === 'wood') { this.burst(m.x, m.y, m.z, 6, 2.6, 0.1); v.audio.play(far, 40, (g, a) => { a.tone(0.3 * g, 620, 180, 0.16, 0, 'triangle'); a.hiss(0.2 * g, 3200, 900, 0.12); }); }
    } else if (k === 'turned') {
      // A blow among themselves.
      this.burst(m.x, m.y, m.z, 2, 2, 0.1); for (let i = 0; i < 6; i++) fx.sparkAt(m.x, m.y, m.z, off(5), r() * 3, off(5), 0.06, 0.35);
      v.audio.play(far, 45, (g, a) => { a.tone(0.4 * g, 170, 62, 0.13, 0, 'triangle'); a.hiss(0.34 * g, 2600, 500, 0.09); });
    }
  }
  ult(k: string, m: { slot: number; x: number; y: number; z: number }, v: View): void {
    const far = m.slot === v.net.slot ? 0 : Math.hypot(m.x - v.eye.x, m.z - v.eye.z);
    if (k === 'call') v.audio.play(far, 90, (g, a) => { for (const t of [0, 0.5, 1]) this.beat(a, (0.35 + t * 0.3) * g, t); });
    if (k !== 'on') return;
    // Out from her on every side.
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, by = 13 + r() * 6; this.bit(m.x + Math.sin(a), m.y - 0.6, m.z + Math.cos(a), Math.sin(a) * by, 1 + r() * 1.6, Math.cos(a) * by, 0.34 + r() * 0.16, 1.5, 0.4); }
    v.audio.play(far, 110, (g, a) => { [523, 659, 784, 1047].forEach((f, i) => a.tone(0.26 * g, f, f * 1.005, 0.7, i * 0.07, 'triangle')); this.beat(a, 0.8 * g, 0.1); this.beat(a, 0.7 * g, 0.7); });
  }
  /** Lub, and dub. */
  private beat(a: Parameters<Parameters<View['audio']['play']>[2]>[1], g: number, at: number): void { a.tone(g, 78, 44, 0.13, at, 'sine'); a.tone(g * 0.7, 66, 40, 0.15, at + 0.19, 'sine'); }
  private blown(v: View, far: number): void { v.audio.play(far, 26, (g, a) => { a.tone(0.2 * g, 1500, 2600, 0.05, 0, 'sine'); a.hiss(0.16 * g, 900, 3400, 0.16, 0.03, 'bandpass'); a.tone(0.2 * g, 520, 1040, 0.2, 0.04, 'triangle'); }); }
  private cast(slot: number, t: number): Flight { const f = this.flights.find((o) => !o.on) ?? this.flights[0]; f.on = true; f.slot = slot; f.sure = false; f.born = t; f.late = 0; return f; }
  private bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, fall: number): void { Object.assign(this.bits[this.next++ % BITS], { x, y, z, vx, vy, vz, size, life, left: life, fall }); }
  private burst(x: number, y: number, z: number, n: number, by: number, size: number): void { for (let i = 0; i < n; i++) { const a = r() * 6.283; this.bit(x, y, z, Math.sin(a) * by * (0.4 + r()), 1 + r() * by * 0.7, Math.cos(a) * by * (0.4 + r()), size * (0.7 + r() * 0.7), 0.5 + r() * 0.4, 5); } }

  draw(v: View): void {
    this.count = 0;
    this.throwing(v); this.smitten(v); this.hint(v);
    for (const b of this.bits) if (b.left > 0) {
      b.left -= v.dt; b.x += b.vx * v.dt; b.y += b.vy * v.dt; b.z += b.vz * v.dt; b.vy -= b.fall * v.dt;
      this.lay(v, b.x, b.y, b.z, b.size * Math.min(1, Math.max(0, b.left) / b.life * 2), (b.left / b.life - 0.5) * 0.7);
    }
    const { hearts } = this;
    hearts.visible = this.count > 0; hearts.count = this.count; if (this.count) hearts.instanceMatrix.needsUpdate = true;
    this.ride(v);
  }
  /** One more of them, its broad side to us. */
  private lay(v: View, x: number, y: number, z: number, size: number, lean = 0): void {
    if (this.count >= HEARTS || size <= 0) return;
    this.hearts.setMatrixAt(this.count++, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, Math.atan2(v.camera.position.x - x, v.camera.position.z - z), lean)), this.s.setScalar(size)));
  }

  private throwing(v: View): void {
    if (v.press && v.net.self.hero === HERO.JUNO) { const f = this.cast(v.net.slot, v.t); Object.assign(f.from, v.eye); Object.assign(f.dir, v.look); this.blown(v, 0); }
    this.wake -= v.dt;
    for (const f of this.flights) {
      if (!f.on) continue;
      const since = v.t - f.born, age = Math.max(0, since - f.late * Math.min(1, since / 0.4));
      if (since > HEART.reach / HEART.speed + 0.3 || (!f.sure && since > WAITS)) { f.on = false; continue; }
      const a = heartAt(f.from, f.dir, age, this.a), mine = f.slot === v.net.slot && v.first, low = Math.max(0, 1 - age / 0.35) * (mine ? 1 : 0.4);
      // It leaves her hand, a little below her eyes and to the right, and is on the line of the crosshair soon after.
      const x = a.x - f.dir.z * low * 0.28, y = a.y - low * 0.24, z = a.z + f.dir.x * low * 0.28, beat = 1 + 0.16 * Math.sin(age * 22);
      if (!mine || age > 0.02) this.lay(v, x, y, z, (0.16 + Math.min(0.34, age * 0.9)) * beat);
      if (age > 0.12 && this.wake < 0) { this.wake = 0.035; this.bit(x + off(0.12), y + off(0.12), z + off(0.12), off(0.7), 0.3 + r() * 0.5, off(0.7), 0.13, 0.55, 0.3); }
    }
  }
  /** A heart over every head she has turned, beating, and a blush under it. */
  private smitten(v: View): void {
    let k = -1, near = 99;
    bodies(v, (b, plight, id) => {
      k = id; const on = (plight & PLIGHT.CHARMED) !== 0, was = this.since[k];
      if (!on) { if (was >= 0) { this.since[k] = -1; this.burst(b.x, b.y + b.tall + 0.3, b.z, 4, 1.4, 0.12); } return; }
      if (was < 0) { this.since[k] = v.clock; this.burst(b.x, b.y + b.tall * 0.7, b.z, 5, 2.2, 0.13); }
      const age = v.clock - this.since[k], pop = Math.min(1, age * 5) * (1 + 0.5 * Math.max(0, 1 - age * 3)), beat = 1 + 0.18 * Math.max(0, Math.sin(v.clock * 8 + k)) ** 3, far = Math.hypot(b.x - v.eye.x, b.z - v.eye.z);
      near = Math.min(near, far);
      // Bigger the further off he is, so that it can be told from our own deck.
      this.lay(v, b.x, b.y + b.tall + 0.36 + 0.05 * Math.sin(v.clock * 3 + k), b.z, (0.34 + Math.min(0.5, far * 0.011)) * (0.8 + b.round * 0.5) * pop * beat, 0.16 * Math.sin(v.clock * 2.6 + k));
      if (r() < v.dt * 2.2) this.bit(b.x + off(b.round), b.y + b.tall * (0.5 + r() * 0.4), b.z + off(b.round), off(0.3), 0.8, off(0.3), 0.12, 0.9, 0);
    });
    for (const f of v.fight.foes) if (f.seen) f.crew.forEach((c, i) => {
      const mat = c.mesh.material as THREE.MeshStandardMaterial, on = (v.net.voyage.foes[f.id]?.fencers?.[i]?.plight ?? 0) & PLIGHT.CHARMED && f.men.bits >> i & 1;
      if (on) mat.emissive.copy(BLUSH).multiplyScalar(0.42 + 0.14 * Math.sin(v.clock * 8)); else if (mat.emissive.r) mat.emissive.setRGB(0, 0, 0);
    });
    if (near < 50 && v.clock - this.said > 1.1) { this.said = v.clock; v.audio.play(near, 40, (g, a) => this.beat(a, 0.16 * g, 0)); }
  }
  /** Would it meet somebody? A man is carried along by his ship while the heart is on its way, and that is allowed for. Where he walks by himself is not. */
  private hint(v: View): void {
    if (v.net.self.hero !== HERO.JUNO || !v.ready) return;
    const { eye, look } = v; let best: number = HEART.reach, word = '';
    bodies(v, (b, plight, id) => {
      const foe = v.net.voyage.foes[Math.floor(id / FOE_MEN)], ship = foe?.fencers?.[id % FOE_MEN]?.over ? undefined : foe?.ship, gone = ship ? ship.speed * Math.hypot(b.x - eye.x, b.z - eye.z) / HEART.speed : 0;
      const dx = b.x + (ship ? Math.sin(ship.heading) * gone : 0) - eye.x, dy = b.y + b.tall * 0.55 - eye.y, dz = b.z + (ship ? Math.cos(ship.heading) * gone : 0) - eye.z, along = dx * look.x + dy * look.y + dz * look.z;
      if (along < 1 || along > best || Math.hypot(dx - look.x * along, dz - look.z * along) > b.round + HEART.near || Math.abs(dy - look.y * along) > b.tall * 0.5 + HEART.near) return;
      best = along; word = plight & PLIGHT.CHARMED ? 'He is yours already' : id < FOES * FOE_MEN ? 'Turn his head' : 'Turn its head';
    });
    v.hint = word;
  }

  /** Whose shoulder Figs belongs on, if she is about. */
  private juno(v: View): number { for (let i = 0; i < BODIES; i++) if ((i === v.net.slot ? v.net.self : v.net.mateAt(i))?.hero === HERO.JUNO && v.crew[i].group.visible) return i; return -1; }
  private ride(v: View): void {
    const { figs } = this, slot = this.juno(v), mine = slot === v.net.slot;
    figs.group.visible = slot >= 0 && !(mine && v.first);
    if (!figs.group.visible) return;
    const g = v.crew[slot].group;
    figs.group.position.copy(PERCH).applyQuaternion(g.quaternion).add(mine ? v.feet : g.position); figs.group.quaternion.copy(g.quaternion);
    figs.animate(FIGS.RIDE, v.clock, 0, 0, false, v.dt);
  }
}
