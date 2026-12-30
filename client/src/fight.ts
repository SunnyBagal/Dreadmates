import * as THREE from 'three';
import {
  GUN, LOOT, BODIES, MORTAR, RAIDER, RAIDER_FLAGS, STATION, ballAt, barrel, clamp, groundHeight, holdRange, hullHalfWidth, launch, layOf, muzzle, reloadOf, sailEfficiency, shipPose, shipToWorld, smoothstep, sweepShip, traverseOf, WARE, windDirection, wrapAngle,
  type PlayerInput, type Pose, type Sea, type ShipDef, type Shot, type Vec3,
} from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import type { Net } from './net.ts';
import { BattleFx } from './scene/battle.ts';
import { explode } from './scene/blast.ts';
import { CrewMesh, type CrewView } from './scene/crew.ts';
import type { Env } from './scene/env.ts';
import { HoldDamage } from './scene/hold.ts';
import { RaiderCrew } from './scene/raiders.ts';
import { ShipMesh, type ShipPose } from './scene/shipmesh.ts';
import type { Spray } from './scene/spray.ts';
import type { Wake } from './scene/wake.ts';
import { glimpse, islandName } from './goal.ts';
import { dugUp } from './goods.ts';
import { type Course } from './gunner.ts';
import { Sight } from './sight.ts';
import { boughtNews } from './stall.ts';
import { C, S } from './timeline.ts';

/** Milliseconds a shot is asked for at the most: a little less than it takes to load the next. */
const ASK = (GUN.reload - 0.2) * 1000;

interface Hit { id: number; t: number; k: 'ship' | 'rock' | 'sea' | 'flesh'; ship: number; x: number; y: number; z: number }
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const NEWS: Record<string, string> = {
  'foe-sunk': 'She is going down!', cargo: 'She is going down! Her cargo is afloat: sail close, look at it and press F.', sunk: 'She is lost! Go down with her, or swim for it.', 'new-ship': 'A new ship, and a fresh start.', tight: 'All patched. The pumps will clear the water.', 'tight-full': 'All patched, but there is too much water for the pumps. Fetch a bucket from the mast!',
  planked: 'A new plank. She is sounder for it.', sound: 'Sound as the day she was launched.',
  'foe-taken': 'She strikes her colours! Her cargo is ours.',
  'foe-leaves': 'The raiders turn away. They keep clear of the islands.', raised: 'Got it! Now hold on tight.', 'chest-sunk': 'The chest has gone to the bottom!',
  'lair-found': 'Widowmaw. The charts say nothing of it, and sailors will not speak of it.', 'lair-quiet': 'The island is quiet. For now.', 'hoard-sunk': 'The hoard has gone to the bottom!',
  'coffer-sunk': 'A small chest has gone to the bottom.', fruit: 'Fruit for the larder.', 'larder-full': 'The larder is full.', stowed: 'Planks for the store.',
};
const POINTS = ['ahead', 'off the left bow', 'to the left', 'off the left quarter', 'astern', 'off the right quarter', 'to the right', 'off the right bow'];

/** Everything you see and hear of a sea fight. The server decides it; this plays it back on the shared clock. */
export class Fight {
  readonly fx: BattleFx;
  readonly sight = new Sight();
  readonly ship: ShipMesh;
  hold: HoldDamage;
  readonly crew: CrewMesh[];
  readonly men = new RaiderCrew();
  readonly pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  /** How hard the view is shaking, 0 to 1. */
  shake = 0;
  /** Seconds until each of our guns is loaded. */
  readonly loading: number[];
  news = '';
  private newsFor = 0;
  /** Something was sold. The trader's counter is not ours to draw. */
  onSold: (m: { kind: number; gold: number }) => void = () => {};
  /** Somebody in the crew has bought something. */
  onBought: (m: { ware: number }) => void = () => {};
  /** A hook or a patch has been thrown. */
  onAble: (type: string, m: any) => void = () => {};
  private queue: { type: string; m: any }[] = [];
  /** Seconds since each gun fired, ours then theirs. */
  private since: number[][];
  /** Shots we have already shown because we fired them ourselves. */
  private shown: number[];
  /** Seconds for which our own throw of the bucket has already been seen. */
  private sloshed = 0;
  private rests = { traverse: 0, lift: 0 }; private laid = { lift: 0, due: 0 }; private spare: Shot = { id: 0, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private course: Course = { x: 0, z: 0, heading: 0, speed: 0, flood: 0, turn: 0 };
  /** The last shot of our own: when we clicked, by the shared clock. */
  private clickedAt = 0;
  /** A shot we have shown, and the server has not confirmed. */
  private asking = false;
  /** Balls of ours still in the air, and one asked for while the gun loads. */
  private mine = new Set<number>(); private wanted = false;
  private rig: ShipPose = { wheel: 0, sail: 1, trim: 0, anchor: 0, fill: 0.8, heading: 0, wind: 0 };
  private view: CrewView = { frame: 0, speed: 0, forward: 0, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0 };
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private one = new THREE.Vector3(1, 1, 1); private at = new THREE.Vector3();
  private a = vec(); private b = vec(); private c = vec(); private d = vec();
  private aim: Shot = { id: 0, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private turn = 0; private lastHeading = 0; private wasOpen = 0;
  private def: ShipDef; private spray: Spray; private wake: Wake; private audio: Audio;

  constructor(env: Env, def: ShipDef, spray: Spray, wake: Wake, audio: Audio, foeLight?: THREE.IUniform) {
    this.def = def; this.spray = spray; this.wake = wake; this.audio = audio;
    this.fx = new BattleFx(env);
    this.ship = new ShipMesh(env, RAIDER, true, foeLight);
    this.ship.group.matrixAutoUpdate = false;
    this.hold = new HoldDamage(env, def);
    this.loading = def.cannons.map(() => 0);
    this.shown = def.cannons.map(() => 0);
    this.since = [def.cannons.map(() => 99), RAIDER.cannons.map(() => 99)];
    // Her captain at the wheel and a gunner on each side.
    const helm = RAIDER.stations[0], posts: [number, number, number, number][] = [[helm.x, RAIDER.quarterdeck, helm.z, 0], ...[2, 3].map((i): [number, number, number, number] => { const s = RAIDER.stations.find((o) => o.id === STATION.CANNON + i)!; return [s.x, RAIDER.deck, s.z, RAIDER.cannons[i].side * Math.PI / 2]; })];
    this.crew = posts.map(([x, y, z, yaw], i) => {
      const c = new CrewMesh(i ? 5 : 4, env, foeLight);
      c.group.position.set(x, y, z); c.group.rotation.y = yaw;
      this.ship.group.add(c.group);
      return c;
    });
  }

  receive(type: string, m: any): void { this.queue.push({ type, m }); }
  /**
   * While she turns, point a little ahead: by the time the server fires she will have swung on, and the ball must still go where the gun points on our screen.
   * `turn` is how fast she swings.
   */
  lead(net: Net, i: PlayerInput, turn: number): void {
    const c = this.def.cannons[net.self.station - STATION.CANNON];
    if (!c || c.kind === 'mortar') return;
    const full = Math.PI * 2, yaw = i.yaw - turn * (net.timeline.delay + Math.min(0.4, net.ping / 1000));
    i.yaw = ((yaw % full) + full) % full;
  }
  /** A bucketful going over the side, from someone standing here in the ship and facing `yaw`. */
  slosh(pose: Pose, x: number, y: number, z: number, yaw: number): void {
    this.sloshed = 1.5;
    this.water(pose, x, y, z, yaw);
  }
  private water(pose: Pose, x: number, y: number, z: number, yaw: number): void {
    const out = pose.heading + yaw, r = Math.random;
    shipToWorld(pose, x + Math.sin(yaw) * 0.7, y + 1, z + Math.cos(yaw) * 0.7, this.a);
    for (let i = 0; i < 46; i++) {
      const v = 3.2 + r() * 3.4, w = out + (r() - 0.5) * 0.5;
      this.spray.drop(this.a.x + (r() - 0.5) * 0.3, this.a.y + r() * 0.25, this.a.z + (r() - 0.5) * 0.3, Math.sin(w) * v, 1.6 + r() * 2.2, Math.cos(w) * v, 0.6 + r() * 0.5);
    }
    this.wake.puck(this.a.x + Math.sin(out) * 4, this.a.z + Math.cos(out) * 4, 0, 0, 1.1, 0.9, 1.8);
    this.audio.slosh();
  }
  private tell(text: string): void { this.news = text; this.newsFor = 4.5; }

  /** Seconds since the raider last fired and gave herself away. */
  flashed = 99;
  update(net: Net, controls: Controls, sea: Sea, ours: Pose, shipMesh: ShipMesh, tilt: THREE.Quaternion, lens: THREE.PerspectiveCamera, playing: boolean, dt: number): void {
    const camera = lens.position, T = net.timeline.now, t = T[S.t], me = net.self, gun = me.station - STATION.CANNON, manned = this.def.cannons[gun] !== undefined;
    this.newsFor -= dt; if (this.newsFor <= 0) this.news = '';
    this.shake *= Math.exp(-dt * 5);
    this.sloshed = Math.max(0, this.sloshed - dt);
    this.flashed += dt;
    for (let i = 0; i < this.loading.length; i++) this.loading[i] = Math.max(0, this.loading[i] - dt);
    for (const g of this.since) for (let i = 0; i < g.length; i++) g[i] += dt;

    this.enemy(T, t, sea, ours, dt);
    // The next raider comes under another flag. It changes only while there is none about.
    if (!T[S.foe]) this.ship.fly(RAIDER_FLAGS[(net.voyage.voyage ?? 0) % RAIDER_FLAGS.length]);

    // Guns point where their gunners look; an untended one settles level.
    shipMesh.guns.forEach((g, i) => {
      const c = this.def.cannons[i];
      let to = 0, up: number = GUN.rest, k = 1 - Math.exp(-dt * 3);
      // Our own barrel lies just where we look.
      if (i === gun) { this.point(ours, i, traverseOf(c, controls.yaw), layOf(c, controls.pitch), sea); to = this.rests.traverse; up = this.rests.lift; k = 1; }
      else for (let p = 0; p < BODIES; p++) {
        const o = S.crew + p * C.size;
        if (p !== net.slot && T[o + C.on] && T[o + C.station] === STATION.CANNON + i) { this.point(ours, i, T[o + C.ctl], T[o + C.ctl2], sea); to = this.rests.traverse; up = this.rests.lift; k = 1 - Math.exp(-dt * 24); }
      }
      g.traverse += (to - g.traverse) * k; g.lift += (up - g.lift) * k; g.kick = kick(this.since[0][i], reloadOf(c));
    });

    const aiming = manned && playing && T[S.flood] < 1 ? this.def.cannons[gun] : undefined, ring = aiming?.kind === 'mortar', cannon = !!aiming && !ring;
    if (cannon) {
      const f = this.course, seen = T[S.foe] === 1 && glimpse(Math.hypot(T[S.fx] - camera.x, T[S.fz] - camera.z), this.see, this.flashed) > 0;
      f.x = T[S.fx]; f.z = T[S.fz]; f.heading = T[S.fheading]; f.speed = T[S.fspeed]; f.flood = T[S.fflood]; f.turn = this.turn;
      this.sight.solve(this.def, gun, ours, T[S.speed], traverseOf(aiming, controls.yaw), layOf(aiming, controls.pitch), sea, seen ? f : undefined);
    } else if (ring) launch(this.def, ours, gun, traverseOf(aiming, controls.yaw), layOf(aiming, controls.pitch), 0, this.aim);

    // Your own gun answers at once, ball and all. A click while it loads is kept, and it goes off the moment it can.
    if (!aiming) { this.wanted = false; if (!manned) controls.pulled = 0; }
    else {
      if (controls.clicked) this.wanted = true;
      // The server has let this one go, so stop asking for it.
      if (this.asking && !this.shown[gun]) { this.asking = false; controls.pulled = 0; }
      if (this.wanted) controls.pulled = performance.now() + 300;
      if ((controls.firing || this.wanted) && this.loading[gun] <= 0) {
        this.wanted = false;
        // Ask until we hear that it went off: a server that hiccups counts the reload slower than we do. Never so long that one click fires twice.
        this.asking = true;
        controls.pulled = performance.now() + ASK;
        this.loading[gun] = reloadOf(aiming);
        this.shown[gun]++;
        this.blaze(0, this.def, ours, T[S.speed], gun, shipMesh.guns[gun], camera);
        this.shake = Math.max(this.shake, 0.5);
        this.clickedAt = t;
        if (cannon) {
          const a = this.sight.aim, way = T[S.speed];
          this.fx.shootNow({ ...a, gun, t, vx: a.vx + Math.sin(ours.heading) * way, vz: a.vz + Math.cos(ours.heading) * way }, this.sight.lag, this.sight.range / GUN.speed);
        }
      }
    }

    while (this.queue.length && (this.queue[0].m.t <= t || this.queue[0].type === 'fire' && this.shown[this.queue[0].m.gun] > 0 && this.queue[0].m.ship === 0)) this.play(this.queue.shift()!, net, ours, sea, camera, shipMesh);

    if (ring || this.ringed) this.fx.arc(this.aim, ring ? this.landing(sea, T[S.foe] > 0) : -1, camera);
    this.ringed = ring;
    this.gunCamera = lens; this.gunReady = cannon ? 1 - this.loading[gun] / reloadOf(aiming!) : 1; this.gunOn = cannon;

    const holes = net.holes;
    let open = 0;
    for (let i = 0; i < holes.length; i++) if (holes[i].open) open++;
    if (open > 0 && this.wasOpen === 0 && T[S.flood] < 1) this.tell('We are holed! Get below and patch it.');
    this.wasOpen = open;
    // Droplets where each leak lands.
    if (open && T[S.flood] < 0.9) for (let i = 0; i < holes.length; i++) if (holes[i].open && Math.random() < dt * 26) {
      const h = holes[i], s = h.x < 0 ? -1 : 1, r = Math.random;
      shipToWorld(ours, h.x - s * (0.85 + r() * 0.15), this.def.hold.floor + 0.12, h.z, this.a);
      this.spray.drop(this.a.x, this.a.y, this.a.z, (r() - 0.5) * 2.2, 1 + r() * 1.6, (r() - 0.5) * 2.2, 0.35);
    }
    this.hold.update(holes, T[S.flood], tilt, t, dt);
    if (T[S.flood] >= 1) this.founder(ours, this.def, sea, dt);
    this.fx.update(t, dt, camera);
  }
  private gunCamera: THREE.PerspectiveCamera | undefined; private gunReady = 1; private gunOn = false;
  /** Draw the gunner's marks, once the camera is where it will be for this frame. */
  mark(dt: number): void { if (this.gunCamera) this.sight.draw(this.gunOn, this.gunReady, this.gunCamera, dt); }
  /** How far we can see in this haze. */
  see = 1000;

  private ringed = true;
  /** How a gun aimed this way lies in the ship as we draw her. A mortar has no barrel to tip toward the sea: it only shows its range. */
  private point(ours: Pose, gun: number, traverse: number, lay: number, sea: Sea): void {
    const c = this.def.cannons[gun];
    if (c.kind === 'mortar') { this.rests.traverse = traverse * 0.55; this.rests.lift = 0.04 + 0.24 * (lay / MORTAR.far); } else {
      holdRange(this.def, ours, gun, traverse, lay, 0, sea.t, sea.storm, this.spare, this.laid);
      barrel(ours, c, traverse, this.laid.lift, this.rests);
    }
  }

  private battered = 0;
  /** Where she lies this frame. Before anyone is drawn: some may be standing on her. */
  lie(T: Float64Array, sea: Sea, dt: number): void {
    if (!(T[S.foe] > 0)) return;
    const swing = clamp(wrapAngle(T[S.fheading] - this.lastHeading) / dt, -0.5, 0.5);
    this.lastHeading = T[S.fheading];
    this.turn += (swing - this.turn) * (1 - Math.exp(-dt * 5));
    shipPose(RAIDER, { x: T[S.fx], z: T[S.fz], heading: T[S.fheading], speed: T[S.fspeed], flood: T[S.fflood] }, this.turn, sea, this.pose);
    this.tilt.setFromEuler(this.e.set(this.pose.pitch, this.pose.heading, this.pose.roll));
    this.ship.group.matrix.compose(this.at.set(this.pose.x, this.pose.y, this.pose.z), this.tilt, this.one);
    this.ship.group.matrixWorldNeedsUpdate = true;
  }
  /** How she is turned and tipped. */
  readonly tilt = new THREE.Quaternion();
  private enemy(T: Float64Array, t: number, sea: Sea, ours: Pose, dt: number): void {
    const on = T[S.foe] > 0 && T[S.fflood] < 1.97, d = RAIDER;
    this.ship.group.visible = on;
    if (!on) { this.battered = 0; return; }
    const r = this.rig;
    r.wheel = T[S.fwheel]; r.sail = T[S.fsail]; r.trim = T[S.ftrim]; r.heading = T[S.fheading]; r.wind = windDirection(t);
    r.fill += (0.25 + sailEfficiency(r.heading, r.trim, t) * 0.75 - r.fill) * (1 - Math.exp(-dt * 2.5));
    // Her guns follow us round.
    const to = Math.atan2(ours.x - this.pose.x, ours.z - this.pose.z) - this.pose.heading;
    this.ship.guns.forEach((g, i) => {
      const off = wrapAngle(to - d.cannons[i].side * Math.PI / 2), aim = Math.abs(off) < 1 ? clamp(off, -GUN.traverse, GUN.traverse) : 0;
      g.traverse += (aim - g.traverse) * (1 - Math.exp(-dt * 2)); g.lift += ((Math.abs(off) < 1 ? 0.12 : GUN.rest) - g.lift) * (1 - Math.exp(-dt * 2)); g.kick = kick(this.since[1][i], GUN.reload);
    });
    this.ship.update(r, T[S.storm]);
    // Hers is told by the water in her. She pumps it out, but her scars stay.
    this.battered = Math.max(this.battered, Math.min(1, T[S.fflood]));
    this.ship.hurt(1 - this.battered);
    this.wake.ship(this.pose.x, this.pose.z, this.pose.heading, T[S.fspeed], dt, d, 1);
    const v = this.view;
    this.men.update(this.crew, v, r.wheel, to, t, T, dt);
    this.ship.strike(T[S.foe] === 3, dt);
    // Smoke tells you how badly she is hurt.
    const hurt = T[S.fflood];
    if (hurt > 0.3 && Math.random() < dt * (3 + hurt * 9)) {
      shipToWorld(this.pose, (Math.random() - 0.5) * 2, d.deck + 0.4, (Math.random() - 0.5) * 5, this.a);
      this.fx.puffAt(this.a.x, this.a.y, this.a.z, 0.8, 2.4 + Math.random(), 0.8, 0.5, 2.6, hurt > 0.6 && Math.random() < 0.25 ? 0.6 : -0.65, 0.5);
    }
    if (hurt >= 1) this.founder(this.pose, d, sea, dt);
  }

  /** Boiling water round a ship as she goes under. */
  private founder(p: Pose, d: ShipDef, sea: Sea, dt: number): void {
    if (Math.random() > dt * 40) return;
    const z = d.stern + Math.random() * (d.bow - d.stern), s = Math.random() < 0.5 ? 1 : -1;
    shipToWorld(p, s * (hullHalfWidth(d, z) + 0.2), 0, z, this.a);
    this.wake.puck(this.a.x, this.a.z, 0, 0, 1.6 + Math.random() * 1.6, 0.9, 2.5);
    this.spray.splash(this.a.x, sea.height(this.a.x, this.a.z), this.a.z, 3, 4);
  }

  private blaze(who: number, d: ShipDef, pose: Pose, speed: number, gun: number, g: { traverse: number; lift: number }, camera: THREE.Vector3): void {
    this.since[who][gun] = 0;
    const yaw = d.cannons[gun].side * Math.PI / 2 + g.traverse, flat = Math.cos(g.lift);
    muzzle(d, d.cannons[gun], g.traverse, this.a, g.lift);
    this.b.x = Math.sin(yaw) * flat; this.b.y = Math.sin(g.lift); this.b.z = Math.cos(yaw) * flat;
    shipToWorld(pose, this.a.x, this.a.y, this.a.z, this.c);
    shipToWorld(pose, this.a.x + this.b.x, this.a.y + this.b.y, this.a.z + this.b.z, this.d);
    this.d.x -= this.c.x; this.d.y -= this.c.y; this.d.z -= this.c.z;
    this.fx.muzzle(this.c, this.d, Math.sin(pose.heading) * speed, Math.cos(pose.heading) * speed);
    this.audio.boom(Math.hypot(this.c.x - camera.x, this.c.y - camera.y, this.c.z - camera.z));
  }

  private play({ type, m }: { type: string; m: any }, net: Net, ours: Pose, sea: Sea, camera: THREE.Vector3, mesh: ShipMesh): void {
    const T = net.timeline.now;
    if (type === 'sold') {
      const next = m.kind === LOOT.CHEST;
      this.tell(`${m.n ? `His lads fetch ${m.n === 1 ? 'it' : `all ${m.n}`} from the ship. ` : ''}Sold for ${m.gold} gold!${next ? ` Here is another map to ${islandName(1)}.` : ''}`);
      if (next) this.newsFor = 7;
      this.audio.coins(next);
      this.onSold(m);
      return;
    }
    if (type === 'bought') { this.tell(boughtNews(m.ware, m.to, m.slot === net.slot)); this.audio.coins(m.ware === WARE.BRIG); this.onBought(m); return; }
    if (type === 'news') {
      if (m.id === 'foe-sighted') {
        const to = wrapAngle(Math.atan2(T[S.fx] - T[S.x], T[S.fz] - T[S.z]) - T[S.heading]);
        this.tell(`Raiders ${POINTS[(Math.round(to / (Math.PI / 4)) + 8) % 8]}! Man the cannons.`);
        this.audio.bell(3);
      } else if (m.id.startsWith('dug:')) {
        const [, kind, left] = m.id.split(':').map(Number);
        this.tell(dugUp(kind, left));
        this.audio.find(kind === LOOT.CHEST, kind === LOOT.CHEST || kind === LOOT.COFFER);
      } else { this.tell(NEWS[m.id] ?? ''); if (m.id === 'sunk') this.audio.bell(5); }
      if (m.id === 'raised') this.audio.coins(false);
      if (m.id === 'new-ship') this.loading.fill(0);
      return;
    }
    if (type === 'blast') { this.shake = Math.max(this.shake, explode(m, this.fx, this.spray, this.wake, this.audio, sea, camera)); return; }
    if (type === 'bail') {
      if (m.slot === net.slot && this.sloshed > 0) this.sloshed = 0;
      else this.water(ours, m.x, m.y, m.z, m.yaw);
      return;
    }
    if (type === 'fire') {
      const s = m as Shot;
      if (s.ship) this.flashed = 0;
      if (s.ship === 0 && this.shown[s.gun] > 0) {
        this.shown[s.gun] = 0;
        this.mine.add(s.id);
        const late = s.t - this.clickedAt;
        if (late > 0 && late < 0.8) this.sight.lag += (late - this.sight.lag) * 0.35;
        if (!this.fx.confirm(s)) this.fx.shoot(s);
        return;
      }
      this.fx.shoot(s);
      const d = s.ship ? RAIDER : this.def, p = s.ship ? this.pose : ours, g = (s.ship ? this.ship : mesh).guns[s.gun];
      if (s.ship === 0) this.loading[s.gun] = reloadOf(this.def.cannons[s.gun]);
      this.blaze(s.ship, d, p, T[s.ship ? S.fspeed : S.speed], s.gun, g, camera);
      return;
    }
    if (type === 'hook' || type === 'patch') { this.onAble(type, m); return; }
    if (type === 'skip') {
      // Off the water and on: the old ball ends here, and goes on as a new one.
      this.fx.stop(m.id, 0); this.fx.shoot(m);
      this.spray.splash(m.x, m.y, m.z, 7, 40); this.wake.puck(m.x, m.z, m.vx * 0.05, m.vz * 0.05, 1.1, 1, 1.6);
      this.audio.skip(Math.hypot(m.x - camera.x, m.y - camera.y, m.z - camera.z));
      return;
    }
    const h = m as Hit, own = this.mine.delete(h.id);
    this.fx.stop(h.id, 0);
    const p = this.a;
    // It struck a keg, or someone: that has its own news to tell.
    if (h.k === 'flesh') return;
    if (h.k === 'ship') {
      const pose = h.ship ? this.pose : ours, s = h.x < 0 ? -1 : 1;
      shipToWorld(pose, h.x + s * 0.1, h.y, h.z, p);
      this.fx.splinters(p, Math.cos(pose.heading) * s, -Math.sin(pose.heading) * s, h.ship ? 26 : 16);
      if (h.ship) {
        // Fire in her side, so a hit is plain from as far as a gun carries.
        const k = 1 + Math.hypot(p.x - camera.x, p.z - camera.z) * 0.012;
        for (let i = 0; i < 4; i++) this.fx.puffAt(p.x + Math.random() - 0.5, p.y + Math.random() * 0.8, p.z + Math.random() - 0.5, Math.cos(pose.heading) * s * 3, 1.5 + i, -Math.sin(pose.heading) * s * 3, 0.5 * k, 0.4 + i * 0.14, 1, 1);
      }
      if (own) { this.sight.struck(); this.audio.struck(); this.shake = Math.max(this.shake, 0.22); }
    } else { p.x = h.x; p.y = h.y; p.z = h.z; }
    const far = Math.hypot(p.x - camera.x, p.y - camera.y, p.z - camera.z);
    if (h.k === 'sea') {
      p.y = sea.height(p.x, p.z);
      this.plume(p, far);
      this.wake.puck(p.x, p.z, 0, 0, 1.6, 1, 2.4);
      this.audio.splash(far);
    } else {
      if (h.k === 'rock') for (let i = 0; i < 10; i++) this.fx.puffAt(p.x, p.y, p.z, (Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7, 0.5, 1.4, 0, 0.6);
      this.audio.crash(far);
      if (h.ship === 0) this.shake = Math.max(this.shake, clamp(1.3 - far / 14, 0.35, 1));
    }
  }

  /** The water a ball throws up: a white column, taller the further off it is, because it is what you correct your aim by. */
  private plume(p: Vec3, far: number): void {
    this.spray.splash(p.x, p.y, p.z, 8.5, 60);
    const k = clamp(0.8 + far * 0.011, 1, 2.4);
    for (let i = 0; i < 6; i++) this.fx.puffAt(p.x + (Math.random() - 0.5) * 0.6, p.y + i * 0.35 * k, p.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, (4 + i * 2.3) * k, (Math.random() - 0.5) * 0.8, 0.42 * k, 0.9 + i * 0.1, 0, 0.95);
  }

  /** Seconds until a ball fired now would land. */
  private landing(sea: Sea, foe: boolean): number {
    for (let age = 0.1; age < 5; age += 0.05) {
      const p = ballAt(this.aim, age, this.c);
      if (foe && sweepShip(RAIDER, this.pose, this.aim, age - 0.05, age, this.d) >= 0) return age;
      if (p.y < sea.height(p.x, p.z) || p.y < groundHeight(p.x, p.z)) return age;
    }
    return 5;
  }
}

/** Thrown back in a blink, then hauled slowly forward as it is loaded. */
const kick = (age: number, reload: number): number => (age < 0.07 ? age / 0.07 : 1 - smoothstep(reload * 0.2, reload * 0.9, age));
