import * as THREE from 'three';
import {
  ACE, GUN, RAIDER, aceOf, heave, RAIDER_FLAGS, RAIDER_POSTS, STATION, clamp, sailEfficiency, shipPose, windDirection, wrapAngle,
  type Pose, type Sea,
  type Work,
} from '@dreadmates/shared';
import { CrewMesh, type CrewView } from './scene/crew.ts';
import type { Env } from './scene/env.ts';
import { lookOf } from './scene/newcomers.ts';
import { HoldDamage } from './scene/hold.ts';
import { RaiderCrew } from './scene/raiders.ts';
import { ShipMesh, type ShipPose } from './scene/shipmesh.ts';
import type { Wake } from './scene/wake.ts';
import type { Fight } from './fight.ts';
import type { Net } from './net.ts';
import { kick } from './kick.ts';
import { RAID, S } from './timeline.ts';

/** How a plain hand of hers looks. */
const RAIDER_LOOK = 5;
/** What a hero's own colours are seen through among the raiders: a little duller and redder, and still a face. */
const HERS = 0xecd1cd;
const OURS = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');

/** One raider as she is drawn: her ship, her men, and what we have seen happen to her. There is one for each place in `foes`, made before play begins. */
export class FoeView {
  readonly id: number;
  /** Add this to `S.foe`, `S.fx` and the rest to read her fields. */
  readonly o: number;
  readonly ship: ShipMesh;
  /** She has struck, and the sea has begun to come in: time to be off her. */
  filling = false; private wet = -1;
  /** The water in her hold. */
  private readonly bilge: HoldDamage;
  readonly crew: CrewMesh[];
  readonly men: RaiderCrew;
  readonly pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  /** How she is turned and tipped. */
  readonly tilt = new THREE.Quaternion();
  /** Seconds since each of her guns fired, and since any did and gave her away. */
  readonly since = RAIDER.cannons.map(() => 99);
  flashed = 99;
  /** Once she is ours to sail: seconds until each gun of hers is loaded, and the shots of our own from her that we have shown before the server's word of them. */
  readonly loading = RAIDER.cannons.map(() => 0); readonly shown = RAIDER.cannons.map(() => 0);
  /** She is sailed by our own crew, under our own flag. */
  ours = false; flag = '';
  /** We ourselves, while we stand on her deck: our hands move her wheel and sail at once. */
  by: Net | undefined;
  /** How sound her timbers are, and which blow of the mallet each of her men is at. */
  hull = 1;
  readonly beat = RAIDER_POSTS(RAIDER).map(() => 0);
  /** How plainly that shows her through the haze and the dark, 0 to 1. */
  private fired = { value: 0 };
  private rig: ShipPose = { wheel: 0, sail: 1, trim: 0, anchor: 0, fill: 0.8, heading: 0, wind: 0 };
  private view: CrewView = { frame: 0, speed: 0, forward: 0, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0 };
  /** How fast she swings. */ turn = 0; private lastHeading = 0;

  constructor(id: number, env: Env, light?: THREE.IUniform) {
    this.id = id; this.o = id * RAID;
    this.men = new RaiderCrew(id);
    this.ship = new ShipMesh(env, RAIDER, true, light, this.fired);
    this.ship.group.matrixAutoUpdate = false;
    this.bilge = new HoldDamage(env, RAIDER, true); this.ship.group.add(this.bilge.group);
    this.crew = RAIDER_POSTS(RAIDER).map(({ x, y, z }, i) => {
      const c = new CrewMesh(i ? RAIDER_LOOK : 4, env, light, this.fired);
      c.group.position.set(x, y, z);
      this.ship.group.add(c.group);
      return c;
    });
  }

  private crossing = new THREE.Matrix4(); private spot = new THREE.Vector3(); private way = new THREE.Quaternion(); private face = new THREE.Quaternion();
  /** Her men on our deck are placed in our ship's space, though they hang from hers. */
  private crossed(ours: Pose): void {
    let any = false;
    for (let i = 0; i < this.crew.length; i++) {
      const g = this.crew[i].group;
      if (!this.men.over[i]) continue;
      if (!any) {
        any = true;
        this.way.setFromEuler(e.set(ours.pitch, ours.heading, ours.roll));
        this.crossing.copy(this.ship.group.matrix).invert().multiply(OURS.compose(at.set(ours.x, ours.y, ours.z), this.way, one));
        this.way.setFromRotationMatrix(this.crossing);
      }
      g.position.copy(this.spot.copy(g.position).applyMatrix4(this.crossing));
      this.face.setFromEuler(e.set(0, g.rotation.y, 0));
      g.quaternion.copy(this.way).multiply(this.face);
    }
  }

  is(T: ArrayLike<number>): number { return T[S.foe + this.o]; }
  /** Can anyone stand on her deck, or hook on to it? Not once she is going down. */
  boardable(T: ArrayLike<number>): boolean { return (this.is(T) === 1 || this.is(T) === 3) && T[S.fflood + this.o] < 1; }
  get seen(): boolean { return this.ship.group.visible; }

  /** By the last word of the server she is no more, though our picture of her runs a little late. */
  lost = false;
  private worn = -1;
  /** Her men are heroes: they look like themselves, with a touch of a raider's red. */
  dress(aces: number): void {
    const who = aces & 0xffff;
    if (who === this.worn) return;
    this.worn = who;
    for (let k = 0; k < ACE.men.length; k++) { const i = ACE.men[k], c = this.crew[i], h = aceOf(who, k); c.wear(h ? lookOf(h) : i ? RAIDER_LOOK : 4); (c.mesh.material as THREE.MeshStandardMaterial).color.setHex(h ? HERS : 0xffffff); }
  }
  /** Marlow's whale, while it is about: it may throw her up. */
  whale: Work | undefined;
  /** Where she lies this frame. Before anyone is drawn: some may be standing on her. */
  lie(T: Float64Array, sea: Sea, dt: number): void {
    const { o } = this;
    if (!(this.is(T) > 0)) return;
    const swing = clamp(wrapAngle(T[S.fheading + o] - this.lastHeading) / dt, -0.5, 0.5);
    this.lastHeading = T[S.fheading + o];
    this.turn += (swing - this.turn) * (1 - Math.exp(-dt * 5));
    shipPose(RAIDER, { x: T[S.fx + o], z: T[S.fz + o], heading: T[S.fheading + o], speed: T[S.fspeed + o], flood: T[S.fflood + o] }, this.turn, sea, this.pose);
    if (this.whale?.n) heave(this.whale, this.id, T[S.t], this.pose);
    this.tilt.setFromEuler(e.set(this.pose.pitch, this.pose.heading, this.pose.roll));
    this.ship.group.matrix.compose(at.set(this.pose.x, this.pose.y, this.pose.z), this.tilt, one);
    this.ship.group.matrixWorldNeedsUpdate = true;
  }

  update(T: Float64Array, t: number, voyage: number, ours: Pose, wake: Wake, fight: Fight, dt: number): void {
    const { o } = this;
    this.flashed += dt;
    this.fired.value = 0.6 * clamp((6 - this.flashed) / 2, 0, 1);
    for (let i = 0; i < this.since.length; i++) { this.since[i] += dt; this.loading[i] = Math.max(0, this.loading[i] - dt); }
    // The next raider comes under another flag. It changes only while she is not about.
    if (this.ours) this.ship.fly(this.flag);
    else if (!this.is(T)) this.ship.fly(RAIDER_FLAGS[(voyage + this.id) % RAIDER_FLAGS.length]);
    const on = this.is(T) > 0 && T[S.fflood + o] < 1.97 && !this.lost, d = RAIDER;
    this.ship.group.visible = on;
    // How wet she was when she struck. Anything over that is the end of her.
    if (this.is(T) === 3) { if (this.wet < 0) this.wet = T[S.fflood + o]; } else this.wet = -1;
    this.filling = this.wet >= 0 && T[S.fflood + o] > this.wet + 0.01;
    if (!on) return;
    const r = this.rig;
    r.wheel = T[S.fwheel + o]; r.sail = T[S.fsail + o]; r.trim = T[S.ftrim + o];
    if (this.by?.self.station === STATION.HELM) r.wheel = this.by.value('ctl');
    if (this.by?.self.station === STATION.SAIL) { r.sail = this.by.value('ctl'); r.trim = this.by.value('ctl2'); }
    r.heading = T[S.fheading + o]; r.wind = windDirection(t);
    r.fill += (0.25 + sailEfficiency(r.heading, r.trim, t) * 0.75 - r.fill) * (1 - Math.exp(-dt * 2.5));
    // Her guns follow us round.
    const to = Math.atan2(ours.x - this.pose.x, ours.z - this.pose.z) - this.pose.heading;
    if (!this.ours) this.ship.guns.forEach((g, i) => {
      const off = wrapAngle(to - d.cannons[i].side * Math.PI / 2), aim = Math.abs(off) < 1 ? clamp(off, -GUN.traverse, GUN.traverse) : 0;
      g.traverse += (aim - g.traverse) * (1 - Math.exp(-dt * 2)); g.lift += ((Math.abs(off) < 1 ? 0.12 : GUN.rest) - g.lift) * (1 - Math.exp(-dt * 2)); g.kick = kick(this.since[i], GUN.reload);
    });
    this.ship.update(r, T[S.storm]);
    this.ship.hurt(this.hull);
    this.bilge.group.visible = this.ship.open;
    if (this.ship.open) this.bilge.update([], Math.min(1, T[S.fflood + o]), this.tilt, t, dt);
    wake.ship(this.pose.x, this.pose.z, this.pose.heading, T[S.fspeed + o], dt, d, this.id + 1);
    this.men.update(this.crew, this.view, r.wheel, to, t, T, dt);
    this.crossed(ours);
    this.ship.strike(this.is(T) === 3 && !this.ours, dt);
    fight.toil(this, t, dt);
    fight.suffer(this.pose, T[S.fflood + o], dt);
  }
}
