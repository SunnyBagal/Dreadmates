import * as THREE from 'three';
import { BODIES, BOON, FLEET, HERO, SHIPS, STRAW, WORK, falseShip, shipPose, strawOut, type Pose } from '@dreadmates/shared';
import { Builder, type V } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { farShip, type ShipMesh } from '../scene/shipmesh.ts';
import { submerge, surface } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, stand, workOf } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by;

/** He has Silk's coat and hat on, and from a raider's deck that is enough. */
function likeness(): THREE.BufferGeometry {
  const b = new Builder(), COAT = 0x5a2f6e, STRAWS = 0xe2b954, SACK = 0xd9b981, BLACK = 0x1f1a22, POLE = 0x6b4a2a;
  b.color(POLE); b.bar([0, 0, 0], [0, 1.2, 0], 0.035, 0.03, 6); b.bar([-0.66, 1.2, 0], [0.66, 1.26, 0], 0.028, 0.028, 5); b.bar([-0.26, 0.03, 0], [0.26, 0.03, 0], 0.035, 0.035, 5); b.bar([0, 0.03, -0.26], [0, 0.03, 0.26], 0.035, 0.035, 5);
  b.color(COAT); b.bar([0, 0.55, 0], [0, 1.06, 0], 0.27, 0.19, 10); b.bar([0, 1.06, 0], [0, 1.3, 0], 0.19, 0.12, 10);
  for (const s of [1, -1]) {
    b.color(COAT); b.bar([s * 0.12, 1.21, 0], [s * 0.5, 1.23, 0], 0.1, 0.075, 7);
    // Swallow tails, one a little torn.
    const tail: V[] = [[s * 0.03, 0.7, -0.2], [s * 0.24, 0.7, -0.12], [s * 0.2, s > 0 ? 0.2 : 0.32, -0.3], [s * 0.09, 0.14, -0.34]];
    for (const out of [-1, 1]) b.quad(tail[0], tail[1], tail[2], tail[3], [0, 0, out]);
    b.color(STRAWS);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; b.bar([s * 0.49, 1.23, 0], [s * (0.68 + (i % 3) * 0.05), 1.22 + Math.sin(a) * 0.09, Math.cos(a) * 0.09], 0.02, 0.006, 4); }
  }
  for (let i = 0; i < 9; i++) { const a = i * 0.7; b.color(STRAWS, i % 2 ? 1 : 0.8); b.bar([Math.cos(a) * 0.2, 0.58, Math.sin(a) * 0.2], [Math.cos(a) * 0.28, 0.32 + (i % 3) * 0.06, Math.sin(a) * 0.28], 0.026, 0.007, 4); }
  b.color(SACK); b.ball([0, 1.44, 0], 0.145, 0.17, 0.145, 10, 7); b.color(0xa7432f); b.bar([0, 1.28, 0], [0, 1.33, 0], 0.1, 0.12, 9);
  // Two crossed stitches and a crooked grin; and half a white mask, tied on.
  b.color(0x241a14); for (const q of [-1, 1]) b.bar([-0.085, 1.45 - q * 0.03, 0.125], [-0.03, 1.45 + q * 0.03, 0.142], 0.007, 0.007, 4);
  for (let i = 0; i < 4; i++) b.bar([-0.07 + i * 0.03, 1.37 + (i - 1.5) ** 2 * 0.006, 0.132], [-0.04 + i * 0.03, 1.37 + (i - 0.5) ** 2 * 0.006, 0.132], 0.006, 0.006, 4);
  b.color(0xf4efe2); b.ball([0.055, 1.47, 0.06], 0.085, 0.1, 0.098, 8, 6); b.color(0x241a14); b.ball([0.07, 1.475, 0.15], 0.02, 0.026, 0.014, 6, 4);
  b.color(BLACK); b.bar([0, 1.565, 0], [0.004, 1.585, 0], 0.235, 0.23, 12); b.bar([0.004, 1.58, 0], [0.05, 1.9, -0.02], 0.13, 0.15, 11); b.color(0xd9c25a); b.bar([0.004, 1.59, 0], [0.012, 1.64, -0.003], 0.137, 0.139, 11, false);
  return b.build();
}

/** Silk: the straw man, the soot he bursts into, and the ships that are not there. */
export class SilkView implements HeroView {
  readonly group = new THREE.Group();
  private straw: THREE.Mesh; private ships: THREE.Mesh[]; private hulls: THREE.BufferGeometry[]; private ours: ShipMesh | undefined;
  /** Where he was drawn last, to see him put down and change places; which way he faces; and how hard he was just hit. */
  private was = { on: false, x: 0, z: 0, n: 0 }; private yaw = 0; private jolt = 0;
  private at = new THREE.Vector3(); private to = { x: 0, z: 0, heading: 0 }; private pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Bits of the false ships still afloat, as last drawn, and what the wake of each still owes. */
  private fleet = 0; private owed = 0;

  constructor(env: Env) {
    this.straw = new THREE.Mesh(likeness(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), env));
    this.straw.castShadow = this.straw.receiveShadow = true;
    this.hulls = SHIPS.map(farShip);
    const wood = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), env);
    this.ships = Array.from({ length: FLEET.ships }, () => new THREE.Mesh(this.hulls[0], wood));
    for (const o of [this.straw, ...this.ships]) { o.visible = false; this.group.add(o); }
  }

  /** The false ones wear what she wears. */
  fit(ship: ShipMesh): void { this.ours = ship; for (const o of this.ships) { o.clear(); o.add(ship.twin()); } }

  told(k: string, m: any, v: View): void {
    if (k === 'soot') this.soot(v, m);
    else if (k === 'gone') this.vanish(v, m.x, m.z);
    else if (k === 'swap' && m.slot !== v.net.slot) { this.pop(v, inWorld(v, m.frame, m.x, m.y, m.z, this.at)); this.pop(v, v.crew[m.slot].group.position); }
  }
  ult(k: string, _m: unknown, v: View): void {
    if (k !== 'on') return;
    // Three ships come out of the one cloud.
    for (let i = 0; i < 34; i++) v.fight.fx.puffAt(v.pose.x + off(16), 0.5 + r() * 5, v.pose.z + off(16), off(5), 0.6 + r(), off(5), 2.4 + r() * 2, 2.6 + r() * 1.4, 0, 0.85);
    v.audio.play(Math.hypot(v.pose.x - v.eye.x, v.pose.z - v.eye.z), 60, (g, a) => { a.hiss(0.6 * g, 260, 1500, 1.5, 0, 'bandpass'); a.hiss(0.4 * g, 1500, 220, 2.2, 1.2, 'bandpass'); for (const n of [196, 233, 294]) a.tone(0.09 * g, n, n * 0.94, 2.6, 0.2, 'triangle'); });
  }

  draw(v: View): void { this.man(v); this.mist(v); this.sail(v); }

  private man(v: View): void {
    const me = v.net.self, { was, straw } = this, own = me.hero === HERO.SILK && strawOut(me), w = workOf(v, WORK.STRAW);
    const frame = own ? me.frame : w ? w.frame : 0, x = own ? me.ax! : w?.x ?? 0, y = own ? me.ay! : w?.y ?? 0, z = own ? me.az! : w?.z ?? 0;
    // Our own is put down the moment we press, ahead of the server's word.
    straw.visible = own || (!!w && !(w.slot === v.net.slot && w.until - v.t > STRAW.steps / 60 - 0.3));
    if (own) v.hint = `Swap ${Math.ceil(me.knack! / 60)}`;
    if (!straw.visible) { was.on = false; return; }
    if (!was.on) { this.yaw = own ? me.yaw : w!.yaw; was.n = STRAW.hits; this.jolt = 0.5; this.pop(v, inWorld(v, frame, x, y, z, this.at)); }
    else if (Math.hypot(x - was.x, z - was.z) > 0.3) { this.yaw = own ? me.yaw : w!.yaw; this.jolt = 0.5; if (own) { this.pop(v, inWorld(v, frame, x, y, z, this.at)); this.pop(v, v.feet, v.first); } }
    if (w && w.n < was.n) { was.n = w.n; this.jolt = 1; inWorld(v, frame, x, y + 1.1, z, this.at); v.fight.fx.splinters(this.at, off(1), off(1), 9); }
    was.on = true; was.x = x; was.z = z;
    stand(v, straw, frame, x, y, z, this.yaw);
    this.jolt *= Math.exp(-3 * v.dt);
    straw.rotateZ(Math.sin(v.clock * 2.1) * 0.025 + Math.sin(v.clock * 19) * 0.22 * this.jolt); straw.rotateX(Math.sin(v.clock * 1.6 + 1) * 0.02);
  }
  /** A cough of smoke, and somebody is not where you thought. */
  private pop(v: View, at: THREE.Vector3, mine = false): void {
    // Out of our own eyes it stays about the knees, or we would arrive blind.
    for (let i = 0; i < (mine ? 4 : 9); i++) v.fight.fx.puffAt(at.x + off(0.6), at.y + 0.2 + r() * (mine ? 0.2 : 1.5), at.z + off(0.6), off(1.8), mine ? 0 : 0.4 + r() * 0.8, off(1.8), 0.3 + r() * (mine ? 0.1 : 0.3), 0.7 + r() * 0.5, -0.25, 0.75);
    v.audio.play(at.distanceTo(v.camera.position), 14, (g, a) => { a.tone(0.3 * g, 520, 130, 0.09, 0, 'triangle'); a.hiss(0.35 * g, 2600, 500, 0.24, 0.01, 'bandpass'); });
  }
  private soot(v: View, m: { x: number; y: number; z: number; wide: number }): void {
    const wide = STRAW.soot * m.wide * 0.7;
    for (let i = 0; i < 26 + m.wide * 10; i++) v.fight.fx.puffAt(m.x + off(wide * 0.6), m.y + off(1.2), m.z + off(wide * 0.6), off(wide), 0.3 + r() * 1.6, off(wide), 0.7 + r() * 0.5 * m.wide, 2 + r() * 1.8, -0.93, 0.95);
    this.at.set(m.x, m.y, m.z); v.fight.fx.splinters(this.at, off(1), off(1), 18, false);
    v.audio.play(this.at.distanceTo(v.camera.position), 26, (g, a) => { a.tone(0.7 * g, 150, 46, 0.3); a.hiss(0.6 * g, 1500, 160, 0.7); a.hiss(0.25 * g, 5200, 2400, 0.5, 0.05, 'highpass'); });
  }
  /** Whoever is slipping about unseen trails a little dark mist, for their friends to see. */
  private mist(v: View): void {
    for (let i = 0; i < BODIES; i++) {
      if (!((v.net.voyage.boons?.[i] ?? 0) & BOON.UNSEEN)) continue;
      const mine = i === v.net.slot, at = mine ? v.feet : v.crew[i].group.position;
      if (mine && v.hint === '') v.hint = 'Unseen'; else if (mine) v.hint = `Unseen · ${v.hint}`;
      if (r() < v.dt * (mine && v.first ? 5 : 14)) v.fight.fx.puffAt(at.x + off(0.7), at.y + 0.1 + r() * 0.5, at.z + off(0.7), off(0.5), 0.2 + r() * 0.3, off(0.5), 0.2 + r() * 0.2, 0.9 + r() * 0.5, -0.75, 0.45);
    }
  }

  private sail(v: View): void {
    const w = workOf(v, WORK.FLEET), n = w?.n ?? 0, age = w ? v.t - w.from : 0;
    if (!w && !this.fleet) return;
    for (let i = 0; i < FLEET.ships; i++) {
      const bit = 1 << i, o = this.ships[i], { pose } = this;
      if (!w) { if (this.fleet & bit) this.vanish(v, o.position.x, o.position.z); o.visible = false; continue; }
      o.visible = (n & bit) !== 0 && age >= 0;
      if (!o.visible) continue;
      o.geometry = this.hulls[Math.max(0, SHIPS.indexOf(v.def))];
      this.ours?.trim(o.children[0] as THREE.Group);
      falseShip({ x: w.x, z: w.z, yaw: w.yaw, speed: w.y }, i, age, this.to);
      shipPose(v.def, { x: this.to.x, z: this.to.z, heading: this.to.heading, speed: w.y, flood: 0 }, 0, v.sea, pose);
      o.position.set(pose.x, pose.y, pose.z); o.quaternion.setFromEuler(this.e.set(pose.pitch, pose.heading, pose.roll));
      // Smoke clings to her until she has drawn clear. And she leaves hardly a mark on the water: that is how a sharp eye knows her.
      if (age < 4 && r() < v.dt * 12) v.fight.fx.puffAt(pose.x + off(8), 0.8 + r() * 4, pose.z + off(8), off(2), 0.5 + r() * 0.6, off(2), 2 + r() * 1.4, 1.8 + r(), 0, 0.6 * (1 - age / 5));
      if (i === 0) this.owed += v.dt * 5;
      if (this.owed > 1) { if (i === FLEET.ships - 1) this.owed--; const s = Math.sin(pose.heading), c = Math.cos(pose.heading), z = v.def.stern - 0.6, x = off(1.6); v.wake.puck(pose.x + c * x + s * z, pose.z - s * x + c * z, 0, 0, 1.3 + r() * 0.5, 0.35, 0.8); }
    }
    this.fleet = n;
  }
  /** There was never anything there. */
  private vanish(v: View, x: number, z: number): void {
    for (let i = 0; i < 26; i++) v.fight.fx.puffAt(x + off(9), 0.6 + r() * 8, z + off(9), off(3), 0.8 + r() * 1.2, off(3), 2.2 + r() * 1.6, 2 + r() * 1.5, -0.1, 0.8);
    v.audio.play(Math.hypot(x - v.eye.x, z - v.eye.z), 70, (g, a) => { a.hiss(0.5 * g, 1200, 200, 1.4, 0, 'bandpass'); a.tone(0.12 * g, 294, 147, 1.3, 0, 'triangle'); });
  }
}
