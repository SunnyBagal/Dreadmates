import * as THREE from 'three';
import {
  BODIES, BOON, FLEET, FOE_MEN, HERO, ITEM, LIKE, RAIDER_LIKE, SHIPS, STATION, STRAW, WORK, charges, clamp, falseShip, foeOf, likeMan, likeOf, lookedAt, onDeck, onFoe, onShip, packLike, shipPose, strawOut, wrapAngle,
  type PlayerState, type Pose,
} from '@dreadmates/shared';
import type { ArmsView } from '../scene/arms.ts';
import { CrewMesh, type CrewView } from '../scene/crew.ts';
import type { Env } from '../scene/env.ts';
import { farShip, type ShipMesh } from '../scene/shipmesh.ts';
import { lookOf } from '../scene/newcomers.ts';
import { submerge } from '../scene/water.ts';
import { C, S } from '../timeline.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, stand, workOf } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by;

/** Standing still, whoever it is of. */
const VIEW: CrewView = { frame: 0, speed: 0, forward: 1, station: STATION.NONE, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0, item: 0, blow: 9, charge: 0, cut: 0, guard: 0, aim: true };
/** What somebody is seen to have in hand. */
const held = (p: PlayerState): number => (p.station !== STATION.NONE || p.load ? ITEM.HANDS : p.item ?? 0);
/** One double as it is drawn: a whole body like anybody's, and what is remembered of it from frame to frame. */
interface Body {
  mesh: CrewMesh; on: boolean;
  /** When the server says it was set down, or -1 for our own until it has said so. */
  from: number;
  frame: number; x: number; y: number; z: number; yaw: number; who: number; item: number; look: number;
  /** What hangs over it, as it was over the real one. */
  name: string; captain: boolean; crest: THREE.Vector3;
}
/** Somebody a double may be made of, or is asked for: whose likeness, and where. */
interface Ask { from: number; slot: number; frame: number; x: number; y: number; z: number; yaw: number; who: number; item: number }
/** How far off a raider still turns a double's head. */
const HEEDS = 70, MAN = 0.95;

/** Silk: the doubles, the soot they burst into, and the ships that are not there. */
export class SilkView implements HeroView {
  readonly group = new THREE.Group();
  private bodies: Body[]; private ships: THREE.Mesh[]; private hulls: THREE.BufferGeometry[]; private ours: ShipMesh | undefined;
  /** The hands of everybody, to put in a double's what the real one holds. */
  arms: ArmsView | undefined;
  /** Our own newest, set down before the server has said so: when, and the last it had told us of then. And one we have just changed places with. */
  private fresh: (Ask & { at: number; after: number }) | undefined; private swapped: { at: number; x: number; y: number; z: number; yaw: number } | undefined;
  private mine = { knack: 0, x: 0, z: 0 }; private spot = new THREE.Vector3(); private asks: Ask[] = [];
  private at = new THREE.Vector3(); private to = { x: 0, z: 0, heading: 0 }; private pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Bits of the false ships still afloat, as last drawn, and what the wake of each still owes. */
  private fleet = 0; private owed = 0;

  constructor(env: Env) {
    this.bodies = Array.from({ length: STRAW.most }, () => ({ mesh: new CrewMesh(lookOf(HERO.SILK), env), on: false, from: 0, frame: 0, x: 0, y: 0, z: 0, yaw: 0, who: 0, item: 0, look: 0, name: '', captain: false, crest: new THREE.Vector3() }));
    this.hulls = SHIPS.map(farShip);
    const wood = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), env);
    this.ships = Array.from({ length: FLEET.ships }, () => new THREE.Mesh(this.hulls[0], wood));
    for (const o of [...this.bodies.map((q) => q.mesh.group), ...this.ships]) { o.visible = false; this.group.add(o); }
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

  draw(v: View): void { this.doubles(v); this.mist(v); this.sail(v); }

  /** What is written over each double, and where: for the names. */
  *tags(own: number): Generator<{ i: number; text: string; captain: boolean; x: number; y: number; z: number }> {
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i], g = b.mesh.group.position;
      // Whoever made it is told which is which. Nobody else is.
      const text = !b.on ? '' : b.look === own ? `${b.name || 'Raider'} (double)` : b.name;
      yield { i, text, captain: b.captain, x: g.x + b.crest.x, y: g.y + b.crest.y + 0.03, z: g.z + b.crest.z };
    }
  }

  private doubles(v: View): void {
    const me = v.net.self, silk = me.hero === HERO.SILK, out = silk && strawOut(me), like = silk ? this.like(v) : 0, { mine, asks } = this;
    let last = 0; asks.length = 0;
    const w = v.net.voyage.works;
    if (w) for (let i = 0; i < w.length; i++) if (w[i].kind === WORK.STRAW && w[i].until > v.t) { const o = w[i], { who, item } = likeOf(o.n); asks.push({ from: o.from, slot: o.slot, frame: o.frame, x: o.x, y: o.y, z: o.z, yaw: o.yaw, who, item }); if (o.slot === v.net.slot) last = Math.max(last, o.from); }
    asks.sort((a, b) => a.from - b.from);
    // Our own is set down the moment we press, ahead of the server's word.
    if (out && me.knack! > mine.knack + 30) this.fresh = { from: -1, slot: v.net.slot, frame: me.frame, x: me.ax!, y: me.ay!, z: me.az!, yaw: me.yaw, ...likeOf(like), at: v.clock, after: last };
    else if (out && !this.fresh && Math.hypot(me.ax! - mine.x, me.az! - mine.z) > 0.05 && !asks.some((a) => a.slot === v.net.slot && Math.hypot(a.x - me.ax!, a.z - me.az!) < 0.05)) {
      this.swapped = { at: v.clock, x: me.ax!, y: me.ay!, z: me.az!, yaw: me.yaw };
      this.pop(v, inWorld(v, me.frame, me.ax!, me.ay!, me.az!, this.at)); this.pop(v, v.feet, v.first);
    }
    mine.knack = out ? me.knack! : 0; mine.x = me.ax ?? 0; mine.z = me.az ?? 0;
    if (this.fresh && (last > this.fresh.after || !out || v.clock - this.fresh.at > 1.5)) {
      // The server has it now: the same body stands on.
      const b = this.bodies.find((q) => q.on && q.from === -1); if (b && last > this.fresh.after) b.from = last;
      this.fresh = undefined;
    }
    if (this.fresh) asks.push(this.fresh);
    if (this.swapped) {
      const s = this.swapped, a = asks.findLast((q) => q.slot === v.net.slot);
      if (!a || !out || v.clock - s.at > 1.5 || Math.hypot(a.x - s.x, a.z - s.z) < 0.05) this.swapped = undefined; else Object.assign(a, { x: s.x, y: s.y, z: s.z, yaw: s.yaw });
    }
    while (asks.length > this.bodies.length) asks.shift();
    for (const b of this.bodies) if (b.on && !asks.some((a) => a.from === b.from)) b.on = b.mesh.group.visible = false;
    for (const a of asks) {
      let b = this.bodies.find((q) => q.on && q.from === a.from);
      if (!b) { b = this.bodies.find((q) => !q.on)!; b.on = true; b.from = a.from; this.appear(v, b, a); }
      this.show(v, b, a);
    }
    if (silk && v.awake) { if (charges(me) > 0) v.hint = `As ${this.called(v, likeOf(like).who, true)}`; else if (out) v.hint = `Swap ${Math.ceil(me.knack! / 60)}`; }
  }
  private called(v: View, who: number, brief = false): string { return who >= RAIDER_LIKE ? (brief ? 'a raider' : '') : who === v.net.slot && brief ? 'you' : v.net.mateAt(who)?.name ?? ''; }
  private appear(v: View, b: Body, a: Ask): void {
    b.yaw = a.yaw; b.crest.set(0, 0, 0); b.look = a.slot;
    b.captain = a.who < RAIDER_LIKE && v.net.voyage.captain === a.who + 1; b.name = this.called(v, a.who);
    // A likeness of Silk stands just where Silk did, so there is nothing to see. Anybody else has to come from somewhere.
    if (a.who !== a.slot || a.slot === v.net.slot) this.pop(v, inWorld(v, a.frame, a.x, a.y, a.z, this.at), a.slot === v.net.slot && v.first);
  }
  private show(v: View, b: Body, a: Ask): void {
    const { mesh } = b, g = mesh.group, raider = a.who >= RAIDER_LIKE, hero = raider ? 0 : v.net.mateAt(a.who)?.hero ?? HERO.SILK;
    if (Math.hypot(a.x - b.x, a.z - b.z) > 0.3) b.yaw = a.yaw;
    Object.assign(b, { frame: a.frame, x: a.x, y: a.y, z: a.z, who: a.who, item: a.item });
    if (b.name === '' && !raider) b.name = this.called(v, a.who);
    mesh.wear(raider ? (a.who - RAIDER_LIKE) % FOE_MEN ? 5 : 4 : lookOf(hero || HERO.SILK));
    // It keeps its face to the nearest enemy, as anybody would, and looks about when there is none.
    const at = inWorld(v, a.frame, a.x, a.y, a.z, this.at), deck = onShip(a.frame) ? v.pose.heading : onFoe(a.frame) ? v.fight.foes[foeOf(a.frame)]?.pose.heading ?? 0 : 0;
    let near = HEEDS, goal = a.yaw + Math.sin(v.clock * 0.5 + a.who) * 0.45, pitch = Math.sin(v.clock * 0.37 + a.who * 2) * 0.08;
    const heed = (o: THREE.Object3D): void => { if (!o.visible) return; const q = o.getWorldPosition(this.spot), far = q.distanceTo(at); if (far < near && far > 0.3) { near = far; goal = Math.atan2(q.x - at.x, q.z - at.z) - deck; pitch = Math.atan2(q.y - at.y, Math.max(1, Math.hypot(q.x - at.x, q.z - at.z))); } };
    if (raider) { for (const c of v.crew) heed(c.group); } else for (const f of v.fight.foes) if (f.seen) for (const c of f.crew) heed(c.group);
    b.yaw += clamp(wrapAngle(goal - b.yaw) * (1 - Math.exp(-3 * v.dt)), -3 * v.dt, 3 * v.dt);
    stand(v, g, a.frame, a.x, a.y, a.z, b.yaw);
    Object.assign(VIEW, { frame: a.frame, pitch, time: v.t + a.who * 1.7, item: a.item, hero, raider });
    this.arms?.give(mesh, a.item);
    mesh.soak(!onDeck(a.frame)); mesh.animate(VIEW, v.dt);
    const c = v.camera.position, p = g.position;
    g.visible = !(Math.hypot(c.x - p.x, c.z - p.z) < 0.6 && c.y > p.y - 0.2 && c.y < p.y + 2.2) && Math.hypot(c.x - p.x, c.z - p.z) < v.env.sight + 1;
    mesh.crest(this.spot).sub(p); if (b.crest.y === 0) b.crest.copy(this.spot); else b.crest.lerp(this.spot, 1 - Math.exp(-v.dt * 9));
  }
  /** Whose likeness it would be if we pressed now, by the rule the server goes by, from where they are drawn. */
  private like(v: View): number {
    const me = v.net.self; let best = Infinity, n = packLike(v.net.slot, held(me));
    const T = v.net.timeline.now, below = (frame: number, y: number): boolean => onShip(frame) && y < v.def.deck - 0.5, low = below(me.frame, me.y);
    v.crew.forEach((c, i) => {
      const q = i === v.net.slot ? undefined : v.net.mateAt(i), p = c.group.position;
      if (!q || !c.group.visible || below(T[S.crew + i * C.size + C.frame], T[S.crew + i * C.size + C.y]) !== low) return;
      const off = lookedAt(v.eye, v.look, p.x, p.y + LIKE.high, p.z); if (off < best) { best = off; n = packLike(i, v.net.armsOf(i)?.item ?? 0); }
    });
    for (const f of v.fight.foes) if (f.seen) f.crew.forEach((c, i) => {
      if (!c.group.visible || !(f.men.bits >> i & 1)) return;
      const p = c.group.getWorldPosition(this.spot), off = lookedAt(v.eye, v.look, p.x, p.y + MAN, p.z); if (off < best) { best = off; n = packLike(likeMan(f.id, i), f.men.item(i)); }
    });
    return n;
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
    this.at.set(m.x, m.y, m.z);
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
