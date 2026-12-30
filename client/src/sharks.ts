import * as THREE from 'three';
import { FRAME, SHARK, SHARKS, clamp, worldY, wrapAngle, type Sea } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Net } from './net.ts';
import type { Underworld } from './scene/deep.ts';
import type { Env } from './scene/env.ts';
import { SharkMesh, type SharkPose } from './scene/shark.ts';

interface Synced { act: number; x: number; y: number; z: number; yaw: number; pitch: number; hp: number }
const FIELDS = 7, SIZE = 1 + SHARKS.most * FIELDS, RING = 24;

/** The sharks as we see and hear them, played back on the same clock as everything else. */
export class SharksView {
  readonly group = new THREE.Group();
  readonly meshes: SharkMesh[];
  private ring = Array.from({ length: RING }, () => new Float64Array(SIZE));
  private count = 0;
  private began = Array.from({ length: SHARKS.most }, () => ({ act: 0, t: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, bend: 0, hp: 1, foam: 0 }));
  private pose: SharkPose = { speed: 0, bend: 0, jaw: 0, roll: 0 };
  private net: Net | undefined;
  /** Cuts the surface with its fin here. */
  onFin: (x: number, z: number) => void = () => {};

  act(i: number): number { return this.began[i].act; }
  constructor(env: Env) { this.meshes = Array.from({ length: SHARKS.most }, () => new SharkMesh(env)); for (const m of this.meshes) this.group.add(m.group); }
  /** Set by tools to show one: x, y, z, which way it faces, its act, and seconds into that. */
  hold: [x: number, y: number, z: number, yaw: number, act: number, age: number] | undefined;
  join(net: Net): void { this.net = net; net.room.onStateChange(() => this.record()); this.record(); }
  private record(): void {
    const v = this.net!.room.state as { t: number; sharks: ArrayLike<Synced> }, newest = this.ring[(this.count + RING - 1) % RING];
    if (!v.sharks?.length || (this.count && v.t <= newest[0])) return;
    const o = this.ring[this.count++ % RING];
    o[0] = v.t;
    for (let i = 0; i < SHARKS.most; i++) { const s = v.sharks[i], at = 1 + i * FIELDS; o[at] = s.act; o[at + 1] = s.x; o[at + 2] = s.y; o[at + 3] = s.z; o[at + 4] = s.yaw; o[at + 5] = s.pitch; o[at + 6] = s.hp; }
  }

  update(t: number, sea: Sea, eye: THREE.Vector3, sight: number, depths: Underworld, audio: Audio, dt: number): void {
    if (!this.count) return;
    let n = this.count - 1;
    const oldest = Math.max(0, this.count - RING + 1);
    while (n > oldest && this.ring[n % RING][0] > t) n--;
    const a = this.ring[n % RING], b = this.ring[Math.min(n + 1, this.count - 1) % RING], span = b[0] - a[0], k = span > 0 ? clamp((t - a[0]) / span, 0, 1) : 0, p = this.pose;
    if (this.hold) {
      const [x, y, z, yaw, act, age] = this.hold, m = this.meshes[0];
      m.group.visible = true; m.group.position.set(x, y, z); m.group.rotation.set(0, yaw, 0);
      p.speed = 3; p.bend = 0.3; p.roll = 0; p.jaw = act === SHARK.TURN ? 0.25 + 0.55 * clamp(age / SHARKS.turn, 0, 1) : 0;
      return m.animate(p, dt);
    }
    for (let i = 0; i < SHARKS.most; i++) {
      const at = 1 + i * FIELDS, m = this.meshes[i], w = this.began[i], act = a[at], cut = b[at] === SHARK.GONE || Math.hypot(b[at + 1] - a[at + 1], b[at + 3] - a[at + 3]) > 3 ? 0 : k;
      if (act === SHARK.GONE) { m.group.visible = false; w.act = act; continue; }
      const x = a[at + 1] + (b[at + 1] - a[at + 1]) * cut, y0 = a[at + 2] + (b[at + 2] - a[at + 2]) * cut, z = a[at + 3] + (b[at + 3] - a[at + 3]) * cut, yaw = a[at + 4] + wrapAngle(b[at + 4] - a[at + 4]) * cut;
      const y = worldY(y0, sea.height(x, z)), far = Math.hypot(x - eye.x, y - eye.y, z - eye.z), fresh = w.act === SHARK.GONE;
      if (act !== w.act) { if (!fresh) this.heard(act, w.act, far, x, y, z, depths, audio); w.act = act; w.t = a[0]; }
      if (fresh) { w.x = x; w.y = y; w.z = z; w.yaw = yaw; w.speed = SHARKS.cruise; w.bend = 0; w.hp = 1; }
      if (a[at + 6] < w.hp - 0.01) audio.smack(far);
      w.hp = a[at + 6];
      const by = 1 / Math.max(dt, 1e-3), ease = 1 - Math.exp(-dt * 8);
      w.speed += (Math.min(12, Math.hypot(x - w.x, z - w.z) * by) - w.speed) * ease;
      w.bend += (clamp(wrapAngle(yaw - w.yaw) * by, -2, 2) * 0.4 - w.bend) * ease * 0.5;
      w.x = x; w.y = y; w.z = z; w.yaw = yaw;
      m.group.visible = far < sight + 4;
      const age = t - w.t;
      if (act === SHARK.RUSH && (w.foam -= dt) < 0) { w.foam = 0.05; depths.bubble(x - Math.sin(yaw) * 1.6 + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.4, z - Math.cos(yaw) * 1.6 + (Math.random() - 0.5) * 0.6, 0.02 + Math.random() * 0.05); }
      if (y0 > -1.3 && act !== SHARK.DEAD && far < 120 && (w.foam -= dt) < 0) { w.foam = 0.12; this.onFin(x, z); }
      if (!m.group.visible) continue;
      m.group.position.set(x, y, z); m.group.rotation.set(-(a[at + 5] + (b[at + 5] - a[at + 5]) * cut), yaw, clamp(-w.bend * 0.5, -0.5, 0.5));
      p.speed = act === SHARK.DEAD ? 0 : w.speed; p.bend = w.bend;
      p.jaw = act === SHARK.TURN ? 0.25 + 0.55 * clamp(age / SHARKS.turn, 0, 1) : act === SHARK.RUSH ? 1 : act === SHARK.DEAD ? 0.4 : 0;
      p.roll = act === SHARK.DEAD ? Math.PI * clamp(age / 2.5, 0, 1) : 0;
      m.animate(p, dt);
    }
  }
  private heard(act: number, was: number, far: number, x: number, y: number, z: number, depths: Underworld, audio: Audio): void {
    // Only somebody in the water hears it: that is who it has come for.
    if (this.net!.self.frame !== FRAME.WATER) return;
    if (act === SHARK.CIRCLE && was === SHARK.CRUISE) audio.prowl(far, 0.6);
    else if (act === SHARK.TURN) audio.prowl(far, 1);
    else if (act === SHARK.RUSH) audio.rush(far);
    else if (act === SHARK.PASS) { if (was === SHARK.RUSH) audio.chomp(far); depths.gulp(x + Math.sin(this.began[0].yaw), y, z, 14); }
  }
  /** All of them in view, so they are drawn once before play. */
  all(): void { for (const m of this.meshes) m.group.visible = true; }
}
