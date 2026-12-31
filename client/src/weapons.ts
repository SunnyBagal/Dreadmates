import * as THREE from 'three';
import {
  CUT, EYE, FOE_MEN, FRAME, ITEM, foeMan, BODIES, RAIDER, aimAt, canPlank, flyBall, gunOf, holeInReach, isUnder, loaded, strays, wields,
  type PlayerState, type Pose, type Sea, type ShipDef, type Timber, type Vec3,
} from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import type { Hud } from './hud.ts';
import type { Net } from './net.ts';
import { Steel } from './steel.ts';
import { HOLD } from './scene/fencer.ts';
import { ArmsView, loading } from './scene/arms.ts';
import type { CrewMesh, CrewView } from './scene/crew.ts';
import type { Spray } from './scene/spray.ts';
import type { Wake } from './scene/wake.ts';
import { S } from './timeline.ts';

/** Seconds the dot stays red after a ball to the head. */
const HEADED = 0.34;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
interface Shot { t: number; slot: number; item: number; a: number[]; b: number[]; k: string; head?: true }
interface Cut { t: number; slot: number; cut: number; at: number[][] }
/** A blow met by a raised blade. */
interface Met { t: number; slot: number; how: number }

/** Everything seen and heard of swords and guns. Our own answer on the step we press; what they hit is the server's word. */
export class Weapons {
  readonly view: ArmsView;
  /** Seconds since our last hit landed, for the crosshair. */
  struck = 9;
  /** The same for the last ball that found a head. */
  headed = 9;
  /** Seconds since each crew slot's last blow. */
  private since = new Float32Array(BODIES).fill(9);
  private seen = new Int16Array(BODIES).fill(-1);
  /** What each last had in hand, to hear it drawn. */
  private had = new Int16Array(BODIES).fill(-1);
  readonly steel: Steel;
  /** The same for the raider's men. */
  private theirs: number[] = [];
  private queue: { type: string; m: any }[] = [];
  private part = -1;
  private a = vec(); private b = vec(); private d = vec(); private e = vec();
  private look = new THREE.Vector3();
  /** Our own ship first, then the raiders. `about` is those of them that are there. */
  private wood: Timber[]; private about: Timber[] = [];
  private timber(T: ArrayLike<number>): Timber[] { const { about, wood } = this; about.length = 0; about.push(wood[0]); for (const f of this.fight.foes) if (f.is(T)) about.push(wood[f.id + 1]); return about; }
  private slot: number;
  private fight: Fight; private spray: Spray; private wake: Wake; private audio: Audio; private crew: CrewMesh[];

  constructor(camera: THREE.PerspectiveCamera, slot: number, def: ShipDef, ours: Pose, crew: CrewMesh[], fight: Fight, spray: Spray, wake: Wake, audio: Audio) {
    this.slot = slot; this.fight = fight; this.spray = spray; this.wake = wake; this.audio = audio; this.crew = crew;
    this.view = new ArmsView(camera, slot);
    this.steel = new Steel(fight, audio);
    this.wood = [{ def, pose: ours }, ...fight.foes.map((f) => ({ def: RAIDER, pose: f.pose }))];
  }
  receive(type: string, m: any): void { this.queue.push({ type, m }); }

  /** What crew member `slot` has in hand and is doing with it, written into the view they are drawn from. Call for each before they are animated. */
  dress(slot: number, mine: boolean, net: Net, v: CrewView, dt: number): void {
    const a = mine ? net.self : net.armsOf(slot), free = v.station === 0 && !v.load && !v.busy && (a?.item === ITEM.SWORD || !isUnder({ frame: v.frame, y: v.y }));
    this.since[slot] += dt;
    v.item = a && free ? a.item ?? 0 : ITEM.HANDS;
    v.charge = a ? loading(v.item, a.charge ?? 0) : 0;
    if (!mine && a) {
      const was = this.seen[slot], now = a.blows ?? 0;
      this.seen[slot] = now;
      // Guns are shown fired by their own message, on the moment. A swing has nothing else to tell of it.
      if (was >= 0 && was !== now && v.item === ITEM.SWORD) { this.strikes(slot); this.steel.swing(a.cut ?? 0, this.away(slot), v.frame === FRAME.WATER); }
    }
    this.steel.drew(v.item, this.had[slot], mine ? 0 : this.away(slot), v.frame === FRAME.WATER); this.had[slot] = v.item;
    v.blow = this.since[slot]; v.cut = a?.cut ?? 0; v.guard = a?.guard ?? 0; v.aim = true;
    this.view.give(this.crew[slot], v.item);
  }
  /** Metres from our eyes to one of the crew. */
  private away(slot: number): number { return this.crew[slot].group.position.distanceTo(this.eye); }
  private eye = new THREE.Vector3();
  private strikes(slot: number): void { this.since[slot] = 0; }

  /** Before inputs are sent: what the crosshair is on, and which moment we are looking at. */
  aim(controls: Controls, net: Net, camera: THREE.PerspectiveCamera, feet: THREE.Vector3): void {
    const T = net.timeline.now, look = camera.getWorldDirection(this.look), eyeY = feet.y + EYE;
    // In third person the camera sits off to one side, so aim from the eyes at what the crosshair covers.
    let far = 25;
    const off = Math.hypot(camera.position.x - feet.x, camera.position.y - eyeY, camera.position.z - feet.z);
    let near = Infinity;
    for (const f of this.fight.foes) if (f.is(T)) {
      const dx = T[S.fx + f.o] - camera.position.x, dz = T[S.fz + f.o] - camera.position.z, along = dx * look.x + dz * look.z;
      if (along > 0 && along < near && Math.abs(dx * look.z - dz * look.x) < 9) near = far = along;
    }
    if (off < 0.3) far = 1000;
    const x = camera.position.x + look.x * far - feet.x, y = camera.position.y + look.y * far - eyeY, z = camera.position.z + look.z * far - feet.z;
    const yaw = Math.atan2(x, z);
    // Struck silly, what they fire does not go where they look.
    strays(net.self, this.stray);
    const aim = yaw + this.stray.yaw;
    controls.aimYaw = aim < 0 ? aim + Math.PI * 2 : aim % (Math.PI * 2);
    controls.aimPitch = Math.atan2(y, Math.hypot(x, z)) + this.stray.pitch;
    controls.saw = Math.round(T[S.t] * 60) & 0xffff;
    const p = net.self;
    controls.mending = p.frame === FRAME.SHIP && p.station === 0 && (holeInReach(net.holes, p) !== undefined || canPlank(net.ship, p, net.voyage.hull, net.voyage.planks));
  }

  private firstPerson = true; private stray = { yaw: 0, pitch: 0 };
  private marked = false; private reddened = false;
  /** What is in hand, for the corner of the screen, and a mark on the crosshair when a blow lands. */
  show(hud: Hud, me: PlayerState): void {
    const item = wields(me);
    hud.arms(item, loaded(me, item), gunOf(item)?.holds ?? 0, loading(item, me.charge ?? 0));
    const hit = this.struck < 0.16 || this.fight.sight.home;
    if (hit !== this.marked) { this.marked = hit; document.getElementById('dot')!.classList.toggle('hit', hit); }
    const head = this.headed < HEADED;
    if (head !== this.reddened) { this.reddened = head; document.getElementById('dot')!.classList.toggle('head', head); }
  }

  update(net: Net, controls: Controls, sea: Sea, camera: THREE.PerspectiveCamera, feet: THREE.Vector3, eyes: boolean, dt: number): void {
    const T = net.timeline.now, t = T[S.t], me = net.self, slot = net.slot, item = wields(me);
    this.struck += dt; this.headed += dt; this.firstPerson = eyes;
    for (const f of this.fight.foes) { const { men } = f; men.bits = net.voyage.foes[f.id].men; f.crew.forEach((c, i) => {
      const it = men.item(i), n = f.id * FOE_MEN + i, far = f.seen ? c.group.getWorldPosition(this.look).distanceTo(this.eye) : 99;
      this.view.give(c, it);
      this.steel.drew(it, this.theirs[n] ?? -1, far, false); this.theirs[n] = it;
      if (men.began[i]) { men.began[i] = false; this.steel.threat(men.cut[i], far); }
    }); }
    // The counter goes up on the very step we press, and only then.
    const was = this.seen[slot], now = me.blows ?? 0, more = (now - was) & 255;
    this.seen[slot] = now;
    const blow = was >= 0 && more > 0 && more < 128;
    if (blow) {
      this.strikes(slot);
      if (item === ITEM.SWORD) this.steel.swing(me.cut ?? 0, 0, me.frame === FRAME.WATER);
    }
    this.view.update(eyes, this.busy ? ITEM.HANDS : item, this.since[slot], loading(item, me.charge ?? 0), me.cut ?? 0, me.guard ?? 0, me.frame === FRAME.WATER, me.grounded ? Math.hypot(me.vx, me.vz) : 0, dt);
    this.eye.copy(camera.position);
    if (item === ITEM.SWORD) this.steel.update(this.view.fencer, me.frame === FRAME.WATER, feet, controls.aimYaw, controls.aimPitch, this.timber(T), dt);
    this.trail(slot, eyes, camera);
    if (blow && gunOf(item)) this.fire(item, controls, sea, T, camera, feet, eyes);
    const c = loading(item, me.charge ?? 0), part = c > 0 ? Math.min(2, Math.floor(c * 3)) : -1;
    if (part !== this.part) { this.part = part; if (part >= 0) this.audio.ram(part); }

    while (this.queue.length && (this.queue[0].m.t <= t || this.queue[0].m.slot === slot)) this.play(this.queue.shift()!, slot, T, sea, camera, feet);
  }
  /** The lines that points leave in the air, ours and everybody's. */
  private trail(mine: number, eyes: boolean, camera: THREE.Camera): void {
    const l = this.view.trails;
    l.begin();
    for (let i = 0; i < this.crew.length; i++) if (i !== mine && this.crew[i].group.visible) l.add(this.crew[i].fencer, this.crew[i].place);
    for (const f of this.fight.foes) if (f.seen) for (const c of f.crew) l.add(c.fencer, c.place);
    if (eyes) { camera.updateMatrixWorld(); l.add(this.view.fencer, this.view.place); } else l.add(this.crew[mine].fencer, this.crew[mine].place);
    l.end();
  }
  /** Set while digging, hauling or eating: the weapon is put by. */
  busy = false;

  /** Our own shot, at once: flash, smoke, kick and a streak to where it will most likely end. */
  private fire(item: number, controls: Controls, sea: Sea, T: Float64Array, camera: THREE.PerspectiveCamera, feet: THREE.Vector3, eyes: boolean): void {
    const big = item === ITEM.RIFLE, { a, b, d, e } = this;
    camera.updateMatrixWorld();
    if (eyes) this.view.ownMuzzle(item, a); else this.view.muzzle(this.crew[this.slot], item, a);
    e.x = feet.x; e.y = feet.y + EYE; e.z = feet.z;
    aimAt(controls.aimYaw, controls.aimPitch, d);
    flyBall(e, d, gunOf(item)!.range, (x, z) => sea.height(x, z), this.timber(T), b);
    this.view.streak(a, b);
    this.flash(a, d, big, eyes, T);
    this.audio.shot(0, big);
    this.fight.shake = Math.max(this.fight.shake, big ? 0.5 : 0.28);
  }
  /** Fire and a drifting puff of powder smoke. From behind the gun the smoke is thinner and thrown well clear, so you still see what you shot at. */
  private flash(p: Vec3, d: Vec3, big: boolean, eyes: boolean, T: Float64Array): void {
    const fx = this.fight.fx, k = big ? 1.35 : 1, vx = Math.sin(T[S.heading]) * T[S.speed], vz = Math.cos(T[S.heading]) * T[S.speed], r = Math.random;
    for (let i = 0; i < 3; i++) fx.puffAt(p.x + d.x * i * 0.09 * k, p.y + d.y * i * 0.09 * k, p.z + d.z * i * 0.09 * k, vx + d.x * 4, d.y * 4, vz + d.z * 4, (0.11 - i * 0.02) * k, 0.09, 1, 1);
    // Behind the gun it is blown off to the right and gone sooner: straight ahead it would hang on the crosshair.
    const flat = Math.hypot(d.x, d.z) || 1, rx = eyes ? -d.z / flat * 2.6 : 0, rz = eyes ? d.x / flat * 2.6 : 0;
    for (let i = 0; i < (big ? 6 : 4); i++) {
      const s = (eyes ? 1.6 : 2.4) + r() * (eyes ? 1.4 : 4);
      fx.puffAt(p.x + d.x * 0.2, p.y + d.y * 0.2, p.z + d.z * 0.2, vx + d.x * s + rx * (0.5 + r()) + (r() - 0.5), d.y * s + 0.3 + r() * 0.5, vz + d.z * s + rz * (0.5 + r()) + (r() - 0.5), 0.06 * k, (eyes ? 0.45 : 0.8) + r() * (eyes ? 0.3 : 0.7), 0, eyes ? 0.34 : 0.5);
    }
  }

  private play({ type, m }: { type: string; m: any }, mine: number, T: Float64Array, sea: Sea, camera: THREE.PerspectiveCamera, feet: THREE.Vector3): void {
    if (type === 'cut') {
      const c = m as Cut;
      for (const at of c.at) this.steel.landed(at, c.cut, c.slot === mine, camera.position);
      if (c.slot === mine) this.struck = 0; else this.crew[c.slot]?.fencer.meet(c.cut === CUT.CLEAVE ? HOLD.heavy : HOLD.light);
      return;
    }
    if (type === 'met') {
      const w = m as Met, own = w.slot === mine && this.firstPerson, who = w.slot < 0 ? this.raider(w.slot) : this.crew[w.slot];
      if (who) this.steel.parried(own ? this.view.fencer : who.fencer, own ? this.view.place : who.place, w.how, w.slot === mine, camera.position);
      return;
    }
    const s = m as Shot, { a, b, d } = this, big = s.item === ITEM.RIFLE;
    this.set(a, s.a); this.set(b, s.b);
    if (s.slot !== mine) {
      const man = s.slot < 0 ? this.raider(s.slot) : this.crew[s.slot];
      if (s.slot < 0) { const { id, man } = foeMan(s.slot), f = this.fight.foes[id]; if (f) f.men.since[man] = f.flashed = 0; } else this.strikes(s.slot);
      if (man) this.view.muzzle(man, s.item, a);
      const far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
      d.x = (b.x - a.x) / far; d.y = (b.y - a.y) / far; d.z = (b.z - a.z) / far;
      this.view.streak(a, b);
      this.flash(a, d, big, false, T);
      this.audio.shot(Math.hypot(a.x - camera.position.x, a.y - camera.position.y, a.z - camera.position.z), big);
      // Hit: a jolt, sharper than a near miss.
      if (s.slot < 0 && s.k === 'flesh' && Math.hypot(b.x - feet.x, b.z - feet.z) < 1.2) this.fight.shake = Math.max(this.fight.shake, 0.6);
    } else if (s.head) { this.headed = 0; this.audio.head(); } else if (s.k === 'flesh') this.struck = 0;
    this.land(s.k, b, sea, camera);
  }
  /** The raider's man behind a slot below zero. */
  private raider(slot: number): CrewMesh | undefined { const { id, man } = foeMan(slot); return this.fight.foes[id]?.crew[man]; }
  private set(o: Vec3, a: number[]): void { o.x = a[0]; o.y = a[1]; o.z = a[2]; }
  private dust(p: Vec3): void { for (let i = 0; i < 5; i++) this.fight.fx.puffAt(p.x, p.y, p.z, (Math.random() - 0.5) * 2.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.4, 0.07, 0.35 + Math.random() * 0.2, -0.45, 0.6); }
  private land(k: string, p: Vec3, sea: Sea, camera: THREE.PerspectiveCamera): void {
    const far = Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z);
    if (k === 'sea') { this.spray.splash(p.x, sea.height(p.x, p.z), p.z, 3.4, 14); this.wake.puck(p.x, p.z, 0, 0, 0.5, 0.8, 1.4); }
    else if (k === 'wood') { this.fight.fx.splinters(p, 0, 0, 4); this.audio.smack(far); }
    else if (k === 'ground') { this.dust(p); this.audio.smack(far); }
    else if (k === 'flesh') { this.dust(p); this.audio.smack(far * 0.6); }
  }
}
