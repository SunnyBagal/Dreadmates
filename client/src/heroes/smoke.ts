import * as THREE from 'three';
import { BOMB, FOG, HERO, WORK, bombAt, bombAway, clamp, fogAt, smoothstep, type Vec3 } from '@dreadmates/shared';
import type { Env } from '../scene/env.ts';
import { surface } from '../scene/water.ts';
import { Cloud } from './cloud.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, workOf } from './place.ts';
import { GREAT, both, hazed } from './veiled.ts';
import { bodies } from './woes.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), WAITS = 1.1, MARKS = 14;

interface Flight { on: boolean; slot: number; sure: boolean; born: number; late: number; from: Vec3; v: Vec3 }

/** Somebody's outline, head and shoulders and all, flat and facing us. */
function outline(): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(-0.2, 0); s.lineTo(-0.24, 0.75); s.lineTo(-0.42, 0.78); s.lineTo(-0.34, 1.3); s.lineTo(-0.12, 1.38); s.absarc(0, 1.58, 0.21, Math.PI * 1.25, -Math.PI * 0.25, true); s.lineTo(0.34, 1.3); s.lineTo(0.42, 0.78); s.lineTo(0.24, 0.75); s.lineTo(0.2, 0); s.closePath();
  return new THREE.ShapeGeometry(s, 5);
}

/** Smoke's bomb, the ball of smoke it leaves with whoever is in it, and the great fog. */
export class SmokeView implements HeroView {
  readonly group = new THREE.Group();
  private flights: Flight[] = Array.from({ length: 2 }, () => ({ on: false, slot: 0, sure: false, born: 0, late: 0, from: vec(), v: vec() }));
  private marks: THREE.InstancedMesh; private shells: THREE.InstancedMesh;
  private ball!: Cloud; private fog!: Cloud;
  private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private a = vec(); private q = new THREE.Quaternion(); private flat = new THREE.Euler(0, 0, 0, 'YXZ');
  /** When the last gun of ours went off in the fog, and where. */
  private flash = -9; private flashAt = vec(); private shown = 0; private flying = 0;

  constructor() {
    this.marks = new THREE.InstancedMesh(outline(), new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, fog: false, toneMapped: false }), MARKS); this.marks.renderOrder = 18;
    this.shells = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshStandardMaterial({ color: 0x1b191f, roughness: 0.55 }), 2);
    for (const o of [this.marks, this.shells]) { o.frustumCulled = false; o.visible = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < o.count; i++) o.setMatrixAt(i, GONE); this.group.add(o); }
  }
  make(env: Env): void {
    this.env = env;
    surface(this.shells.material as THREE.MeshStandardMaterial, env);
    this.ball = new Cloud(env, 1, 0.74, 1.5); this.fog = new Cloud(env, 0, GREAT.veil, 3.2); this.group.add(this.fog.group, this.ball.group);
  }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot(m.x - v.eye.x, m.z - v.eye.z), { fx } = v.fight;
    if (k === 'throw') {
      const own = m.slot === v.net.slot ? this.flights.find((f) => f.on && !f.sure) : undefined, f = own ?? this.cast(m.slot, m.t);
      f.sure = true; f.late = own ? Math.max(0, Math.min(1, m.t - f.born)) : 0; Object.assign(f.from, { x: m.x, y: m.y, z: m.z }); Object.assign(f.v, { x: m.vx, y: m.vy, z: m.vz });
      if (!own) this.strike(v, far);
    } else if (k === 'burst') {
      for (const f of this.flights) if (f.slot === m.slot) f.on = false;
      for (let i = 0; i < 22; i++) { const a = r() * 6.283, s = 4 + r() * 5; fx.sparkAt(m.x, m.y, m.z, Math.cos(a) * s, off(6) + 2, Math.sin(a) * s, 0.08, 0.3 + r() * 0.4); }
      // Black smoke thrown out low on every side, before the ball has closed.
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; fx.puffAt(m.x, m.y - 0.6, m.z, Math.cos(a) * 5, 0.4 + r(), Math.sin(a) * 5, 0.6, 0.9 + r() * 0.5, -0.85, 0.9); }
      v.audio.play(far, 70, (g, a) => { a.tone(0.9 * g, 150, 48, 0.28); a.hiss(0.8 * g, 1500, 260, 0.9, 0, 'bandpass'); a.hiss(0.35 * g, 700, 300, 2.4, 0.2, 'bandpass'); });
    } else if (k === 'glow') { this.flash = m.t; this.flashAt.x = m.x; this.flashAt.y = 2.4; this.flashAt.z = m.z; }
  }
  ult(k: string, _m: unknown, v: View): void {
    // A breath drawn in, and let out over the whole sea; under it a horn a long way off.
    if (k === 'on') v.audio.play(8, 120, (g, a) => { a.hiss(0.8 * g, 260, 900, 1.4, 0, 'bandpass'); a.hiss(0.7 * g, 900, 180, 3.2, 1.1, 'bandpass'); a.tone(0.3 * g, 98, 92, 2.6, 0.7, 'triangle'); a.tone(0.2 * g, 147, 138, 2.4, 0.8, 'triangle'); });
  }
  private strike(v: View, far: number): void { v.audio.play(far, 18, (g, a) => { a.hiss(0.4 * g, 3000, 6400, 0.16, 0, 'highpass'); a.hiss(0.3 * g, 600, 2200, 0.2, 0.06, 'bandpass'); }); }
  private cast(slot: number, t: number): Flight { const f = this.flights.find((o) => !o.on) ?? this.flights[0]; f.on = true; f.slot = slot; f.sure = false; f.born = t; f.late = 0; return f; }

  /** How much of whoever is there the bomb's smoke and the great fog hide from this eye, 0 to 1. */
  hides(eye: Vec3, at: Vec3): number { return both(both(this.ball.hides(eye, at), this.fog.hides(eye, at)), hazed(this.env?.mist ?? 0, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z))); }
  private env: Env | undefined;
  draw(v: View): void { this.throwing(v); this.smoke(v); this.great(v); }

  private throwing(v: View): void {
    if (v.press && v.net.self.hero === HERO.SMOKE) { const f = this.cast(v.net.slot, v.t); Object.assign(f.from, v.eye); bombAway(v.look, f.v); this.strike(v, 0); }
    let n = 0;
    for (const f of this.flights) {
      if (!f.on) continue;
      const since = v.t - f.born, age = Math.max(0, since - f.late * Math.min(1, since / 0.4));
      if (since > BOMB.fuse + 0.5 || (!f.sure && since > WAITS)) { f.on = false; continue; }
      const a = bombAt(f.from, f.v, age, this.a);
      this.shells.setMatrixAt(n++, this.m.makeTranslation(a.x, a.y, a.z));
      // Its fuse draws the arc on the sky, once it is far enough off: close to our eyes a puff is a fog, and by night one spark is a ball of fire.
      const clear = Math.hypot(a.x - v.eye.x, a.y - v.eye.y, a.z - v.eye.z) > 3.5;
      if (clear && r() < v.dt * 45) v.fight.fx.puffAt(a.x, a.y, a.z, 0, 0.3, 0, 0.16, 0.8, -0.5, 0.7);
      if (clear && r() < v.dt * 70) v.fight.fx.sparkAt(a.x, a.y + 0.12, a.z, off(1.5), 0.6 + r(), off(1.5), 0.06, 0.3);
    }
    if (n || this.flying) { for (let i = n; i < 2; i++) this.shells.setMatrixAt(i, GONE); this.shells.instanceMatrix.needsUpdate = true; }
    this.flying = n; this.shells.visible = n > 0;
  }
  /** The ball of smoke on a deck, and the outlines of whoever we can make out in it. */
  private smoke(v: View): void {
    const w = workOf(v, WORK.BOMB); let n = 0;
    if (!w || v.t < w.from) this.ball.hide();
    else {
      const { x, y, z } = inWorld(v, w.frame, w.x, w.y, w.z, this.p), age = v.t - w.from, left = w.until - v.t, open = 1 - Math.pow(1 - clamp(age / 0.4, 0, 1), 3), thin = smoothstep(0, 1.1, left), wide = BOMB.wide * (0.3 + 0.7 * open) * (1.18 - 0.1 * thin);
      const inside = this.ball.show(v.camera.position, x, y, z, wide, wide * 0.78, thin);
      if (r() < v.dt * 7) { const a = r() * 6.283; v.fight.fx.puffAt(x + Math.cos(a) * wide * 0.8, y + r() * 1.4, z + Math.sin(a) * wide * 0.8, Math.cos(a) * 0.5, 0.7, Math.sin(a) * 0.5, 0.6, 1.4 + r(), -0.8, 0.5 * thin); }
      const reach = inside > 0.3 ? BOMB.marks : BOMB.wide + 0.7;
      bodies(v, (b) => {
        if (n >= MARKS || Math.hypot(b.x - x, b.y + 0.9 - y, b.z - z) > reach) return;
        this.marks.setMatrixAt(n++, this.m.compose(this.s.set(b.x, b.y, b.z), this.q.setFromEuler(this.flat.set(0, Math.atan2(v.camera.position.x - b.x, v.camera.position.z - b.z), 0)), this.p.setScalar(b.tall / 1.79)));
      });
    }
    if (n || this.shown) { for (let i = n; i < MARKS; i++) this.marks.setMatrixAt(i, GONE); this.marks.instanceMatrix.needsUpdate = true; }
    this.shown = n; this.marks.visible = n > 0;
  }
  /** It comes over our rail on every side, stands about the ship as she goes, and thins away. */
  private great(v: View): void {
    const w = workOf(v, WORK.FOG), age = w ? v.t - w.from : -1, { fog } = this;
    if (!w || age < 0) { v.env.shroud = 0; return fog.hide(); }
    const k = 1 - Math.pow(1 - clamp(age / FOG.roll, 0, 1), 2), size = 0.18 + 0.82 * k, { x, z } = v.pose;
    const thick = Math.max(fogAt(age), Math.min(1, age * 3) * (age < FOG.roll ? 1 : 0));
    v.env.shroud = fog.show(v.camera.position, x, 0, z, FOG.wide * size, FOG.high * (0.12 + 0.88 * k), thick, 1.7) * thick;
    const since = v.t - this.flash; fog.glow(this.flashAt.x, this.flashAt.y, this.flashAt.z, since >= 0 && since < FOG.glow ? (1 - since / FOG.glow) ** 2 : 0);
    if (age < FOG.roll) for (let i = v.dt * 60 + r(); i >= 1; i--) { const a = r() * 6.283, d = FOG.wide * size * 0.9; v.fight.fx.puffAt(x + Math.cos(a) * d, 0.8 + r() * 3, z + Math.sin(a) * d, Math.cos(a) * 9, 0.5, Math.sin(a) * 9, 2 + r() * 1.5, 1.4, 0, 0.6); }
  }
}
