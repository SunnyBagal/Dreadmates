import * as THREE from 'three';
import { ACT, DRAWN, FRAME, GUARD, GUARD_POSTS, LAIR, SWEEP, TUG, WORK, blowOf, clamp, footing, groundHeight, hidden, oakPosts, swingAt, touches, wrapAngle, type Vec3, type Work } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Fight } from './fight.ts';
import type { Net } from './net.ts';
import { GuardMesh, type GuardView } from './scene/guards.ts';
import type { Hulk } from './fallen.ts';
import { Havoc } from './scene/havoc.ts';
import type { Env } from './scene/env.ts';

interface Synced { kind: number; act: number; x: number; z: number; yaw: number; hp: number; nth: number; part: number; hold: number; out: number; wind: number }
interface Lair { guards: ArrayLike<Synced>; lair: boolean; t: number }
const FIELDS = 10, SIZE = 1 + GUARD_POSTS.length * FIELDS, RING = 24;

const shake = (fight: Fight, by: number): void => { fight.shake = Math.max(fight.shake, by); };
/** The guardians as we see and hear them: played back on the same clock as the crew and the ship. */
export class GuardsView {
  readonly group = new THREE.Group();
  readonly meshes: GuardMesh[];
  private ring = Array.from({ length: RING }, () => new Float64Array(SIZE));
  private count = 0;
  /** When each began what it is doing, on the shared clock, and what we last played for it. */
  private began = GUARD_POSTS.map(() => ({ act: -1, nth: -1, t: 0, struck: false, /** Swings of this blow already heard. */ swings: 0, step: 0, x: 0, z: 0, speed: 0 }));
  private view: GuardView = { act: 0, age: 0, speed: 0, hp: 1, time: 0, part: 0, hold: 0, out: 0, caught: false };
  private havoc: Havoc;
  /** The master of the island, for the bar with his name. */
  readonly master = { up: false, act: 0, age: 0, hp: 1, part: 0, far: 1e9, /** His weak place shows. */ open: false };
  private net: Net | undefined;
  /** How far each is still knocked back by a cut. */
  private shock = GUARD_POSTS.map(() => 0);
  jolt(i: number, by: number): void { this.shock[i] = Math.max(this.shock[i], by); }
  dead(i: number): boolean { return this.began[i].act === ACT.DEAD || this.began[i].act < 0; }
  /** Those still standing, as something for a view to keep out of, claws and all. */
  readonly hulks: Hulk[] = [];
  private posts: Hulk[] = GUARD_POSTS.map((g) => ({ x: 0, y: 0, z: 0, r: g.kind === GUARD.BELLWARDEN ? 1.2 : 1.5, tall: g.kind === GUARD.BELLWARDEN ? 3.7 : 1.9 }));
  /** Set by tools to hold one of them in the middle of an act, to be looked at. */
  hold: { i: number; act: number; age: number; part?: number; out?: number }[] = [];

  constructor(env: Env) {
    this.meshes = GUARD_POSTS.map((g) => new GuardMesh(g.kind, env));
    for (const m of this.meshes) this.group.add(m.group);
    this.havoc = new Havoc(env); this.group.add(this.havoc.group);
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
    for (let i = 0; i < this.meshes.length; i++) { const g = v.guards[i], at = 1 + i * FIELDS; o[at] = g.act; o[at + 1] = g.x; o[at + 2] = g.z; o[at + 3] = g.yaw; o[at + 4] = g.hp; o[at + 5] = g.nth; o[at + 6] = g.part; o[at + 7] = g.hold; o[at + 8] = g.out; o[at + 9] = g.wind; }
  }

  /** Called the moment one of their blows goes through us on our own screen. The server judges by the same moment and the same rule, but its word takes a while to come. */
  onStruck: (heavy: boolean) => void = () => {};
  /** The last blow to touch us, guardian by guardian. */
  private felt = GUARD_POSTS.map(() => -1);
  /** Is it going through us now? `feet` are where we are drawn. */
  private touch(i: number, v: GuardView, x: number, y: number, z: number, yaw: number, feet: Vec3): void {
    const b = blowOf(v.act, v.part), t = b ? v.age - v.hold! - b.wind : -1, net = this.net!;
    if (!b?.hurt || t < 0 || t > b.strike || net.hp <= 0 || (net.self.frame !== FRAME.LAND && net.self.frame !== FRAME.WATER)) return;
    const id = this.began[i].nth * 64 + (b.beat ? Math.floor(t / b.beat) : 0);
    if (this.felt[i] === id) return;
    const wet = net.self.frame === FRAME.WATER, dx = feet.x - x, dz = feet.z - z, sin = Math.sin(yaw), cos = Math.cos(yaw), low = v.act === ACT.RING || v.act === ACT.REAP || v.act === ACT.FLING;
    if ((wet && net.self.y < -2.2) || !touches(v.act, b, t, dx * sin + dz * cos, dx * cos - dz * sin, wet ? 0 : feet.y - (low ? groundHeight(feet.x, feet.z) : y))) return;
    this.felt[i] = id;
    // Tully's oak takes it for us, as it does on the server.
    if (!b.crush && this.walled(x, z, feet)) return;
    // On a raised blade it rings instead, and that is told by the server.
    if (b.crush || !net.self.guard) this.onStruck(!!b.heavy || !!b.crush);
  }

  private walled(x: number, z: number, feet: Vec3): boolean {
    for (const w of this.net!.voyage.works as ArrayLike<Work> & Iterable<Work>) if (w.kind === WORK.BULWARK && w.frame === FRAME.LAND) return hidden(x, z, feet.x, feet.z, 0.05, oakPosts(w.x, w.z, w.yaw));
    return false;
  }

  update(t: number, eye: THREE.Vector3, feet: Vec3, sight: number, fight: Fight, audio: Audio, dt: number): void {
    this.group.visible = this.count > 0 && Math.hypot(eye.x - LAIR.x, eye.z - LAIR.z) < Math.min(DRAWN.guards, sight + LAIR.r);
    this.hulks.length = 0;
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
      if (act !== w.act || a[at + 5] !== w.nth) { const first = w.act < 0; w.act = act; w.nth = a[at + 5]; w.t = first ? a[0] - 99 : a[0]; w.struck = false; w.swings = 0; if (!first && this.group.visible) this.heard(i, act, x, z, eye, audio); }
      if (m.kind === GUARD.BELLWARDEN) { const o = this.master; o.act = act; o.age = t - w.t; o.hp = a[at + 4]; o.part = a[at + 6]; o.far = Math.hypot(x - eye.x, z - eye.z); const b = blowOf(act, o.part); o.open = act === ACT.REELING || (!!b?.open && o.age > b.wind + a[at + 7] / 100 + b.strike + 0.1); o.up = act > ACT.STIRRING && (act !== ACT.DEAD || o.age < 4); }
      if (!this.group.visible) continue;
      const moved = Math.hypot(x - w.x, z - w.z) / Math.max(dt, 1e-3);
      w.x = x; w.z = z;
      w.speed += ((moved > 14 || blowOf(act) ? 0 : moved) - w.speed) * (1 - Math.exp(-dt * 10));
      const y = footing(m.kind, x, z);
      if (act !== ACT.DEAD) { const o = this.posts[i]; o.x = x; o.y = y; o.z = z; this.hulks.push(o); }
      // Struck, it rocks away from us and comes back.
      const hit = (this.shock[i] *= Math.exp(-dt * 9)), away = Math.hypot(x - eye.x, z - eye.z) || 1;
      m.group.position.set(x + (x - eye.x) / away * hit * 0.13, y, z + (z - eye.z) / away * hit * 0.13);
      m.group.rotation.set(-hit * 0.09, yaw, hit * 0.05);
      v.act = act; v.age = t - w.t; v.speed = w.speed; v.hp = a[at + 4]; v.time = t + i * 2.3; v.part = a[at + 6]; v.hold = a[at + 7] / 100; v.out = a[at + 8] / 10; v.caught = a[at + 9] > 0 && a[at + 9] !== TUG.whirl;
      const held = this.hold.find((h) => h.i === i);
      if (held) { v.act = held.act; v.age = held.age; v.time = 3; v.speed = 0; v.part = held.part ?? 0; v.hold = 0; v.out = held.out ?? 0; v.caught = false; }
      m.animate(v, dt);
      if (m.kind === GUARD.BELLWARDEN) this.havoc.draw(v, x, z, yaw, dt);
      if (!held) this.touch(i, v, x, y, z, yaw, feet);
      if (!held) this.effects(i, v, x, y, z, yaw, eye, fight, audio, dt);
    }
  }

  /** What each act sounds like when it starts. The warning is always heard before the blow, and his feint sounds just like the real one. */
  private heard(i: number, act: number, x: number, z: number, eye: THREE.Vector3, audio: Audio): void {
    const far = Math.hypot(x - eye.x, z - eye.z), big = GUARD_POSTS[i].kind === GUARD.BELLWARDEN;
    switch (act) {
      case ACT.STIRRING: big ? audio.wrath('growl', far, 0.45, 0.85) : audio.wrath('rattle', far, 0.45, 0.85); break;
      case ACT.WAKING: if (big) { audio.wrath('toll', far); audio.wrath('growl', far, 1.1, 0.8); } else audio.wrath('rattle', far); break;
      case ACT.SMASH: case ACT.FEINT: audio.wrath('growl', far); break;
      case ACT.REAP: case ACT.THROW: audio.wrath('chain', far); audio.wrath('growl', far, 0.5, 1.15); break;
      case ACT.PULL: audio.wrath('chain', far, 1.2, 0.85); break;
      case ACT.RUSH: audio.wrath('roar', far, 0.8, 1.15); break;
      case ACT.LEAP: audio.wrath('growl', far, 1.15, 0.9); break;
      case ACT.RAMPAGE: audio.wrath('roar', far); break;
      case ACT.WHIRL: audio.wrath('roar', far, 0.85, 0.88); audio.wrath('gale', far, 0.8); break;
      case ACT.RING: audio.wrath('toll', far); audio.wrath('growl', far, 0.9, 0.85); break;
      case ACT.TURN: audio.wrath('roar', far, 1.1, 0.78); audio.wrath('toll', far, 0.8); break;
      case ACT.FLING: audio.wrath('roar', far, 0.95, 1.08); audio.wrath('chain', far); break;
      case ACT.REELING: audio.wrath('toll', far, 0.9); audio.wrath('crack', far, 0.7); break;
      case ACT.POUNCE: case ACT.BALK: audio.wrath('rattle', far, 1.2); break;
      case ACT.SNAP: audio.wrath('rattle', far, 0.8, 1.15); break;
      case ACT.RAKE: audio.wrath('rattle', far, 1, 0.92); break;
      case ACT.COVER: big ? audio.wrath('growl', far, 0.45) : audio.wrath('bone', far, 0.7); break;
      case ACT.DEAD: if (big) { audio.wrath('crack', far); audio.wrath('toll', far); audio.wrath('roar', far, 1.1, 0.66); } else { audio.wrath('bone', far, 1.1, 0.8); audio.wrath('rattle', far, 0.9, 0.7); } break;
    }
  }

  private effects(i: number, v: GuardView, x: number, y: number, z: number, yaw: number, eye: THREE.Vector3, fight: Fight, audio: Audio, dt: number): void {
    const { act } = v, w = this.began[i], b = blowOf(act, v.part), t = b ? v.age - v.hold! - b.wind : -1, far = Math.hypot(x - eye.x, z - eye.z), big = GUARD_POSTS[i].kind === GUARD.BELLWARDEN, sin = Math.sin(yaw), cos = Math.cos(yaw), r = Math.random;
    // The ground shakes under the big one's feet.
    if (big && w.speed > 1) { w.step += w.speed * dt; if (w.step > 2.02) { w.step = 0; audio.wrath('step', far, 0.8); this.dust(fight, x, z, 2, 0.5, 0.3); shake(fight, 0.22 * clamp(1 - far / 12, 0, 1)); } }
    if (act === ACT.DEAD && v.age < 1 && !w.struck) { w.struck = true; this.dust(fight, x, z, big ? 14 : 7, big ? 1.8 : 1.1, 0.5); this.at.x = x; this.at.y = y + 1; this.at.z = z; fight.fx.splinters(this.at, 0, 0, big ? 26 : 8); }
    if (!b || t < 0 || t > b.strike + 0.4) return;

    // While it goes on: dust off the rush, embers off the ring and the wind of the whirl.
    if (t < b.strike && (this.trail += dt) > 0.05) {
      this.trail = 0;
      if (act === ACT.RUSH) this.dust(fight, x, z, 2, 0.8, 0.45);
      else if (act === ACT.WHIRL) { const q = r() * 6.28, o = 4 + r() * 8, px = x + Math.sin(q) * o, pz = z + Math.cos(q) * o; fight.fx.puffAt(px, groundHeight(px, pz) + 0.3 + r() * 1.5, pz, -Math.cos(q) * 7 - Math.sin(q) * 3, 0.6, Math.sin(q) * 7 - Math.cos(q) * 3, 0.55, 0.7, -0.3, 0.32); }
      else if (act === ACT.RING) for (let k = 0; k < 3; k++) { const q = r() * 6.28, o = SWEEP.ringFrom + (SWEEP.ring - SWEEP.ringFrom) * t / b.strike, px = x + Math.sin(q) * o, pz = z + Math.cos(q) * o; fight.fx.sparkAt(px, groundHeight(px, pz) + 0.3, pz, Math.sin(q) * 3, 2 + r() * 3, Math.cos(q) * 3, 0.07, 0.6); }
    }
    // Every swing is heard coming round, a moment before it can hurt.
    if (b.beat && t < b.strike) {
      const n = Math.floor(t / b.beat);
      if (n >= w.swings && swingAt(b, t) > b.beat - SWEEP.swing - 0.12) {
        w.swings = n + 1; audio.wrath('swing', far, 1.1); if (act === ACT.WHIRL && n % 2) audio.wrath('gale', far);
        if (act === ACT.RAMPAGE) { audio.wrath('smash', far, 0.6, 1.1); this.dust(fight, x + sin * 2.6, z + cos * 2.6, 4, 1.2, 0.4); shake(fight, 0.4 * clamp(1 - far / 12, 0, 1)); }
      }
      return;
    }
    if (!b.beat && !w.swings) { w.swings = 1; if (act === ACT.LEAP) { audio.wrath('step', far, 1.5); this.dust(fight, x, z, 8, 1.2, 0.45); } else if (act !== ACT.TURN && act !== ACT.RING) audio.wrath('swing', far, big ? 1 : 0.5, big ? 1 : 1.5); }
    if (w.struck || t < (act === ACT.POUNCE || act === ACT.THROW || act === ACT.PULL ? b.strike * 0.92 : act === ACT.LEAP ? b.strike : act === ACT.RUSH || act === ACT.RING || act === ACT.TURN || act === ACT.FLING ? 0 : b.strike * 0.5)) return;
    w.struck = true;
    if (act === ACT.SMASH || act === ACT.THROW || act === ACT.PULL) {
      const out = act === ACT.SMASH ? SWEEP.smashOut : act === ACT.THROW ? SWEEP.throwFar - 0.6 : SWEEP.pull - 0.6, px = x + sin * out, pz = z + cos * out, near = Math.hypot(px - eye.x, pz - eye.z);
      this.dust(fight, px, pz, act === ACT.SMASH ? 12 : 7, act === ACT.SMASH ? 1.7 : 0.9, 0.5);
      audio.wrath('smash', near, act === ACT.SMASH ? 1.1 : 0.85);
      shake(fight, clamp(1.1 - near / 14, 0, 0.9));
    } else if (act === ACT.LEAP) {
      this.dust(fight, x, z, 16, 2.6, 0.6); this.at.x = x; this.at.y = y + 0.3; this.at.z = z; fight.fx.splinters(this.at, 0, 0, 10, false);
      audio.wrath('crater', far, 1.05); shake(fight, clamp(1.3 - far / 16, 0, 1));
    } else if (act === ACT.RING) { audio.wrath('crater', far, 0.8); audio.wrath('fire', far); this.dust(fight, x + sin * 1.2, z + cos * 1.2, 8, 1.4, 0.5); shake(fight, clamp(0.8 - far / 20, 0, 0.7)); }
    else if (act === ACT.TURN) {
      // The bell cracks, and what is in it gets out.
      audio.wrath('crack', far); audio.wrath('fire', far, 0.8); this.dust(fight, x, z, 14, 3, 0.6); shake(fight, clamp(1.1 - far / 18, 0, 0.9));
      for (let k = 0; k < 26; k++) { const q = r() * 6.28, o = 2 + r() * 5; fight.fx.sparkAt(x + Math.sin(yaw) * 0.5, y + 3, z + Math.cos(yaw) * 0.5, Math.sin(q) * o, 2 + r() * 5, Math.cos(q) * o, 0.09, 0.8 + r() * 0.6); }
    } else if (act === ACT.FLING) { audio.wrath('crater', far, 1, 1.05); audio.wrath('gale', far, 0.9); this.dust(fight, x, z, 16, 3.4, 0.6); shake(fight, clamp(1.1 - far / 16, 0, 0.9)); }
    else if (act === ACT.REAP) { this.dust(fight, x + sin * 3, z + cos * 3, 5, 1.6, 0.35); shake(fight, 0.3 * clamp(1 - far / 12, 0, 1)); }
    else if (act === ACT.POUNCE) { this.dust(fight, x, z, 6, 0.9, 0.35); audio.wrath('step', far, 1.3, 1.1); audio.wrath('bone', far, 0.7); }
    else if (act === ACT.SNAP || act === ACT.RAKE) audio.wrath('bone', far);
  }
  private trail = 0;
  private dust(fight: Fight, px: number, pz: number, n: number, wide: number, size: number): void {
    const g = groundHeight(px, pz), r = Math.random;
    for (let k = 0; k < n; k++) { const q = r() * 6.28; fight.fx.puffAt(px + Math.sin(q) * wide * 0.3, g + 0.15, pz + Math.cos(q) * wide * 0.3, Math.sin(q) * wide * 2.4, 0.6 + r() * 1.6, Math.cos(q) * wide * 2.4, size, 0.7 + r() * 0.5, -0.3, 0.55); }
  }
  private at = { x: 0, y: 0, z: 0 };

  /** Everything awake and in view, so it is all drawn once before play. */
  all(): void { this.group.visible = true; for (const m of this.meshes) m.group.visible = true; this.havoc.all(); }
}
