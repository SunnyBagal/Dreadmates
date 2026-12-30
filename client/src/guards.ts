import * as THREE from 'three';
import { ACT, BLOWS, GUARD, GUARD_POSTS, LAIR, SWEEP, clamp, groundHeight, wrapAngle } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Fight } from './fight.ts';
import type { Net } from './net.ts';
import { GuardMesh, type GuardView } from './scene/guards.ts';
import type { Env } from './scene/env.ts';

interface Synced { kind: number; act: number; x: number; z: number; yaw: number; hp: number }
interface Lair { guards: ArrayLike<Synced>; lair: boolean; t: number }
const FIELDS = 5, SIZE = 1 + GUARD_POSTS.length * FIELDS, RING = 24;
/** Beyond this they are not drawn: the rocks hide them anyway. */
const SEEN = 170;

/** The guardians as we see and hear them: played back on the same clock as the crew and the ship. */
export class GuardsView {
  readonly group = new THREE.Group();
  readonly meshes: GuardMesh[];
  private ring = Array.from({ length: RING }, () => new Float64Array(SIZE));
  private count = 0;
  /** When each began what it is doing, on the shared clock, and what we last played for it. */
  private began = GUARD_POSTS.map(() => ({ act: -1, t: 0, struck: false, step: 0, x: 0, z: 0, speed: 0 }));
  private view: GuardView = { act: 0, age: 0, speed: 0, hp: 1, time: 0 };
  private net: Net | undefined;
  /** How far each is still knocked back by a cut. */
  private shock = GUARD_POSTS.map(() => 0);
  jolt(i: number, by: number): void { this.shock[i] = Math.max(this.shock[i], by); }
  dead(i: number): boolean { return this.began[i].act === ACT.DEAD || this.began[i].act < 0; }
  /** Set by tools to hold one of them in the middle of an act, to be looked at. */
  hold: { i: number; act: number; age: number }[] = [];

  constructor(env: Env) {
    this.meshes = GUARD_POSTS.map((g) => new GuardMesh(g.kind, env));
    for (const m of this.meshes) this.group.add(m.group);
  }
  join(net: Net): void { this.net = net; net.room.onStateChange(() => this.record()); this.record(); }
  private get state(): Lair { return this.net!.room.state as Lair; }
  /** Has this crew seen the island before? Until then nobody knows its name. */
  get found(): boolean { return !!this.net && this.state.lair; }

  private record(): void {
    const v = this.state, newest = this.ring[(this.count + RING - 1) % RING];
    if (!v.guards?.length || (this.count && v.t <= newest[0])) return;
    const o = this.ring[this.count++ % RING];
    o[0] = v.t;
    for (let i = 0; i < this.meshes.length; i++) { const g = v.guards[i], at = 1 + i * FIELDS; o[at] = g.act; o[at + 1] = g.x; o[at + 2] = g.z; o[at + 3] = g.yaw; o[at + 4] = g.hp; }
  }

  update(t: number, eye: THREE.Vector3, sight: number, fight: Fight, audio: Audio, dt: number): void {
    this.group.visible = this.count > 0 && Math.hypot(eye.x - LAIR.x, eye.z - LAIR.z) < Math.min(SEEN, sight + LAIR.r);
    if (!this.count) return;
    let n = this.count - 1;
    const oldest = Math.max(0, this.count - RING + 1);
    while (n > oldest && this.ring[n % RING][0] > t) n--;
    const a = this.ring[n % RING], b = this.ring[Math.min(n + 1, this.count - 1) % RING], span = b[0] - a[0], k = span > 0 ? clamp((t - a[0]) / span, 0, 1) : 0, v = this.view;
    for (let i = 0; i < this.meshes.length; i++) {
      const at = 1 + i * FIELDS, m = this.meshes[i], w = this.began[i], act = a[at];
      // Sent home in a blink between two moments: do not slide there.
      const cut = Math.hypot(b[at + 1] - a[at + 1], b[at + 2] - a[at + 2]) > 3 ? 0 : k;
      const x = a[at + 1] + (b[at + 1] - a[at + 1]) * cut, z = a[at + 2] + (b[at + 2] - a[at + 2]) * cut, yaw = a[at + 3] + wrapAngle(b[at + 3] - a[at + 3]) * k;
      if (act !== w.act) { const first = w.act < 0; w.act = act; w.t = first ? a[0] - 99 : a[0]; w.struck = false; if (!first && this.group.visible) this.heard(i, act, x, z, eye, audio); }
      if (!this.group.visible) continue;
      const moved = Math.hypot(x - w.x, z - w.z) / Math.max(dt, 1e-3);
      w.x = x; w.z = z;
      w.speed += ((moved > 14 || BLOWS[act] ? 0 : moved) - w.speed) * (1 - Math.exp(-dt * 10));
      const y = groundHeight(x, z);
      // Struck, it rocks away from us and comes back.
      const hit = (this.shock[i] *= Math.exp(-dt * 9)), away = Math.hypot(x - eye.x, z - eye.z) || 1;
      m.group.position.set(x + (x - eye.x) / away * hit * 0.13, y, z + (z - eye.z) / away * hit * 0.13);
      m.group.rotation.set(-hit * 0.09, yaw, hit * 0.05);
      v.act = act; v.age = t - w.t; v.speed = w.speed; v.hp = a[at + 4]; v.time = t + i * 2.3;
      const held = this.hold.find((h) => h.i === i);
      if (held) { v.act = held.act; v.age = held.age; v.time = 3; v.speed = 0; }
      m.animate(v, dt);
      this.effects(i, act, v.age, x, y, z, yaw, eye, fight, audio, dt);
    }
  }

  /** What each act sounds like when it starts. The warning is always heard before the blow. */
  private heard(i: number, act: number, x: number, z: number, eye: THREE.Vector3, audio: Audio): void {
    const far = Math.hypot(x - eye.x, z - eye.z), big = GUARD_POSTS[i].kind === GUARD.BELLWARDEN;
    if (act === ACT.STIRRING) big ? audio.toll(far, 0.35) : audio.chitter(far, 0.4);
    else if (act === ACT.WAKING) { if (big) { audio.toll(far, 1); audio.groan(far, 1); } else audio.chitter(far, 1); }
    else if (act === ACT.SMASH) audio.groan(far, 0.8);
    else if (act === ACT.THROW) audio.chain(far);
    else if (act === ACT.POUNCE) audio.chitter(far, 1.1);
    else if (act === ACT.SNAP) audio.chitter(far, 0.55);
    else if (act === ACT.DEAD) { audio.crash(far); if (big) { audio.toll(far, 1); audio.groan(far, 1.2); } }
  }

  private effects(i: number, act: number, age: number, x: number, y: number, z: number, yaw: number, eye: THREE.Vector3, fight: Fight, audio: Audio, dt: number): void {
    const w = this.began[i], b = BLOWS[act], far = Math.hypot(x - eye.x, z - eye.z), big = GUARD_POSTS[i].kind === GUARD.BELLWARDEN, sin = Math.sin(yaw), cos = Math.cos(yaw), r = Math.random;
    const dust = (px: number, pz: number, n: number, wide: number, size: number) => { const g = groundHeight(px, pz); for (let k = 0; k < n; k++) { const q = r() * 6.28; fight.fx.puffAt(px + Math.sin(q) * wide * 0.3, g + 0.15, pz + Math.cos(q) * wide * 0.3, Math.sin(q) * wide * 2.4, 0.6 + r() * 1.6, Math.cos(q) * wide * 2.4, size, 0.7 + r() * 0.5, -0.3, 0.55); } };
    // The ground shakes under the big one's feet.
    if (big && w.speed > 1) { w.step += w.speed * dt; if (w.step > 2.02) { w.step = 0; audio.stomp(far, 0.5); dust(x, z, 2, 0.5, 0.3); fight.shake = Math.max(fight.shake, 0.22 * clamp(1 - far / 12, 0, 1)); } }
    if (act === ACT.DEAD && age < 1 && !w.struck) { w.struck = true; dust(x, z, big ? 14 : 7, big ? 1.8 : 1.1, 0.5); this.at.x = x; this.at.y = y + 1; this.at.z = z; fight.fx.splinters(this.at, 0, 0, big ? 26 : 8); }
    if (!b || w.struck || age < b.wind + (act === ACT.POUNCE || act === ACT.THROW ? b.strike * 0.92 : b.strike * 0.5) || age > b.wind + b.strike + 0.4) return;
    w.struck = true;
    if (act === ACT.SMASH || act === ACT.THROW) {
      const out = act === ACT.SMASH ? SWEEP.smashOut : SWEEP.throwFar - 0.6, px = x + sin * out, pz = z + cos * out;
      dust(px, pz, act === ACT.SMASH ? 12 : 7, act === ACT.SMASH ? 1.7 : 0.9, 0.5);
      const near = Math.hypot(px - eye.x, pz - eye.z);
      audio.stomp(near, 1.3);
      fight.shake = Math.max(fight.shake, clamp(1.1 - near / 14, 0, 0.9));
    } else if (act === ACT.POUNCE) { dust(x, z, 6, 0.9, 0.35); audio.stomp(far, 0.6); } else audio.clack(far);
  }
  private at = { x: 0, y: 0, z: 0 };

  /** Everything awake and in view, so it is all drawn once before play. */
  all(): void { this.group.visible = true; for (const m of this.meshes) m.group.visible = true; }
}
