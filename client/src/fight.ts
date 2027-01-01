import * as THREE from 'three';
import {
  ACE, FOES, HERO, MEN, floatsFor, GUN, LOOT, BODIES, MORTAR, RAIDER, STATION, FRAME, foeFrame, foeOf, onFoe, ballAt, barrel, called, clamp, groundHeight, hullHalfWidth, launch, layOf, muzzle, reloadOf, shipToWorld, sweepShip, traverseOf, WARE,
  type CannonSpot, type PlayerInput, type Pose, type Sea, type ShipDef, type Shot, type Vec3,
} from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import type { Net } from './net.ts';
import { BattleFx } from './scene/battle.ts';
import { explode } from './scene/blast.ts';
import type { Env } from './scene/env.ts';
import { HoldDamage } from './scene/hold.ts';
import type { ShipMesh } from './scene/shipmesh.ts';
import type { Spray } from './scene/spray.ts';
import type { Wake } from './scene/wake.ts';
import { FoeView } from './foe.ts';
import { kick } from './kick.ts';
import { TrickView } from './tricks.ts';
import { islandName } from './goal.ts';
import { dugUp, foundOut, goods, robbed } from './goods.ts';
import { Sight } from './sight.ts';
import { boughtNews } from './stall.ts';
import { C, S } from './timeline.ts';

/** Milliseconds a shot is asked for at the most: a little less than it takes to load the next. */
const ASK = (GUN.reload - 0.2) * 1000;

interface Hit { id: number; t: number; k: 'ship' | 'rock' | 'sea' | 'flesh' | 'smoke' | 'wall'; ship: number; x: number; y: number; z: number }
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const NEWS: Record<string, string> = {
  'foe-sunk': 'She is going down!', cargo: 'She is going down! Her cargo is afloat: sail close, look at it and press F.', sunk: 'She is lost! Go down with her, or swim for it.', 'new-ship': 'A new ship, and a fresh start.', exchanged: 'Here she is: the ship you asked for.', tight: 'All patched. The pumps will clear the water.', 'tight-full': 'All patched, but there is too much water for the pumps. Fetch a bucket from the mast!',
  planked: 'A new plank. She is sounder for it.', sound: 'Sound as the day she was launched.',
  'trick-smoke': 'Her captain is lighting a smoke pot! Shoot him before she is hidden.', 'trick-hot': 'They are heating shot! Hit the man at the brazier, or keep clear of that rail.',
  'trick-hook': 'He is swinging a boarding hook! Shoot him before he throws.', 'trick-hooked': 'A hook on our rail! Cut the line with your sword.',
  'ace-1': 'Rook is with them, and swings a hook! Shoot before that lands on our deck.', 'ace-2': 'Ember is with them, heating shot! Shoot at the brazier.',
  'ace-3': 'Nix is with them, and dives in! Follow the bubbles, and meet that swimmer at our rail.', 'ace-8': 'Juno is with them, whistling for Figs! Shoot now, or it is wet powder for us.', 'ace-9': `${called(HERO.MARLOW)} is with them, with a harpoon for our side! Shoot now, or it slows us for their broadside.`, 'ace-10': `${called(HERO.SMOKE)} is with them, about to smoke up their deck! Shoot now, while you can see them.`, figs: 'Figs has been in our powder! Give the guns a moment to dry.',
  'ace-4': 'Tully is with them, mending her side! One hit stops the hammer.', 'ace-5': `${called(HERO.GALE)} is with them, and after our wind! Shoot now, or lose our way.`,
  'ace-6': `${called(HERO.SILK)} is with them, about to hide the ship! Shoot now.`, 'ace-7': `${called(HERO.SAFFRON)} is with them, dishing out soup! Spill it, or they all heal.`,
  'trick-cut': 'The line is cut!', 'trick-spoilt': 'That put a stop to it!',
  boarders: 'Boarders! Swords out!', surprise: 'They never saw it coming! Twice the harm.',
  'foe-spares': 'They have had their sport, and let you go. Mend her, and try the next one.',
  'foe-last': 'She has the better of us, and comes in to finish it! Everybody to the rail!',
  'foe-ours': 'She is yours to sail! She keeps afloat while you are aboard. To go back to your own ship, jump over the side and press F.',
  'prize-sunk': 'The ship you took has gone down. You are back aboard your own.',
  'foe-slips': 'She has slipped away into the distance.',
  'foe-flees': 'She has had enough, and runs! Her cargo is overboard: go and get it.',
  'foe-leaves': 'The raiders turn away. They keep clear of the islands.', raised: 'Got it! Now hold on tight.', 'chest-sunk': 'The chest has gone to the bottom!',
  'lair-found': 'Widowmaw. The charts say nothing of it, and sailors will not speak of it.', 'lair-quiet': 'The island is quiet. For now.', 'hoard-sunk': 'The hoard has gone to the bottom!',
  'coffer-sunk': 'A small chest has gone to the bottom.', fruit: 'Fruit for the larder.', 'storm-seen': 'Dark cloud on the horizon. A storm is on its way.', 'storm-here': 'The storm is on us!', 'tornado-seen': 'A tornado! Look for the column under the cloud, and keep well away.', 'tornado-near': 'Bo: Tornado! Hold on, I am taking her round it! Give me all the sail there is!',
  'tornado-has': 'It has us! Hold on!', 'tornado-foe': 'The tornado has the raider!', 'tornado-broke': 'She has come apart in the air! Swim for it. The next ship is on her way, and the cargo is all about you.', 'tornado-broke-foe': 'There goes the raider! Her cargo is raining down.', 'storm-gone': 'The storm has blown itself out.', 'mast-hums': 'The masthead is humming! Get away from the mast!', 'mast-struck': 'Lightning, right down the mast!', 'fire-rumbles': 'Cinderhorn rumbles. Watch the ground, and keep off the marks!', 'fire-wakes': 'The mountain wakes! Run for the ship!', 'opal-burns': 'It burns! Set the opal down to cool, or hand it on.', 'spice-wet': 'The spice is getting wet. Out of the sea with it!', 'spice-gone': 'The sea has spoiled the spice.', 'relic-broken': 'The idol lies in pieces.', 'larder-full': 'The larder is full.', stowed: 'Planks for the store.',
  'no-room': 'No room to set it down here.', 'ship-full': 'The ship is full. Sell something, or let it go over the side.',
};

/** Everything you see and hear of a sea fight. The server decides it; this plays it back on the shared clock. */
export class Fight {
  readonly fx: BattleFx;
  readonly sight = new Sight();
  /** What some of their captains get up to. */
  readonly tricks: TrickView;
  /** The raiders, by number. Most of the time neither is there: ask `is`. */
  readonly foes: FoeView[];
  hold: HoldDamage;
  /** How hard the view is shaking, 0 to 1. */
  shake = 0;
  /** Seconds until each of our guns is loaded. */
  readonly loading: number[];
  news = '';
  private newsFor = 0; private newsId = '';
  /** Seconds for which a ship that has just come is still called the next one. */
  renewed = 0;
  /** The best of what the tornado has thrown about, as places in the loot, and for how long the compass leads there. */
  prizes: readonly number[] = []; private prized = 0;
  prize(slots: readonly number[]): void { this.prizes = slots; this.prized = 150; }
  /** Something was sold. The trader's counter is not ours to draw. */
  onSold: (m: { kind: number; gold: number }) => void = () => {};
  /** Somebody in the crew has bought something. */
  /** The server's news, as it is told: for whoever has a word to say about it. */
  onNews: (m: { id: string; to?: number; n?: number; x?: number; z?: number }) => void = () => {};
  onBought: (m: { ware: number }) => void = () => {};
  /** Somebody's ability has done something. */
  onAble: (type: string, m: any) => void = () => {};
  private queue: { type: string; m: any }[] = [];
  /** Where we listen from. */
  private ear = new THREE.Vector3();
  /** Seconds since each of our guns fired. */
  since: number[];
  /** Shots we have already shown because we fired them ourselves. */
  readonly shown: number[];
  /** Seconds for which our own throw of the bucket has already been seen. */
  private sloshed = 0;
  private rests = { traverse: 0, lift: 0 };
  /** The last shot of our own: when we clicked, by the shared clock. */
  private clickedAt = 0;
  /** A shot we have shown, and the server has not confirmed. */
  private asking = false;
  /** Balls of ours still in the air, and one asked for while the gun loads. */
  private mine = new Set<number>(); private wanted = false;
  private a = vec(); private b = vec(); private c = vec(); private d = vec();
  private aim: Shot = { id: 0, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private wasOpen = 0;
  private def: ShipDef; private spray: Spray; private wake: Wake; private audio: Audio;

  constructor(env: Env, def: ShipDef, spray: Spray, wake: Wake, audio: Audio, foeLights: readonly THREE.IUniform[] = []) {
    this.def = def; this.spray = spray; this.wake = wake; this.audio = audio;
    this.fx = new BattleFx(env); this.tricks = new TrickView(env);
    this.foes = Array.from({ length: FOES }, (_, i) => new FoeView(i, env, foeLights[i]));
    this.hold = new HoldDamage(env, def);
    this.loading = def.cannons.map(() => 0);
    this.shown = def.cannons.map(() => 0);
    this.since = def.cannons.map(() => 99);
  }

  receive(type: string, m: any): void { if (type === 'not-yet') this.onAble(type, m); else this.queue.push({ type, m }); }
  /**
   * While she turns, point a little ahead: by the time the server fires she will have swung on, and the ball must still go where the gun points on our screen.
   * `turn` is how fast she swings.
   */
  lead(net: Net, i: PlayerInput, turn: number): void {
    const her = this.under(net), c = (her ? RAIDER : this.def).cannons[net.self.station - STATION.CANNON];
    if (!c || c.kind === 'mortar') return;
    if (her) turn = her.turn;
    const full = Math.PI * 2, yaw = i.yaw - turn * (net.timeline.delay + Math.min(0.4, net.ping / 1000));
    i.yaw = ((yaw % full) + full) % full;
  }
  /** The raider we stand on, if we do. */
  under(net: Net): FoeView | undefined { return onFoe(net.self.frame) ? this.foes[foeOf(net.self.frame)] : undefined; }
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
  /** Seconds left in which a warning of a raider's power is not to be talked over, and a first hole that waits for it to be read. */
  private warned = 0; private holed = false;
  /** Something to be read in peace. Real news takes its place at once. */
  advise(text: string): void { this.news = text; this.newsFor = 3 + text.length / 18; }

  update(net: Net, controls: Controls, sea: Sea, ours: Pose, shipMesh: ShipMesh, tilt: THREE.Quaternion, lens: THREE.PerspectiveCamera, playing: boolean, dt: number): void {
    this.ear.copy(lens.position);
    const camera = lens.position, T = net.timeline.now, t = T[S.t], me = net.self, gun = me.station - STATION.CANNON, her = this.under(net);
    // The ship whose guns we might be at: our own, or one that we have taken.
    const def = her ? RAIDER : this.def, deck = her?.pose ?? ours, way = her ? T[S.fspeed + her.o] : T[S.speed], { loading, shown, since } = her ?? this, guns = (her?.ship ?? shipMesh).guns, manned = def.cannons[gun] !== undefined;
    this.renewed -= dt; if ((this.prized -= dt) <= 0 && this.prizes.length) this.prizes = [];
    this.newsFor -= dt; if (this.newsFor <= 0) this.news = '';
    this.shake *= Math.exp(-dt * 5);
    this.sloshed = Math.max(0, this.sloshed - dt);
    for (let i = 0; i < this.loading.length; i++) this.loading[i] = Math.max(0, this.loading[i] - dt);
    for (let i = 0; i < this.since.length; i++) this.since[i] += dt;

    for (const f of this.foes) { const last = net.voyage.foes[f.id]; f.ours = !!last.ours; f.by = f === her ? net : undefined; f.flag = net.flag; if (f.ours) this.train(net, T, f.ship.guns, RAIDER, f.pose, foeFrame(f.id), f.since, controls, dt); f.hull = last.hull ?? 1; f.lost = !last.is || (last.ship?.flood ?? 0) >= 1.97; f.update(T, t, net.voyage.voyage ?? 0, ours, this.wake, this, dt); if (f.seen && T[S.fflood + f.o] >= 1) this.founder(f.pose, RAIDER, sea, dt); f.dress(last.aces ?? 0); this.tricks.draw(f, last.trick ?? 0, last.aces ?? 0, this.def, ours, this.fx, this.audio, this.ear, T[S.fspeed + f.o], t, dt); }
    this.tricks.flush();

    this.train(net, T, shipMesh.guns, this.def, ours, FRAME.SHIP, this.since, controls, dt);

    const aiming = manned && playing && (her ? T[S.fflood + her.o] : T[S.flood]) < 1 ? def.cannons[gun] : undefined, ring = aiming?.kind === 'mortar', cannon = !!aiming && !ring;
    if (cannon) {
      this.sight.solve(def, gun, deck, way, traverseOf(aiming, controls.yaw), layOf(aiming, controls.pitch), sea);
    } else if (ring) launch(def, deck, gun, traverseOf(aiming, controls.yaw), layOf(aiming, controls.pitch), 0, this.aim);

    // Your own gun answers at once, ball and all. A click while it loads is kept, and it goes off the moment it can.
    if (!aiming) { this.wanted = false; if (!manned) controls.pulled = 0; }
    else {
      if (controls.clicked) this.wanted = true;
      // The server has let this one go, so stop asking for it.
      if (this.asking && !shown[gun]) { this.asking = false; controls.pulled = 0; }
      if (this.wanted) controls.pulled = performance.now() + 300;
      if ((controls.firing || this.wanted) && loading[gun] <= 0) {
        this.wanted = false;
        // Ask until we hear that it went off: a server that hiccups counts the reload slower than we do. Never so long that one click fires twice.
        this.asking = true;
        controls.pulled = performance.now() + ASK;
        loading[gun] = reloadOf(aiming);
        shown[gun]++;
        since[gun] = 0;
        this.blaze(def, deck, way, gun, guns[gun], camera);
        this.shake = Math.max(this.shake, 0.5);
        this.clickedAt = t;
        if (cannon) {
          const a = this.sight.aim;
          this.fx.shootNow({ ...a, gun, t, vx: a.vx + Math.sin(deck.heading) * way, vz: a.vz + Math.cos(deck.heading) * way }, this.sight.lag, this.sight.range / GUN.speed);
        }
      }
    }

    while (this.queue.length && (this.queue[0].m.t <= t || this.queue[0].type === 'fire' && (this.foes[this.queue[0].m.ship - 1] ?? this).shown[this.queue[0].m.gun] > 0)) this.play(this.queue.shift()!, net, ours, sea, camera, shipMesh);

    if (ring || this.ringed) this.fx.arc(this.aim, ring ? this.landing(sea, T) : -1, camera);
    this.ringed = ring;
    this.gunCamera = lens; this.gunReady = cannon ? 1 - loading[gun] / reloadOf(aiming!) : 1; this.gunOn = cannon;

    const holes = net.holes;
    let open = 0;
    for (let i = 0; i < holes.length; i++) if (holes[i].open) open++;
    if (open === 0 || T[S.flood] >= 1) this.holed = false; else if (this.wasOpen === 0) this.holed = true;
    if ((this.warned -= dt) <= 0 && this.holed) { this.holed = false; this.tell('We are holed! Get below and patch it.'); }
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

  private ringed = true;
  /** Guns point where their gunners look; an untended one settles level. */
  private train(net: Net, T: Float64Array, guns: ShipMesh['guns'], def: ShipDef, pose: Pose, frame: number, since: readonly number[], controls: Controls, dt: number): void {
    const gun = net.self.frame === frame ? net.self.station - STATION.CANNON : -1;
    guns.forEach((g, i) => {
      const c = def.cannons[i];
      let to = 0, up: number = GUN.rest, k = 1 - Math.exp(-dt * 3);
      // Our own barrel lies just where we look.
      if (i === gun) { this.point(pose, c, traverseOf(c, controls.yaw), layOf(c, controls.pitch)); to = this.rests.traverse; up = this.rests.lift; k = 1; }
      else for (let p = 0; p < BODIES; p++) {
        const o = S.crew + p * C.size;
        if (p !== net.slot && T[o + C.on] && T[o + C.frame] === frame && T[o + C.station] === STATION.CANNON + i) { this.point(pose, c, T[o + C.ctl], T[o + C.ctl2]); to = this.rests.traverse; up = this.rests.lift; k = 1 - Math.exp(-dt * 24); }
      }
      g.traverse += (to - g.traverse) * k; g.lift += (up - g.lift) * k; g.kick = kick(since[i], reloadOf(c));
    });
  }
  /** How a gun aimed this way lies in the ship as we draw her. A mortar turns on its bed, and lies flatter the further it is to throw. */
  private point(ours: Pose, c: CannonSpot, traverse: number, lay: number): void {
    if (c.kind === 'mortar') { this.rests.traverse = traverse; this.rests.lift = 1.15 - 0.35 * (lay / MORTAR.far); } else barrel(ours, c, traverse, lay, this.rests);
  }

  /** Where the raiders lie this frame. Before anyone is drawn: some may be standing on one. */
  lie(T: Float64Array, sea: Sea, dt: number): void { for (const f of this.foes) f.lie(T, sea, dt); }
  /** Smoke tells you how badly a raider is hurt. */
  suffer(p: Pose, hurt: number, dt: number): void {
    if (hurt <= 0.3 || Math.random() >= dt * (3 + hurt * 9)) return;
    shipToWorld(p, (Math.random() - 0.5) * 2, RAIDER.deck + 0.4, (Math.random() - 0.5) * 5, this.a);
    this.fx.puffAt(this.a.x, this.a.y, this.a.z, 0.8, 2.4 + Math.random(), 0.8, 0.5, 2.6, hurt > 0.6 && Math.random() < 0.25 ? 0.6 : -0.65, 0.5);
  }

  /** Her men at work on her side: the knock of the mallet as it falls, and the pump's water over the rail. */
  toil(f: FoeView, t: number, dt: number): void {
    for (let i = 0; i < f.crew.length; i++) {
      const work = f.men.work[i], beat = work === 1 ? Math.floor((t + i * 2) * 9 / 6.2832 - 0.35) : 0, fell = beat !== f.beat[i];
      f.beat[i] = beat;
      if (!work) continue;
      const at = f.men.place(i), side = at.x < 0 ? -1 : 1;
      if (work === 1) {
        if (!fell) continue;
        shipToWorld(f.pose, at.x + side * 0.6, at.y + 0.7, at.z, this.a);
        this.audio.mallet(Math.hypot(this.a.x - this.ear.x, this.a.z - this.ear.z));
        this.fx.puffAt(this.a.x, this.a.y, this.a.z, 0, 0.5, 0, 0.09, 0.4, -0.45, 0.5);
      } else if (Math.random() < dt * 26) {
        shipToWorld(f.pose, side * (hullHalfWidth(RAIDER, at.z) + 0.35 + Math.random() * 0.5), RAIDER.deck - 0.1 - Math.random() * 0.5, at.z, this.a);
        this.spray.splash(this.a.x, this.a.y, this.a.z, 1.3, 3);
      }
    }
  }

  /** Boiling water round a ship as she goes under. */
  private founder(p: Pose, d: ShipDef, sea: Sea, dt: number): void {
    if (Math.random() > dt * 40) return;
    const z = d.stern + Math.random() * (d.bow - d.stern), s = Math.random() < 0.5 ? 1 : -1;
    shipToWorld(p, s * (hullHalfWidth(d, z) + 0.2), 0, z, this.a);
    this.wake.puck(this.a.x, this.a.z, 0, 0, 1.6 + Math.random() * 1.6, 0.9, 2.5);
    this.spray.splash(this.a.x, sea.height(this.a.x, this.a.z), this.a.z, 3, 4);
  }

  private blaze(d: ShipDef, pose: Pose, speed: number, gun: number, g: { traverse: number; lift: number }, camera: THREE.Vector3): void {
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
      this.tell(`${m.n ? `His lads fetch ${m.n === 1 ? 'it' : `all ${m.n}`} from the ship. ` : ''}Sold for ${m.gold} gold!${next ? ` Here is another map to ${islandName(m.to ?? 1)}.` : ''}`);
      if (next) this.newsFor = 7;
      this.audio.coins(next);
      this.onSold(m);
      return;
    }
    if (type === 'bought') { this.tell(boughtNews(m.ware, m.to, m.slot === net.slot)); this.audio.coins(m.ware === WARE.SHIP); this.onBought(m); return; }
    if (type === 'news') {
      this.onNews(m);
      if (m.id === 'foe-sighted') {
        // Which way to look is the lookout's to say.
        this.tell('Man the cannons!');
        this.audio.bell(3);
      } else if (m.id.startsWith('riches:')) {
        const [, isle, which, left] = m.id.split(':').map(Number);
        this.tell(foundOut(islandName(isle), which, left)); this.newsFor = 8;
      } else if (m.id.startsWith('sunk:')) { this.tell(`${goods(Number(m.id.slice(5))).some} ${Number(m.id.slice(5)) === LOOT.SILVER ? 'have' : 'has'} gone to the bottom.`);
      } else if (m.id.startsWith('foe-robs')) { this.tell(robbed(m.id.split(':').slice(1).map(Number)));
      } else if (m.id.startsWith('dug:')) {
        const [, kind, left] = m.id.split(':').map(Number);
        this.tell(dugUp(kind, left));
        this.audio.find(kind === LOOT.CHEST, kind === LOOT.CHEST || kind === LOOT.COFFER);
      } else if (m.id === 'foe-taken' || m.id === 'foe-empty') {
        // Whichever of them has nobody left standing.
        let wet = 0; for (let i = 0; i < FOES; i++) { const f = net.voyage.foes[i]; if (f?.is && !(f.men & MEN.all)) wet = Math.max(wet, f.ship?.flood ?? 0); }
        this.tell(`${m.id === 'foe-empty' ? 'Nobody is left aboard her: she is ours!' : 'She strikes her colours!'} Her cargo is below, and she floats for ${Math.floor(floatsFor(wet) / 5) * 5} seconds. Take her wheel and she is yours to sail.`);
      // Where you are now matters more than what floats.
      } else if (m.id === 'cargo' && this.newsId === 'prize-sunk') { this.newsFor = Math.max(this.newsFor, 5);
      // After a tornado the next ship is there at once, and what has just happened matters more.
      } else if (m.id === 'new-ship' && this.newsId === 'tornado-broke') { this.newsFor = 8;
      // Nor does she only go down: she has just come apart in the air.
      } else if (m.id === 'foe-sunk' && this.newsId === 'tornado-broke-foe') { this.newsFor = Math.max(this.newsFor, 5);
      } else { this.tell(NEWS[m.id] ?? ''); if (m.id.startsWith('ace-')) this.warned = 3; if (m.id === 'sunk') this.audio.bell(5); }
      if (m.id === 'raised') this.audio.coins(false);
      if (m.id === 'new-ship') { this.loading.fill(0); this.renewed = 90; }
      if (m.id === 'figs') for (let i = 0; i < this.loading.length; i++) this.loading[i] = Math.max(this.loading[i], ACE.wet);
      this.newsId = m.id;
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
      const f = this.foes[s.ship - 1];
      if (f) f.flashed = 0;
      if (m.hot) this.fx.heat(s.id);
      const from = f ?? this;
      if (from.shown[s.gun] > 0) {
        from.shown[s.gun] = 0;
        this.mine.add(s.id);
        const late = s.t - this.clickedAt;
        if (late > 0 && late < 0.8) this.sight.lag += (late - this.sight.lag) * 0.35;
        if (!this.fx.confirm(s)) this.fx.shoot(s);
        return;
      }
      this.fx.shoot(s);
      (f ?? this).since[s.gun] = 0;
      if (!f || f.ours) from.loading[s.gun] = reloadOf((f ? RAIDER : this.def).cannons[s.gun]);
      if (f) this.blaze(RAIDER, f.pose, T[S.fspeed + f.o], s.gun, f.ship.guns[s.gun], camera); else this.blaze(this.def, ours, T[S.speed], s.gun, mesh.guns[s.gun], camera);
      return;
    }
    if (type === 'hook' || type === 'able' || type === 'ult' || type === 'pair') { this.onAble(type, m); return; }
    if (type === 'skip') {
      // Off the water and on: the old ball ends here, and goes on as a new one.
      this.fx.stop(m.id, 0); this.fx.shoot(m);
      if (m.bent) {
        // Gale's wind has it: no splash, only air.
        for (let i = 0; i < 6; i++) this.fx.puffAt(m.x, m.y, m.z, m.vx * 0.2 + Math.random() - 0.5, 5 + i * 3, m.vz * 0.2 + Math.random() - 0.5, 0.5, 0.5 + i * 0.07, -0.2, 0.5);
        this.audio.play(Math.hypot(m.x - camera.x, m.y - camera.y, m.z - camera.z), 40, (v, a) => { a.hiss(0.7 * v, 900, 3400, 0.4, 0, 'bandpass'); a.tone(0.2 * v, 300, 900, 0.35, 0, 'triangle'); });
        return;
      }
      this.spray.splash(m.x, m.y, m.z, 7, 40); this.wake.puck(m.x, m.z, m.vx * 0.05, m.vz * 0.05, 1.1, 1, 1.6);
      this.audio.skip(Math.hypot(m.x - camera.x, m.y - camera.y, m.z - camera.z));
      return;
    }
    const h = m as Hit, own = this.mine.delete(h.id);
    this.fx.stop(h.id, 0);
    const p = this.a;
    // It struck a keg, or someone: that has its own news to tell.
    // It went through something that was never there. Silk's own picture says the rest.
    if (h.k === 'flesh' || h.k === 'smoke') return;
    // Against Tully's oak: chips, and nothing worse. The wall tells its own tale.
    if (h.k === 'wall') { p.x = h.x; p.y = h.y; p.z = h.z; this.fx.splinters(p, 0, 0, 14); return; }
    if (h.k === 'ship') {
      const pose = this.foes[h.ship - 1]?.pose ?? ours, s = h.x < 0 ? -1 : 1;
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
  private landing(sea: Sea, T: Float64Array): number {
    for (let age = 0.1; age < 5; age += 0.05) {
      const p = ballAt(this.aim, age, this.c);
      for (const f of this.foes) if (f.is(T) && sweepShip(RAIDER, f.pose, this.aim, age - 0.05, age, this.d) >= 0) return age;
      if (p.y < sea.height(p.x, p.z) || p.y < groundHeight(p.x, p.z)) return age;
    }
    return 5;
  }
}
