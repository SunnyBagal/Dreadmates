import * as THREE from 'three';
import { ACE, FOES, HERO, PLAY, aceAt, aceGrand, aceOf, acePlay, RAIDER, TRICK, clamp, deckHeight, hullHalfWidth, nearSpot, playOf, smoothstep, railSpot, shipToWorld, spotOf, trickMan, trickOf, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { FoeView } from './foe.ts';
import type { BattleFx } from './scene/battle.ts';
import { Builder } from './scene/build.ts';
import type { Env } from './scene/env.ts';
import { surface } from './scene/water.ts';

/** Straight pieces in her line, seconds the hook flies, and seconds a cut line takes to fall. */
const PIECES = 10, FLIES = 0.4, FALLS = 0.8;
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** What a man's hands are at while he does it. See `busy` in the crew's mesh. */
const LULL = 4, TOOLS = 5, DIVE = 6;
/** What a hero's power looks like while he is about it: a captain's trick, or one of its own. */
const LOOKS: Record<number, number> = { [HERO.ROOK]: TRICK.HOOK, [HERO.EMBER]: TRICK.HOT, [HERO.SILK]: TRICK.SMOKE, [HERO.SAFFRON]: TRICK.SMOKE, [HERO.GALE]: LULL, [HERO.TULLY]: TOOLS, [HERO.NIX]: DIVE, [HERO.JUNO]: LULL, [HERO.MARLOW]: TRICK.HOOK, [HERO.SMOKE]: TRICK.SMOKE };
/** Those whose doing goes on being seen after the warning: Silk's smoke and Smoke's, Gale's lull, and Harrow's line. */
const STAYS: readonly number[] = [HERO.SILK, HERO.SMOKE, HERO.GALE, HERO.MARLOW];
/** They stand up to it, in plain sight over the rail: whoever is told to shoot him must be able to see him. Saffron stirs. */
const heroHands = (h: number): number => (h === HERO.SAFFRON ? 3 : 4);
const SEATS = FOES * 2;
const HANDS_AT = { [TRICK.NONE]: 0, [TRICK.SMOKE]: 5, [TRICK.HOT]: 6, [TRICK.HOOK]: 4 } as Record<number, number>;

/** The raider captains' tricks as they are seen and heard: the pot or the brazier at a man's feet, the smoke and the glow, and the line with a hook on it. */
export class TrickView {
  readonly group = new THREE.Group();
  private rope: THREE.InstancedMesh; private claw: THREE.InstancedMesh; private pot: THREE.InstancedMesh;
  /** For each raider's captain, and then for the heroes of each: what we last saw her at, seconds since that began, seconds since her line was cut, and its two ends. */
  private each = Array.from({ length: SEATS }, () => ({ kind: 0, play: 0, age: 0, cut: 9, due: 0, a: new THREE.Vector3(), b: new THREE.Vector3() }));
  private p: Vec3 = { x: 0, y: 0, z: 0 }; private u = new THREE.Vector3(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  private vx = 0; private vz = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion();

  constructor(env: Env) {
    const rope = new Builder(); rope.color(0xa8804c); rope.bar([0, 0, 0], [0, 0, 1], 0.05, 0.05, 6, false);
    const claw = new Builder(); claw.color(0x34353a); claw.bar([0, 0, -0.3], [0, 0, 0.3], 0.05, 0.05, 6);
    for (let i = 0; i < 4; i++) { const x = Math.sin(i * 1.571), y = Math.cos(i * 1.571); claw.bar([0, 0, 0.3], [x * 0.3, y * 0.3, 0.22], 0.05, 0.04, 5); claw.bar([x * 0.3, y * 0.3, 0.22], [x * 0.38, y * 0.38, -0.08], 0.04, 0.008, 5); }
    const pot = new Builder(); pot.color(0x2c2b2e); pot.spin([0, 0.28, 0], [0, 1, 0], [[0, 0], [0.24, 0.02], [0.33, 0.2], [0.31, 0.36], [0.36, 0.4], [0.27, 0.38], [0.2, 0.3]], 12);
    for (let i = 0; i < 3; i++) { const x = Math.sin(i * 2.094) * 0.3, z = Math.cos(i * 2.094) * 0.3; pot.bar([x, 0, z], [x * 0.75, 0.36, z * 0.75], 0.03, 0.03, 5); }
    pot.color(0xff7a2a, 1.6); pot.disc([0, 0.6, 0], [0, 1, 0], 0, 0.24, 10);
    const make = (g: THREE.BufferGeometry, rough: number, n: number) => { const o = new THREE.InstancedMesh(g, surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough }), env), n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.visible = false; o.castShadow = true; this.group.add(o); return o; };
    this.rope = make(rope.build(false), 0.95, SEATS * PIECES); this.claw = make(claw.build(false), 0.6, SEATS); this.pot = make(pot.build(false), 0.7, SEATS);
  }

  /** `byte` is what the server says of her captain, and `aces` of the heroes aboard. After she and her men have been placed. */
  draw(f: FoeView, byte: number, aces: number, def: ShipDef, ours: Pose, fx: BattleFx, audio: Audio, ear: THREE.Vector3, speed: number, t: number, dt: number): void {
    f.men.trick = -1;
    if (f.seen) for (let i = 0; i < f.men.over.length; i++) this.bubbles(f, i, ours, fx, dt);
    this.one(f, f.id, f.seen ? trickOf(byte) : 0, playOf(byte), trickMan(byte), HANDS_AT[trickOf(byte)], spotOf(byte), def, ours, fx, audio, ear, speed, t, dt);
    const which = aceAt(aces), h = aceOf(aces, which), p = acePlay(aces), look = LOOKS[h] ?? 0;
    this.one(f, FOES + f.id, f.seen && p && (p === PLAY.WARNING || !aceGrand(aces) && STAYS.includes(h)) ? look : 0, p, ACE.men[which], heroHands(h), this.spots[f.id], def, ours, fx, audio, ear, speed, t, dt);
    // The line holds where it struck: on our rail, at the place nearest to him who threw it.
    if (h === HERO.MARLOW && p === PLAY.WARNING) { const at = f.men.place(ACE.men[which]), w = shipToWorld(f.pose, at.x, at.y, at.z, this.p); worldToShip(ours, w.x, w.y, w.z, w); this.spots[f.id] = nearSpot(def, w.x, w.z); }
    // Smoke takes a second to stand about her and another to blow away.
    const smoked = f.seen && (trickOf(byte) === TRICK.SMOKE && playOf(byte) === PLAY.ON || p === PLAY.ON && !aceGrand(aces) && (h === HERO.SILK || h === HERO.SMOKE));
    this.veils[f.id] = clamp(this.veils[f.id] + (smoked ? dt : -dt), 0, 1);
  }
  private spots = Array.from({ length: FOES }, () => 0); private veils = Array.from({ length: FOES }, () => 0);
  /** How much of a man of hers her own smoke hides from an eye so many metres away, 0 to 1. Close by he is still an outline one knows. */
  hides(id: number, far: number): number { return this.veils[id] * smoothstep(6, 14, far); }
  private one(f: FoeView, seat: number, kind: number, now: number, man: number, hands: number, spot: number, def: ShipDef, ours: Pose, fx: BattleFx, audio: Audio, ear: THREE.Vector3, speed: number, t: number, dt: number): void {
    const e = this.each[seat], play = kind ? now : 0, at = f.men.place(man), far = Math.hypot(f.pose.x - ear.x, f.pose.z - ear.z);
    if (kind !== e.kind || play !== e.play) { if (e.kind === TRICK.HOOK && e.play === PLAY.ON && f.seen) e.cut = 0; this.heard(kind, play, far, audio); e.kind = kind; e.play = play; e.age = 0; }
    e.age += dt; e.cut += dt;
    // What rises from her deck has her own way on it.
    this.vx = Math.sin(f.pose.heading) * speed * 0.9; this.vz = Math.cos(f.pose.heading) * speed * 0.9;
    const warns = play === PLAY.WARNING;
    if (warns) { f.men.trick = man; f.men.pose = hands; }
    this.brazier(f, seat, e, warns && (kind === TRICK.SMOKE || kind === TRICK.HOT), kind, at, fx, dt);
    if (kind === TRICK.SMOKE && play === PLAY.ON) this.smoke(f, e, fx, dt);
    this.line(f, seat, e, warns, kind, at, spot, def, ours, t);
    if (kind === LULL) this.lull(f, e, at, ours, warns, fx, dt);
  }
  /** After every raider has been seen to. */
  flush(): void {
    let line = false, pot = false;
    for (const e of this.each) { line ||= e.cut < FALLS || e.kind === TRICK.HOOK && e.play > 0; pot ||= e.play === PLAY.WARNING && (e.kind === TRICK.SMOKE || e.kind === TRICK.HOT); }
    this.rope.visible = this.claw.visible = line; this.pot.visible = pot;
    if (line) this.rope.instanceMatrix.needsUpdate = this.claw.instanceMatrix.needsUpdate = true;
    if (pot) this.pot.instanceMatrix.needsUpdate = true;
  }

  private heard(kind: number, play: number, far: number, audio: Audio): void {
    if (play === PLAY.WARNING) {
      if (kind === TRICK.SMOKE) audio.play(far, 90, (n, a) => { a.hiss(0.5 * n, 900, 300, 1.8, 0, 'bandpass'); a.tone(0.3 * n, 180, 120, 0.5); });
      else if (kind === TRICK.HOT) audio.play(far, 90, (n, a) => { for (let i = 0; i < 4; i++) { a.hiss(0.45 * n, 420, 1500, 0.6, i * 0.95, 'bandpass'); a.tone(0.3 * n, 520, 480, 0.12, i * 0.95 + 0.6, 'triangle'); } });
      else audio.play(far, 70, (n, a) => { for (let i = 0; i < 7; i++) a.hiss(0.45 * n, 500, 1900, 0.2, i * 0.28, 'bandpass'); });
    } else if (play === PLAY.ON) {
      if (kind === TRICK.SMOKE) audio.play(far, 110, (n, a) => { a.tone(0.6 * n, 90, 40, 0.5); a.hiss(0.6 * n, 700, 200, 1.4); });
      else if (kind === TRICK.HOOK) audio.play(Math.min(far, 6), 60, (n, a) => { a.hiss(0.5 * n, 500, 2600, 0.35, 0, 'bandpass'); a.tone(0.7 * n, 210, 70, 0.22, FLIES, 'triangle'); a.hiss(0.5 * n, 3000, 900, 0.08, FLIES); a.tone(0.22 * n, 62, 95, 0.9, FLIES + 0.2, 'sawtooth'); });
    }
  }
  /** A pot of coals or of pitch at his feet. */
  private brazier(f: FoeView, seat: number, e: { age: number; due: number }, on: boolean, kind: number, at: { x: number; y: number; z: number }, fx: BattleFx, dt: number): void {
    if (!on) { this.pot.setMatrixAt(seat, GONE); return; }
    const r = Math.random, p = shipToWorld(f.pose, at.x + (at.x > 0.3 ? 0.35 : -0.35), at.y, at.z + 0.75, this.p), k = clamp(e.age / 0.3, 0, 1);
    this.pot.setMatrixAt(seat, this.m.compose(this.u.set(p.x, p.y, p.z), f.tilt, this.s.setScalar(k)));
    for (e.due += dt * 26; e.due > 1; e.due--) {
      const hot = kind === TRICK.HOT;
      if (r() < (hot ? 0.55 : 0.2)) fx.puffAt(p.x + (r() - 0.5) * 0.3, p.y + 0.7, p.z + (r() - 0.5) * 0.3, this.vx + (r() - 0.5) * 0.6, 1.8 + r() * 1.4, this.vz + (r() - 0.5) * 0.6, 0.24, 0.45, 1, 1);
      else if (hot && r() < 0.6) fx.sparkAt(p.x, p.y + 0.75, p.z, this.vx + (r() - 0.5) * 2.4, 3 + r() * 3, this.vz + (r() - 0.5) * 2.4, 0.07, 0.8);
      else fx.puffAt(p.x, p.y + 0.85, p.z, this.vx * 0.8 + (r() - 0.5) * 0.8, 2.6 + r() * 1.4, this.vz * 0.8 + (r() - 0.5) * 0.8, 0.4, 1.7, hot ? 0.3 : -0.65, hot ? 0.45 : 0.75);
    }
  }
  /** Somebody swims for our side under water: white water over him all the way, so that he can be met. */
  private bubbles(f: FoeView, i: number, ours: Pose, fx: BattleFx, dt: number): void {
    const at = f.men.place(i), r = Math.random;
    if (!f.men.over[i] || at.y > -0.4 || !f.men.stands(i)) return;
    const p = shipToWorld(ours, at.x, at.y, at.z, this.p);
    for (let n = dt * 45; n > r(); n--) fx.puffAt(p.x + (r() - 0.5) * 1.3, 0.25 + r() * 0.4, p.z + (r() - 0.5) * 1.3, (r() - 0.5) * 1.6, 1.2 + r() * 1.8, (r() - 0.5) * 1.6, 0.4 + r() * 0.3, 0.9, 0.25, 0.85);
  }
  /** Gale draws the wind in: wisps from our sail to his hands. */
  private lull(f: FoeView, e: { due: number }, at: { x: number; y: number; z: number }, ours: Pose, warns: boolean, fx: BattleFx, dt: number): void {
    const r = Math.random, p = shipToWorld(f.pose, at.x, at.y + 2, at.z, this.p);
    for (e.due += dt * (warns ? 16 : 34); e.due > 1; e.due--) {
      if (warns) { const a = r() * 6.28; fx.puffAt(p.x + Math.sin(a) * 1.3, p.y + r() * 0.8, p.z + Math.cos(a) * 1.3, Math.cos(a) * 5 + this.vx, 0.6, -Math.sin(a) * 5 + this.vz, 0.35, 0.7, 0.25, 0.8); continue; }
      const dx = p.x - ours.x, dz = p.z - ours.z, far = Math.hypot(dx, dz) || 1, k = r() * 0.8;
      fx.puffAt(ours.x + dx * k + (r() - 0.5) * 4, ours.y + 7 - 4 * k + (r() - 0.5) * 3, ours.z + dz * k + (r() - 0.5) * 4, dx / far * 16, 0.2, dz / far * 16, 0.55, 0.9, 0.25, 0.7);
    }
  }
  /** A bank of it all along her, low at the rail and thinning at the top. */
  private smoke(f: FoeView, e: { age: number; due: number }, fx: BattleFx, dt: number): void {
    // The air stops it soon, and she sails on: it is made far enough ahead for her to be in the middle of it.
    const r = Math.random, ahead = Math.hypot(this.vx, this.vz) * 0.8;
    for (e.due += dt * (e.age < 0.8 ? 75 : 50); e.due > 1; e.due--) {
      const z = RAIDER.stern + r() * (RAIDER.bow - RAIDER.stern), side = r() < 0.5 ? 1 : -1, p = shipToWorld(f.pose, side * (hullHalfWidth(RAIDER, z) * (0.6 + r() * 0.7)), RAIDER.deck + r() * 2.2, z + ahead, this.p);
      fx.puffAt(p.x, p.y, p.z, this.vx + (r() - 0.5) * 1.8, 0.5 + r() * 0.9, this.vz + (r() - 0.5) * 1.8, 1.7 + r() * 0.8, 1.5 + r() * 0.8, -0.65, 0.95);
    }
  }
  /** Round and round over his head, then through the air, then taut from her rail to ours; and down into the sea when it is cut. */
  private line(f: FoeView, seat: number, e: { age: number; cut: number; play: number; a: THREE.Vector3; b: THREE.Vector3 }, warns: boolean, kind: number, at: { x: number; y: number; z: number }, spot: number, def: ShipDef, ours: Pose, t: number): void {
    const hook = kind === TRICK.HOOK && e.play > 0, { a, b, p } = this.at(e);
    if (!hook && e.cut >= FALLS) { for (let n = 0; n < PIECES; n++) this.rope.setMatrixAt(seat * PIECES + n, GONE); this.claw.setMatrixAt(seat, GONE); return; }
    let k = 1, sag = 0, fallen = 0;
    if (hook && warns) {
      const g = t * 9, wide = 0.7 + Math.min(1, e.age) * 0.7;
      shipToWorld(f.pose, at.x, at.y + 2, at.z, p); a.set(p.x, p.y, p.z); b.set(p.x + Math.sin(g) * wide, p.y + 0.55, p.z + Math.cos(g) * wide); sag = -0.05;
    } else if (hook) {
      railSpot(def, spot, p); shipToWorld(ours, p.x, p.y + 0.1, p.z, p); b.set(p.x, p.y, p.z);
      const l = worldToShip(f.pose, p.x, p.y, p.z, p), z = clamp(l.z, RAIDER.stern + 1.5, RAIDER.bow - 2.5), side = l.x < 0 ? -1 : 1;
      shipToWorld(f.pose, side * hullHalfWidth(RAIDER, z), deckHeight(RAIDER, z) + RAIDER.rail, z, p); a.set(p.x, p.y, p.z);
      k = clamp(e.age / FLIES, 0, 1); sag = k < 1 ? -0.1 * a.distanceTo(b) * (1 - k) : 0.15 + Math.sin(t * 29) * 0.02;
    } else { fallen = e.cut / FALLS; sag = fallen * fallen * 3; }
    const { u, v } = this, spotAt = (s: number, out: THREE.Vector3): THREE.Vector3 => { out.lerpVectors(a, b, s * k); out.y -= sag * 4 * s * (1 - s) + fallen * fallen * 6 * s; return out; };
    spotAt(0, u);
    for (let n = 0; n < PIECES; n++) {
      spotAt((n + 1) / PIECES, v); this.q.setFromRotationMatrix(this.m.lookAt(v, u, this.up));
      this.rope.setMatrixAt(seat * PIECES + n, this.m.compose(u, this.q, this.s.set(1, 1, u.distanceTo(v) * 1.03)));
      u.copy(v);
    }
    this.claw.setMatrixAt(seat, this.m.compose(u, this.q, this.s.setScalar(0.7)));
  }
  private ends = { a: new THREE.Vector3(), b: new THREE.Vector3(), p: this.p };
  private at(e: { a: THREE.Vector3; b: THREE.Vector3 }): { a: THREE.Vector3; b: THREE.Vector3; p: Vec3 } { this.ends.a = e.a; this.ends.b = e.b; return this.ends; }
}
