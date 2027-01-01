import { burn } from './burn.ts';
import { Descent } from './descent.ts';
import { Sunset } from './sunset.ts';
import * as THREE from 'three';
import { FOR_SALE,
  DRAWN, GLASS, walledAt,
  FOES, FOE_MEN, type Timber, STRAW, foeOf, onDeck, onFoe, onShip, seaBed, shove, stillThere, worldY, FOOD, FRAME, ISLANDS, BO, BODIES, PLAYER, RAIDER, SLOOP, STATION, Sea, readCode, type Afloat, clamp, lerp, deckHeight, handy, holdCeiling, inHouse, captainsRoom, roomHalfWidth, holdHalfWidth, hullHalfWidth, keelLine, landFloor, overOpening, sailEfficiency, shipPose, shipToWorld, windDirection, worldToShip, wrapAngle, MAST_LADDER, aboardAt,
  TRADER, TRADER_AT, WARE, BUCKETS, isBucket, roomForPlanks, type Bailing, type Handy, type PlayerInput, type Pose, type ShipDef, type Vec3,
} from '@dreadmates/shared';
import { GunView } from './aim.ts';
import { RAIDER_SIZE } from './goal.ts';
import { Abilities } from './able.ts';
import { unnamed } from './heroes/veiled.ts';
import { Advice } from './advice.ts';
import { heroKeys, pairKeys } from './manual.ts';
import { Audio, type Group } from './audio.ts';
import { Chooser, lastChoice } from './choose.ts';
import { Controls } from './controls.ts';
import { Fight } from './fight.ts';
import { Foundering } from './foundering.ts';
import { FlagMaker, savedFlag } from './flagmaker.ts';
import { Underworld } from './scene/deep.ts';
import { CLIMB_GLIDE, close as closeGap } from './glide.ts';
import { GuardsView } from './guards.ts';
import { lookOn, outOf } from './fallen.ts';
import { MasterBar, felledBy } from './master.ts';
import { Hud } from './hud.ts';
import { joinFor } from './join.ts';
import { Chatter } from './chatter.ts';
import { Lookout } from './lookout.ts';
import { Mark } from './mark.ts';
import { Orders } from './orders.ts';
import { Point } from './point.ts';
import { Net } from './net.ts';
import { Tide } from './tide.ts';
import { Diver } from './diver.ts';
import { Pace } from './pace.ts';
import { SeaChart } from './seachart.ts';
import { Stall } from './stall.ts';
import { SharksView } from './sharks.ts';
import { Spyglass } from './spyglass.ts';
import { Stats } from './stats.ts';
import { Feel } from './feel.ts';
import { C, S } from './timeline.ts';
import { Warm, drawn } from './warm.ts';
import { Dazed } from './dazed.ts';
import { Weapons } from './weapons.ts';
import { BucketView } from './scene/bucket.ts';
import { lookOf } from './scene/newcomers.ts';
import { CrewMesh, type CrewView } from './scene/crew.ts';
import { EXPOSURE, Env, createSky } from './scene/env.ts';
import { Constellations } from './scene/constellations.ts';
import { HoldDamage } from './scene/hold.ts';
import { Islands } from './scene/islands.ts';
import { loadKit } from './scene/kit.ts';
import { loadHand } from './scene/hands.ts';
import { loadLand } from './scene/parcel.ts';
import { Lamps } from './scene/lamps.ts';
import { VolcanoView } from './scene/volcano.ts';
import { WeatherView } from './scene/weather.ts';
import { TornadoView } from './scene/tornado.ts';
import { Names } from './scene/names.ts';
import { inArms, LootView, type Holder } from './scene/loot.ts';
import { Ocean } from './scene/ocean.ts';
import { Tools } from './scene/tools.ts';
import { Rocks } from './scene/rocks.ts';
import { HUB, ShipMesh, lampsBelow, lanternsOf, type ShipPose } from './scene/shipmesh.ts';
import { Spray } from './scene/spray.ts';
import { Wake } from './scene/wake.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const num = (k: string): number | undefined => { const v = params.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
const testing = params.get('test') === '1';
/** Tests play without catching the mouse, unless they ask for it. */
const loose = testing && params.get('mouse') !== '1';

/** Notes how far the start has got, for tools/cold.mjs. */
const mark = (step: string): void => { performance.mark(`dm:${step}`); };
mark('code');

const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// Asking after each shader whether it is sound holds up a first visit. Tests and the page we work on still ask; `check=0` is for timing.
renderer.debug.checkShaderErrors = import.meta.env.DEV || (testing && params.get('check') !== '0');
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, 1, 0.08, 4000);
const env = new Env(scene);
const spray = new Spray(env);
const crew = Array.from({ length: BODIES }, (_, i) => new CrewMesh(i === BO ? 6 : i, env));
const sky = createSky(env), constellations = new Constellations(env), rocks = new Rocks(env), lamps = new Lamps(env);
scene.add(camera, sky, constellations.mesh, rocks.group, lamps.group, spray.group, ...crew.map((c) => c.group));
/** The islands and everything on them. Their models arrive while we are connecting. */
let islands: Islands, loot: LootView, tools: Tools;
const kitting = loadKit();
const kitReady = Promise.all([kitting, loadLand(() => kitting), loadHand()]).then(([kit, land]) => {
  mark('files');
  islands = new Islands(env, land.isles); depths.plant(land.gardens); loot = new LootView(env, kit); tools = new Tools(kit, camera, crew);
  scene.add(islands.group, loot.group);
  // A lit fuse spits.
  loot.onSpark = (x, y, z) => { if (Math.random() < 0.6) fight.fx.puffAt(x, y, z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.05, 0.3, 1, 1); };
  // Sand flies as a find comes up.
  loot.onGlint = (x, y, z) => { const R = Math.random; fight.fx.sparkAt(x + R() - 0.5, y + R() - 0.5, z + R() - 0.5, (R() - 0.5) * 2, 1 + R() * 2, (R() - 0.5) * 2, 0.16, 0.7 + R() * 0.5); };
  loot.onSplash = (x, y, z) => { spray.splash(x, y, z, 7, 40); audio.splash(Math.hypot(x - camera.position.x, z - camera.position.z)); };
  loot.onFind = (x, y, z) => { for (let i = 0; i < 9; i++) { const g = i * 0.7, k = 1.4 + Math.random() * 1.4; fight.fx.puffAt(x, y, z, Math.sin(g) * k, 1 + Math.random() * 1.4, Math.cos(g) * k, 0.1, 0.45, -0.15, 0.45); } };
});
const trader = new CrewMesh(7, env, env.u.uLamplight);
trader.group.position.set(TRADER_AT.x, landFloor(TRADER_AT.x, TRADER_AT.z, 9, 9), TRADER_AT.z);
trader.group.rotation.y = TRADER_AT.yaw;
scene.add(trader.group);
const guards = new GuardsView(env), masterBar = new MasterBar();
scene.add(guards.group);
guards.onStruck = (heavy) => { fight.shake = Math.max(fight.shake, heavy ? 1 : 0.65); audio.wrath('hurt', 0, heavy ? 1 : 0.7); masterBar.sting(); };
/** Everybody's name, Bo's too, those of Silk's doubles, and those of the raiders' men. */
const names = new Names(BODIES + STRAW.most + FOES * FOE_MEN);
/** What a name may be hidden by, and how far over his feet each raider's hangs. */
const planks: Timber[] = [], hats = Array.from({ length: FOES * FOE_MEN }, () => new THREE.Vector3());
scene.add(names.mesh);
const depths = new Underworld(env);
scene.add(depths.group);
const sharks = new SharksView(env), diver = new Diver(), feetOf = (i: number): THREE.Vector3 => memory[i].feet;
scene.add(sharks.group);
sharks.onFin = (x, z) => { wake.puck(x, z, 0, 0, 0.35, 0.55, 1.1); };
const volcano = new VolcanoView(), weather = new WeatherView(env), tornado = new TornadoView(env), masthead = new THREE.Vector3();
scene.add(volcano.group, weather.group, tornado.group);
const tide = new Tide(), audio = new Audio(), controls = new Controls();
const abilities = new Abilities(audio, spray, depths, env);
scene.add(abilities.group);
const gunView = new GunView(), foundering = new Foundering();
/** Built once we know which ship this crew sails. */
let def: ShipDef, wake: Wake, ocean: Ocean, ship: ShipMesh, fight: Fight, weapons: Weapons, glass: Spyglass, bucket: BucketView, ourLamps: ReturnType<typeof lanternsOf>, foeLamps: typeof ourLamps;
function launch(d: ShipDef, slot: number): void {
  def = d;
  wake = new Wake(env, d);
  fight = new Fight(env, d, spray, wake, audio, lamps.foeLights);
  foeLamps = lanternsOf(RAIDER);
  fitOut(fight.hold);
  scene.add(...fight.foes.map((f) => f.ship.group), fight.fx.group, fight.tricks.group, fight.sight.view.mesh);
  fight.onAble = (type, m) => abilities.told(type, m);
  weapons = new Weapons(camera, slot, d, pose, crew, fight, spray, wake, audio);
  scene.add(weapons.view.streaks, weapons.view.trails.mesh);
  weapons.steel.guards = guards; abilities.guards = guards; abilities.arms = weapons.view; weapons.steel.sharks = sharks; audio.brew();
  glass = new Spyglass(memory, sharks.meshes, audio);
}

/** Everything shaped to the ship we sail. */
function fitOut(hold: HoldDamage): void {
  ocean = new Ocean(env, wake, def);
  ship = new ShipMesh(env, def); weather.board(def, ship.group);
  abilities.fit(ship);
  ship.group.matrixAutoUpdate = false;
  ourLamps = lanternsOf(def);
  fight.hold = hold;
  ship.group.add(hold.group);
  bucket = new BucketView(def);
  ship.group.add(bucket.marks.group);
  scene.add(bucket.group, ocean.mesh, ship.group);
}
/** Another ship under us. `def` already describes her. */
function refit(): void {
  bucket.stow();
  for (const g of [bucket.group, ocean.mesh, ship.group]) {
    scene.remove(g);
    g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
  fitOut(new HoldDamage(env, def));
  for (const m of memory) m.seen = false;
  warm.ask(ocean.mesh); warm.ask(ship.group);
}

const warm = new Warm(renderer, scene, camera, env);
warm.onShown = () => mark('shown');

/** Eases off by itself on a slow machine. `?pace=0` holds full quality. */
const feel = new Feel();
const easing = params.get('pace') !== '0', paceKept = (): string => { try { return localStorage.getItem('dm-pace') ?? ''; } catch { return ''; } };
const pace = new Pace(easing ? paceKept() : '');
let picture = 1, baseFov = 74;
/** How long the title has crawled along, in milliseconds, and whether its last picture still stands. See `still`. */
let crawl = 0, kept = false;
/** Sharp on small screens, but never more than about 3.7 million pixels. */
const MAX_PIXELS = 3.7e6;
function resize(): void {
  kept = false;
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(num('dpr') ?? Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (w * h))) * picture * (easing ? pace.sharp : 1));
  renderer.setSize(w, h, false);
  names.page(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

controls.free = loose;
const hud = new Hud(), advice = new Advice(), orders = new Orders(controls, $('hud'), (hero) => chooser.face(hero)), chatter = new Chatter(), lookout = new Lookout($('hud'), (hero) => chooser.face(hero)), marked = new Mark($('hud')), point = new Point($('hud')), stall = new Stall($('hud')), chart = new SeaChart($('hud'), controls);
const stats = new Stats();
const dazed = new Dazed(renderer.domElement);
const sea = new Sea();
const pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
const rig: ShipPose = { wheel: 0, sail: 0, trim: 0, anchor: 1, fill: 0.5, heading: 0, wind: 0 };
const view: CrewView = { frame: 0, speed: 0, forward: 1, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0 };
/** What F would do for us right now, by the same rule the server uses. */
const reachable: Handy = { act: '', item: -1 };
/** How long we have been eating, so it looks at once as it will be. */
let eating = 0, loadWas = 0, busyFor = 0, digging = false;
const up = { x: 0, z: 0 };
const holders: Holder[] = crew.map((c) => ({ group: c.group, mine: false, within: false }));

/** What each crew member needs remembered between frames: last drawn place, and the glide after changing frame. */
const memory = Array.from({ length: BODIES }, () => ({ seen: false, frame: 0, feet: new THREE.Vector3(), glide: new THREE.Vector3(), /** From their feet to the top of the hat, for the name. */ crest: new THREE.Vector3(), /** Height last frame, and how fast it changes. */ tall: 0, rise: 0, /** How fast that glide closes: a share per second, and metres a second at most. */ ease: 9, most: Infinity }));

let net: Net | undefined;
/** The crew have changed ships since the last frame. */
let stale = false;
/** The flag covers the game at the title. The chooser has its own stage. Pause keeps the view on deck. */
let mode: 'title' | 'choosing' | 'playing' | 'paused' = 'title';
const chooser = new Chooser(env);
/** The title stands before an evening of its own. A test that goes straight on deck wants the voyage as it is, and nothing drawn until then. */
const sunset = new Sunset(), staged = (): boolean => mode === 'title' && !(testing && params.get('choose') !== '1');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** The camera's way down to the deck, once a visit. Tests are on deck at once, unless they ask for it. */
const descent = new Descent();
let arriving = !testing || params.get('fly') === '1';
/**
 * Whether the title may stop moving, and keep the last picture it drew: for whoever asks for less movement, and on a machine that is
 * slow even at the lowest sharpness. Nobody should wait at a menu that stutters, or with the fan roaring.
 */
function still(raw: number): boolean {
  crawl = raw > 45 && raw < 1000 ? crawl + raw : Math.max(0, crawl - raw * 2);
  if (!calm.matches && crawl < 6000) return kept = false;
  if (kept) return true;
  kept = true;
  return false;
}
/** Before boarding, keep the in-game camera off the player. */
const notYet = (): boolean => mode === 'title' || mode === 'choosing';
let first = !testing || params.get('view') !== '3', peeping = false;
/** Lying felled ashore: whether we looked out of our own eyes before, which way round the view stands, and that it has only just begun. */
let lying = false, stoodFirst = true, lieWay = 0, lieCut = false; const lieAt = new THREE.Vector3(), lieLook = new THREE.Vector3();
const HER_LAMPS = lampsBelow(RAIDER);
let turn = 0, lastHeading = 0, sway = 0.5, bowWas = 0, tall = 0, low = 0, under = false;
let fixedCamera: { from: Vec3; to: Vec3; ship: boolean; /** Fixed to the first raider. */ foe?: boolean } | undefined;
let last = performance.now();

const a: Vec3 = { x: 0, y: 0, z: 0 }, local: Vec3 = { x: 0, y: 0, z: 0 };
const eye = new THREE.Vector3(), dir = new THREE.Vector3(), feet = new THREE.Vector3(), look = new THREE.Vector3(), foot = new THREE.Vector3();
const qFrame = new THREE.Quaternion(), qLook = new THREE.Quaternion(), qShip = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
const one = new THREE.Vector3(1, 1, 1), shipAt = new THREE.Vector3();

/** Ships push our own swimmer aside here as they do on the server, or we would swim into her side and be fetched back. They are reckoned forward to the moment the server will be at. */
function adrift(p: { frame: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }): void {
  const n = net!, T = n.timeline.now, ahead = n.timeline.delay + Math.min(0.4, n.ping / 1000), lift = (): number => (p.frame === FRAME.LAND ? 0 : sea.height(p.x, p.z));
  const by = (d: ShipDef, at: Pose, speed: number): void => {
    if (Math.abs(at.x - p.x) > 45 || Math.abs(at.z - p.z) > 45) return;
    Object.assign(soon, at); soon.x += Math.sin(at.heading) * speed * ahead; soon.z += Math.cos(at.heading) * speed * ahead;
    shove(d, soon, speed, p, lift());
  };
  if (T[S.flood] < 1 && stillThere(pose, n.voyage.ship)) by(def, pose, T[S.speed]);
  for (const f of fight.foes) {
    const l = n.voyage.foes[f.id];
    if ((f.is(T) === 1 || f.is(T) === 3) && (l?.is === 1 || l?.is === 3) && stillThere(f.pose, l.ship?.x === undefined ? undefined : l.ship)) by(RAIDER, f.pose, T[S.fspeed + f.o]);
  }
}
const foesAt: (THREE.Matrix4 | undefined)[] = [];
const soon: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
const fill = (i: PlayerInput): void => { controls.fill(i); fight.lead(net!, i, turn); };
const bail: Bailing = { flood: 0, free: true };

/** Another sharpness from the next frame on. Setting the size wipes the canvas, so it must come before the drawing: after it, that frame would be shown empty. */
let resharpen = false;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const raw = now - last;
  last = now;
  if (!net || raw <= 0) return;
  const start = performance.now();
  if (resharpen) { resharpen = false; resize(); }
  const dt = Math.min(raw / 1000, 0.1);
  sunset.strike(net.timeline.now);
  net.update(now, dt, fill);
  const evening = staged();
  if (evening) sunset.raise(net.timeline.now, dt);

  if (stale) { stale = false; refit(); }
  const T = net.timeline.now, t = T[S.t], storm = T[S.storm];
  const whirl = evening ? undefined : net.voyage.tornado;
  sea.swell = evening ? undefined : net.voyage.swell; sea.maw = evening ? undefined : net.voyage.maw; sea.tornado = whirl;
  sea.set(t, storm);
  env.update(t, storm, evening ? sunset.when : t);
  const swing = wrapAngle(T[S.heading] - lastHeading) / dt;
  lastHeading = T[S.heading];
  turn += (clamp(swing, -0.5, 0.5) - turn) * (1 - Math.exp(-dt * 5));
  shipPose(def, { x: T[S.x], z: T[S.z], heading: T[S.heading], speed: T[S.speed], flood: T[S.flood] }, turn, sea, pose);
  shipAt.set(pose.x, pose.y, pose.z);
  qShip.setFromEuler(euler.set(pose.pitch, pose.heading, pose.roll));
  ship.group.matrix.compose(shipAt, qShip, one);
  ship.group.matrixWorldNeedsUpdate = true;
  // Gone under: out of sight until the next one is ready.
  // Broken in the air, she is gone at once, though our picture of her runs a little late: it would show her back on the sea.
  ship.group.visible = evening || T[S.flood] < 1.97 && Math.hypot(net.voyage.ship.x - pose.x, net.voyage.ship.z - pose.z) < 25;

  fight.lie(T, sea, dt);
  drawCrew(t, dt);
  fight.update(net, controls, sea, pose, ship, qShip, camera, mode === 'playing', dt);
  guards.update(t, camera.position, memory[net.slot].feet, env.sight, fight, audio, dt); masterBar.update(guards, dt);
  drawVoyage(t, dt);
  stall.update(net, pose, mode === 'playing', dt);
  controls.trading = hud.trading = stall.open;
  drawRig(t, storm, dt);
  if (held >= 0 && (held += dt) > 0.45) order(true);
  glass.raise(net, controls, mode === 'playing' && !fixedCamera, dt);
  weapons.view.raise = glass.up;
  // The glass is held to our own eye, whichever view we play in.
  if (glass.up > 0 && !first) first = peeping = true; else if (glass.up === 0 && peeping) first = peeping = false;
  // Felled on the black island, we are seen from outside, or there would be nothing to look at but the inside of a claw.
  const laid = net.self.station === STATION.DOWN && net.self.frame === FRAME.LAND && guards.hulks.some((h) => Math.hypot(h.x - memory[net!.slot].feet.x, h.z - memory[net!.slot].feet.z) < 16);
  if (laid) { if (!lying) { lying = true; stoodFirst = first; lieWay = controls.yaw + Math.PI; lieCut = true; } first = false; } else if (lying) { lying = false; first = stoodFirst; }
  placeCamera(dt);
  if (mode === 'playing') descend(dt);
  fight.mark(dt);
  weapons.busy = busyFor > 0;
  busyHands();
  weapons.update(net, controls, sea, camera, memory[net.slot].feet, first && !outside() && !notYet(), dt);
  weapons.aim(controls, net, camera, memory[net.slot].feet);
  abilities.update(net, def, pose, fight, sea, controls, camera, wake, crew, memory[net.slot].feet, first && !outside(), mode === 'playing', dt);
  controls.seen();
  weapons.show(hud, net.self);
  glass.update(net, fight, sea, camera, env.sight, controls.yaw + (deckPose(net.self.frame)?.heading ?? 0), hud, dt);
  marked.update(net, fight, camera, env.sight, dt);
  point.update(net, loot, sea, camera, (id) => fight.foes[id].pose, mode === 'playing' && !glass.eye && !orders.shown, dt);
  orders.update(net, fight, pose, env.sight, mode === 'playing', camera, feetOf, audio, dt);
  lookout.update(net, fight, pose, env.sight, mode === 'playing', feetOf, audio.voices, dt); orders.below = lookout.bottom;
  // Nobody's talk is fetched while the game itself is still on its way.
  chatter.update(net, mode === 'playing', feetOf, warm.done ? audio.voices : undefined, dt);
  weapons.view.dress(lookOf(net.self.hero));
  advice.update(net, fight, guards, memory[net.slot].feet, mode === 'playing' && !stall.open && !abilities.calls.loud, dt);
  chart.update(net, fight, glass, hud.goal, pose, camera.position, env.sight, feetOf, dt);
  hud.update(net, reachable, memory[net.slot].feet, controls.yaw + (deckPose(net.self.frame)?.heading ?? 0), fight, pose, camera.position, env.sight, dt);

  const level = sea.height(camera.position.x, camera.position.z);
  // Below the waterline but inside the hull is the hold, which is dry.
  worldToShip(pose, camera.position.x, camera.position.y, camera.position.z, local);
  const lost = T[S.flood] >= 1, inside = !lost && local.y > keelLine(def, local.z) && Math.abs(local.x) < hullHalfWidth(def, local.z);
  // The same goes for a raider's.
  let into: THREE.Matrix4 | undefined;
  let dry = inside;
  for (const f of fight.foes) if (f.ship.open && f.boardable(T)) {
    into = f.ship.group.matrix; worldToShip(f.pose, camera.position.x, camera.position.y, camera.position.z, local);
    if (local.y > keelLine(RAIDER, local.z) && Math.abs(local.x) < hullHalfWidth(RAIDER, local.z)) { dry = true; break; }
  }
  const nowUnder = camera.position.y < level - 0.02 && !dry;
  if (nowUnder !== under) { under = nowUnder; $('under').style.opacity = under ? '1' : '0'; }
  env.u.uUnder.value = under ? 1 : 0;
  // The band keeps the server's own time. What we see is held back a little, by more on a worse connection, and mates would hear one another late.
  // Its word takes half a ping to get here, so on a slow line the band would come in late by that much: reckon it in, and mates singing along keep together.
  audio.band(net.timeline.clock(now / 1000) + Math.min(0.4, net.ping / 2000), net.voyage.tune, net.voyage.tuneAt, net.voyage.take, net.voyage.danger);
  audio.sink(under);
  audio.voices?.hear(camera);
  const mine = memory[net.slot].feet, away = Math.hypot(mine.x - pose.x, mine.z - pose.z);
  env.u.uSeaY.value = under ? level : away > 30 ? sea.height(mine.x, mine.z) : sea.height(pose.x, pose.z);
  ocean.update(sea, camera.position, ship.group.matrix, env, lost, into);
  if (under) env.dive(level - camera.position.y);
  constellations.update(camera, canvas.height, under, dt);
  // The masthead: where lightning strikes, if it strikes us.
  fight.shake = Math.max(fight.shake, weather.update(t, storm, evening ? undefined : net.voyage.front, camera.position, masthead.set(def.mast.x, def.mast.top, def.mast.z).applyMatrix4(ship.group.matrix), under, fight.fx, audio, dt));
  spray.update(dt, under ? 0 : storm);
  const ashore = net.self.frame === FRAME.LAND && away > 14, boarded = fight.foes[foeOf(net.self.frame)];
  env.follow(ashore || boarded ? mine : shipAt, boarded ? boarded.ship.group.matrix : ashore ? undefined : ship.group.matrix, under ? 4 : easing ? pace.shadows : 1);
  // What the haze or the dark hides is not drawn. It has faded out by then, so nothing is seen to go.
  const sight = under ? env.murkSight : env.sight;
  sky.visible = spray.group.visible = !under;
  sharks.update(t, sea, camera.position, sight, depths, audio, dt);
  diver.update(net, feetOf, under, depths, audio, dt);
  foundering.update(net, def, pose, sea, feetOf, under, depths, audio, dt);
  depths.update(camera.position, under, level, sight, t, dt);
  islands.update(camera.position, sight, under, sea.t);
  if (fight) fight.shake = Math.max(fight.shake, tornado.update(t, whirl, camera.position, sea, audio));
  if (fight) fight.shake = Math.max(fight.shake, volcano.update(net.timeline.now[0], camera.position, fight.fx, audio, dt));
  if (!notYet()) tide.update(sea.t, mine.x, mine.z, net.self.frame === FRAME.LAND || net.self.frame === FRAME.WATER, audio, (text) => fight.advise(text));
  rocks.update(camera.position, sight);
  const seaEnds = ocean.look(camera, sight);
  env.u.uDip.value = Math.max(0.004, seaEnds < 1500 ? (camera.position.y + 2) / (seaEnds - 25) : 0);
  for (const f of fight.foes) foesAt[f.id] = f.seen ? f.ship.group.matrix : undefined;
  lamps.update(ourLamps, ship.group.matrix, !lost, foeLamps, foesAt, mine, away, camera.position, dt, boarded && net.self.y < RAIDER.deck - 0.5 ? boarded.ship.group.matrix : undefined, HER_LAMPS);
  for (const f of fight.foes) { f.ship.lit = lamps.foeLit[f.id]; if (f.flashed > 6 && hidden(f.pose.x, f.pose.z, RAIDER_SIZE)) f.ship.group.visible = false; }
  if (hidden(pose.x, pose.z, def.bow + 3)) ship.group.visible = false;
  bucket.group.visible = ship.group.visible;
  for (let i = 0; i < BODIES; i++) {
    const f = memory[i].feet, within = i !== net.slot && encloses(f.x, f.y, f.z);
    holders[i].within = within;
    if (i !== net.slot && (within || hidden(f.x, f.z, 1))) crew[i].mesh.visible = false;
  }
  { const lens = camera.fov / 70; ship.peek(camera.position, lens); for (const f of fight.foes) f.ship.peek(camera.position, lens); }
  drawNames(dt);

  renderer.info.reset();
  if (mode === 'title' && warm.done && chooser.prepared && (!evening || still(raw))) return;
  const drawing = performance.now(), weigh = easing && warm.done && pace.asks;
  if (warm.shown) wake.render(renderer, camera.position.x, camera.position.z, dt);
  // The choosing screen is made first, as it can be opened first. The rest is drawn behind it, or behind the title.
  if (warm.shown && !chooser.prepared) {
    do { chooser.prepare(renderer); drawn(renderer.getContext()); } while (!chooser.prepared && performance.now() - drawing < 12);
  } else if (mode !== 'choosing') warm.render();
  else { if (!warm.done) warm.render(true); chooser.frame(renderer, dt); }
  if (mode === 'playing') dazed.update(net.self, sway, performance.now() * 0.001, audio);
  if (!warm.done) return;
  stats.calls = renderer.info.render.calls;
  stats.triangles = renderer.info.render.triangles;
  const script = performance.now() - start;
  if (weigh) drawn(renderer.getContext());
  const chip = weigh ? performance.now() - drawing : undefined;
  stats.frame(raw, script);
  if (mode === 'playing') feel.frame(raw, script, net, easing ? pace.sharp : 1, storm);
  if (pace.frame(raw, script, chip) && easing) { resharpen = true; save('pace', pace.kept); }
  stats.show(now, net, renderer.info, `${canvas.width}x${canvas.height}`);
}

/** A name over every head but the one we look out of. */
function drawNames(dt: number): void {
  const n = net!, title = notYet();
  for (let i = 0; i < BODIES; i++) {
    const f = memory[i].feet, p = memory[i].seen && !title ? n.mateAt(i) : undefined, h = memory[i].crest;
    // Just over the hat, wherever the pose has put it. Eased against the body, so a name does not nod with every step.
    if (p) { crew[i].crest(look).sub(f); if (h.y === 0) h.copy(look); else h.lerp(look, 1 - Math.exp(-dt * 9)); }
    names.put(i, p && !(i === n.slot && (first || close) && !outside()) ? p.name : '', n.voyage.captain === i + 1, f.x + h.x, f.y + h.y + 0.03, f.z + h.z, under !== (memory[i].frame === FRAME.WATER && f.y + 1.56 < sea.height(f.x, f.z)));
  }
  for (const o of abilities.tags(n.slot)) names.put(BODIES + o.i, title ? '' : o.text, o.captain, o.x, o.y, o.z, under);
  planks.length = 0; planks.push({ def, pose });
  for (const f of fight.foes) {
    const her = n.voyage.foes[f.id], called = her?.called?.split(' ');
    if (f.seen) planks.push({ def: RAIDER, pose: f.pose });
    for (let i = 0; i < FOE_MEN; i++) {
      const at = f.id * FOE_MEN + i, up = f.seen && !title && !!called?.[i] && f.men.stands(i) && !(f.men.over[i] && f.men.place(i).y < -0.4), h = hats[at];
      if (up) {
        const { x, y, z } = f.crew[i].group.getWorldPosition(foot); f.crew[i].crest(look).sub(foot);
        if (h.y === 0) h.copy(look); else h.lerp(look, 1 - Math.exp(-dt * 9));
        names.put(BODIES + STRAW.most + at, called![i], !i, x + h.x, y + h.y + 0.03, z + h.z, under, (her.fencers?.[i]?.hp ?? 100) / 100, Math.max(unnamed(abilities.hides(camera.position, foot.setY(y + 1.1))), f.men.over[i] ? 0 : fight.tricks.hides(f.id, foot.distanceTo(camera.position))));
      } else { h.set(0, 0, 0); names.put(BODIES + STRAW.most + at, '', false, 0, 0, 0, false, 1); }
    }
  }
  names.update(camera, planks, dt);
  names.mesh.visible = !orders.shown && mode !== 'paused';
}

/** Is the camera somewhere else than behind our own eyes, whichever view we play in? */
const outside = (): boolean => !!fixedCamera || descent.outside;
/** Too far off to be seen through the haze or the dark. */
const hidden = (x: number, z: number, size: number): boolean => Math.hypot(x - camera.position.x, z - camera.position.z) > env.sight + size;
/** Is the camera inside someone whose feet are here? Nobody is solid to a mate, and the inside of a head is no sight for anyone. */
const encloses = (x: number, y: number, z: number): boolean => { const c = camera.position; return Math.hypot(x - c.x, z - c.z) < 0.6 && c.y > y - 0.2 && c.y < y + 2.2; };

/** The ship somebody in this frame stands on, as we draw her. */
const deckPose = (frame: number): Pose | undefined => (onShip(frame) ? pose : fight.foes[foeOf(frame)]?.pose);
function drawCrew(t: number, dt: number): void {
  const n = net!, T = n.timeline.now;
  for (let i = 0; i < BODIES; i++) {
    const at = S.crew + i * C.size, m = memory[i], g = crew[i].group, mine = i === n.slot;
    g.visible = mine || T[at + C.on] === 1;
    if (!g.visible) { m.seen = false; continue; }
    const who = n.mateAt(i);
    if (who?.hero) crew[i].wear(lookOf(who.hero));
    view.hero = who?.hero ?? 0;
    const me = n.self;
    const f = mine ? me.frame : T[at + C.frame];
    const x = mine ? n.value('x') : T[at + C.x], y = mine ? n.value('y') : T[at + C.y], z = mine ? n.value('z') : T[at + C.z];
    const yaw = mine ? controls.yaw : T[at + C.yaw];
    const deck = deckPose(f), d = onFoe(f) ? RAIDER : def;
    if (deck) { shipToWorld(deck, x, y, z, a); feet.set(a.x, a.y, a.z); }
    // In a storm a trough can carry a swimmer lower than the reef beneath them. They are never drawn inside it.
    else feet.set(x, f === FRAME.WATER ? Math.max(worldY(y, sea.height(x, z)), seaBed(x, z) - 0.1) : y, z);
    m.rise += (clamp((feet.y - m.tall) / dt, -8, 8) - m.rise) * (1 - Math.exp(-dt * 8)); m.tall = feet.y;
    if (!m.seen) { m.seen = true; m.frame = f; m.glide.set(0, 0, 0); }
    else if (m.frame !== f) {
      // Keep them where they were drawn, then ease to the new place. Long hauls just cut.
      m.glide.subVectors(m.feet, feet);
      if (m.glide.length() > 12) m.glide.set(0, 0, 0);
      // The view stays on whatever it was on, whichever way the new deck points.
      if (mine) controls.yaw = wrapAngle(controls.yaw + (deckPose(m.frame)?.heading ?? 0) - (deck?.heading ?? 0));
      // Taking hold of a moving ship, let the climb itself carry you across the gap.
      const climbs = onDeck(f) && (mine ? me.station : T[at + C.station]) === STATION.CLIMB_HULL;
      m.ease = climbs ? CLIMB_GLIDE.ease : 9; m.most = climbs ? CLIMB_GLIDE.most : Infinity;
      const wasLand = m.frame === FRAME.LAND;
      m.frame = f;
      if (f === FRAME.WATER && !wasLand) spray.splash(feet.x, sea.height(feet.x, feet.z), feet.z, 4.5, 60);
    }
    closeGap(m.glide, dt, m.ease, m.most);
    feet.add(m.glide);
    m.feet.copy(feet);
    g.position.copy(feet);

    const vx = mine ? me.vx : T[at + C.vx], vz = mine ? me.vz : T[at + C.vz], own = mine ? controls.yaw : yaw;
    view.frame = f;
    view.speed = Math.hypot(vx, vz);
    view.forward = vx * Math.sin(own) + vz * Math.cos(own);
    view.station = mine ? me.station : T[at + C.station];
    view.grounded = mine ? me.grounded : T[at + C.grounded] === 1;
    view.ctl = mine ? n.value('ctl') : T[at + C.ctl];
    view.pitch = mine ? controls.pitch : T[at + C.pitch];
    view.time = t + i * 1.7;
    view.y = y;
    view.rise = m.rise; view.under = f === FRAME.WATER ? clamp((-1.5 - y) / 0.8, 0, 1) : 0;
    view.busy = mine ? busyFor : n.voyage.busy[i] ?? 0;
    view.load = mine ? bucket.load(me.load) : T[at + C.load];
    weapons.dress(i, mine, n, view, dt);
    crew[i].soak(!onDeck(f));
    tools.hold(i, view.busy);
    holders[i].mine = mine;
    // At a station the body faces the work while the head stays free.
    const face = view.station === STATION.CLIMB_HULL ? Math.atan2(aboardAt(d, x, z, up).x - x, up.z - z) : view.station === STATION.NONE || view.station === STATION.DOWN ? own : d.cannons[view.station - STATION.CANNON] ? d.cannons[view.station - STATION.CANNON].side * Math.PI / 2 + view.ctl : view.station === STATION.CLIMB_PORT ? -Math.PI / 2 : view.station === STATION.CLIMB_STARBOARD ? Math.PI / 2 : view.station === STATION.CLIMB_MAST ? Math.atan2(-MAST_LADDER.x, -MAST_LADDER.z) : 0;
    qLook.setFromEuler(euler.set(0, face, 0));
    g.quaternion.copy(onFoe(f) ? fight.foes[foeOf(f)].tilt : deck ? qShip : qFrame.identity()).multiply(qLook);
    crew[i].animate(view, dt);
    crew[i].mesh.visible = !(mine && (first || close) && !outside() && !notYet());
  }
}

/** Where to draw something that lies this high up in a raider, or nothing if it is below and nobody can see down there. */
const inHer = (id: number, y: number): THREE.Matrix4 | undefined => { const f = fight.foes[id]; return f.seen && (y > RAIDER.deck - 0.5 || f.ship.open) ? f.ship.group.matrix : undefined; };
/** What our own two hands have hold of besides a weapon: the wheel, a bucket, a load, a shovel or something to eat. */
function busyHands(): void {
  const me = net!.self, { toil } = weapons.view; toil.rest();
  const her = fight.under(net!), on = her ? RAIDER : def, mesh = her?.ship ?? ship;
  if (me.station === STATION.HELM) toil.wheel(grasped.makeTranslation(0, on.quarterdeck + HUB.up, on.helmZ - HUB.back).premultiply(mesh.group.matrix), mesh.turned);
  else if (busyFor === 1 || busyFor === 3) tools.grip(toil, busyFor);
  else if (isBucket(me.load)) bucket.grip(toil);
  else if (me.load) toil.carry(me.load, inArms(me.load, crew[net!.slot].group, grasped));
}
const grasped = new THREE.Matrix4();
/** Loot, tools, the trader, and what our own hands are doing. */
function drawVoyage(t: number, dt: number): void {
  const n = net!, v = n.voyage, me = n.self, at = memory[n.slot].feet, playing = mode === 'playing';
  bail.flood = n.timeline.now[S.flood]; bail.thrown = bucket.poured > 0; let out = isBucket(me.load) ? 1 : 0;
  for (let i = 0; i < BODIES; i++) if (i !== n.slot && isBucket(n.timeline.now[S.crew + i * C.size + C.load])) out++;
  bail.free = out < BUCKETS;
  handy(def, pose, me.frame === FRAME.WATER ? sea.height(me.x, me.z) : 0, me, controls.yaw, v.loot, reachable, bail, digging && controls.holding('KeyF'), roomForPlanks(v.planks), v.foes[foeOf(me.frame)]?.is === 3);
  // Our own hands start at once; the server decides when the work is done.
  eating = Math.max(0, eating - dt);
  if (playing && controls.holding('KeyG') && eating === 0 && n.hp < 100 && n.hp > 0 && v.food > 0 && !me.load && me.station === STATION.NONE) { eating = FOOD.bite; audio.munch(); }
  const was = busyFor, spot = v.loot[Math.max(0, reachable.item)];
  digging = playing && controls.holding('KeyF') && reachable.act === 'dig';
  busyFor = eating > 0 ? 3 : digging && spot.work >= 0 ? 1 : playing && controls.holding('KeyF') && reachable.act === 'haul' ? 2 : 0;
  if (tools.work(busyFor, busyFor !== was, first && !outside() && playing, t, dt)) {
    audio.dig();
    for (let i = 0; i < 3; i++) fight.fx.puffAt(spot.x + (Math.random() - 0.5), spot.y + 0.3, spot.z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.16, 0.6, -0.15, 0.75);
  }
  bucketWork(n, dt);
  if (me.load !== loadWas) { loadWas = me.load; audio.thud(); }
  let near = 0, best = Infinity;
  ISLANDS.forEach((i, k) => { const far = Math.hypot(at.x - i.x, at.z - i.z); if (far < best) { best = far; near = k; } });
  loot.sight = env.sight; loot.dark = env.dark; loot.far = glass.eye > 0 ? GLASS.far : DRAWN.afloat;
  loot.roost(ISLANDS[near].x, ISLANDS[near].z);
  loot.update(v.loot, v.site, holders, ship.group.matrix, inHer, sea, camera.position, (first || close) && !outside() && !notYet(), (x, y, z) => { if (under) return depths.bubble(x, y, z, 0.015 + Math.random() * 0.05); spray.splash(x, sea.height(x, z), z, 1.3, 3); wake.puck(x, z, 0, 0, 0.7, 0.8, 1.4); }, dt);
  const shop = Math.hypot(camera.position.x - TRADER.x, camera.position.z - TRADER.z) < Math.min(260, env.sight + TRADER.r);
  trader.group.visible = shop;
  if (!shop) return;
  // He turns to whoever comes to his counter, and beckons from further off.
  const dx = at.x - TRADER_AT.x, dz = at.z - TRADER_AT.z, far = Math.hypot(dx, dz), turnTo = far < 12 ? Math.atan2(dx, dz) : TRADER_AT.yaw;
  trader.group.rotation.y += wrapAngle(turnTo - trader.group.rotation.y) * (1 - Math.exp(-dt * 4));
  Object.assign(view, { frame: FRAME.LAND, speed: 0, forward: 1, station: STATION.NONE, grounded: true, ctl: 0, pitch: 0, time: t + 4, y: 0, busy: far > 5 && far < 34 ? 4 : 0, load: 0, item: 0 });
  trader.animate(view, dt);
}

/** Our own bucketful goes the moment we throw it. Everyone else's goes when the server says. */
function bucketWork(n: Net, dt: number): void {
  const me = n.self, T = n.timeline.now;
  if (mode === 'playing' && reachable.act === 'throw' && !bucket.poured && (controls.clicked || controls.tapped('KeyF'))) { bucket.poured = 0.7; fight.slosh(pose, me.x, me.y, me.z, controls.yaw); }
  for (let i = 0; i < BODIES; i++) bucket.hold(i, i === n.slot ? bucket.load(me.load) : T[S.crew + i * C.size + C.on] ? T[S.crew + i * C.size + C.load] : 0, crew[i].group);
  bucket.update(ship.group, camera, n.slot, (first || close) && !outside() && !notYet(), dt);
  bucket.marks.update(bucket.load(me.load), T[S.flood], me.frame === FRAME.SHIP && n.hp > 0 && !notYet(), me.y < def.deck - 1, T[S.t]);
}

function drawRig(t: number, storm: number, dt: number): void {
  const n = net!, T = n.timeline.now, me = n.self;
  // Your own hands move the wheel and sail at once; everyone else's arrive with the timeline.
  const aboard = me.frame === FRAME.SHIP;
  rig.wheel = aboard && me.station === STATION.HELM ? n.value('ctl') : T[S.wheel];
  rig.sail = aboard && me.station === STATION.SAIL ? n.value('ctl') : T[S.sail];
  rig.trim = aboard && me.station === STATION.SAIL ? n.value('ctl2') : T[S.trim];
  rig.anchor = T[S.anchor];
  const fill = 0.2 + sailEfficiency(T[S.heading], rig.trim, t) * 0.8;
  rig.heading = T[S.heading];
  rig.wind = windDirection(t);
  rig.fill += (fill - rig.fill) * (1 - Math.exp(-dt * 2.5));
  ship.fly(n.flag);
  ship.update(rig, storm);
  ship.hurt(n.voyage.hull, n.holes);
  wake.ship(pose.x, pose.z, pose.heading, T[S.speed], dt);

  // Spray when the bow drops into a wave.
  shipToWorld(pose, 0, 0.6, def.bow - 1.3, a);
  const depth = sea.height(a.x, a.z) - a.y, rush = (depth - bowWas) / dt;
  bowWas = depth;
  const hit = clamp(rush * 0.35, 0, 1.4) * (depth > -0.4 ? 1 : 0) * clamp(0.25 + T[S.speed] * 0.12, 0, 1.4);
  if (hit > 0.12) {
    const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
    for (const s of [1, -1]) for (let i = 0; i < hit * 7; i++) {
      const lx = s * (hullHalfWidth(def, def.bow * 0.77) * 0.8 + Math.random() * 0.5), lz = def.bow * (0.7 + Math.random() * 0.24), out = s * (1.5 + Math.random() * 4) * hit;
      const x = pose.x + cos * lx + sin * lz, z = pose.z - sin * lx + cos * lz;
      spray.drop(x, sea.height(x, z) + 0.1, z, cos * out + sin * T[S.speed] * 0.5, (2.5 + Math.random() * 5) * Math.min(1.2, hit + 0.3), -sin * out + cos * T[S.speed] * 0.5, 0.6 + Math.random() * 0.9);
    }
  }
}

/** The room the camera is kept in below deck. Its walls glide when you walk into the next room, so the view never jumps. */
const room = { z0: 0, z1: 0, top: 0, live: false };
const cam: Vec3 = { x: 0, y: 0, z: 0 }, behind = new THREE.Vector3();
let reach = 4.4, dipped = 0, sunk = 0, chase = 0, close = false;
/** Third-person camera inside the hold or cabin: as far back as fits, slid along the walls instead of squashed into your head. */
function indoors(def: ShipDef, e: Vec3, back: Vec3, dt: number): void {
  const h = def.hold, c = def.cabin, aft = !def.house && e.z < c.z, k = room.live ? 1 - Math.exp(-dt * 7) : 1;
  if (inHouse(def, e.y - 1.5, e.z)) {
    // The room under the quarterdeck.
    const R = captainsRoom(def); room.live = false;
    room.z0 = R.z0 + 0.3; room.z1 = R.z1 - 0.35; room.top = R.ceiling - 0.2;
    cam.z = clamp(e.z + back.z * 3, room.z0, room.z1);
    cam.y = clamp(e.y + back.y * 3 + 0.1, R.floor + 0.3, room.top);
    const lim = Math.max(0, roomHalfWidth(def, cam.z, cam.y) - 0.3);
    cam.x = clamp(e.x + back.x * 3, -lim, lim);
    return;
  }
  room.live = true;
  room.z0 += ((aft || def.house ? h.z0 + 0.3 : c.z + 0.2) - room.z0) * k;
  room.z1 += ((aft ? c.z - 0.2 : h.z1 - 0.3) - room.z1) * k;
  cam.z = clamp(e.z + back.z * 3, room.z0, room.z1);
  cam.x = e.x + back.x * 3;
  const open = overOpening(def, cam.x, cam.z, -0.1) && overOpening(def, e.x, e.z, 0.6);
  room.top += ((open ? Math.max(e.y + 0.6, def.deck) : holdCeiling(def, cam.z) - 0.16) - room.top) * k;
  cam.y = clamp(e.y + back.y * 3 + 0.1, h.floor + 0.3, Math.min(room.top, open ? 99 : holdCeiling(def, cam.z) - 0.12));
  // The stairs fill the middle of the hold under the hatch, so ride up over them, and stop short of the top.
  const o = h.open;
  if (Math.abs(cam.x) < o.x + 0.3 && cam.z > o.z0 - 0.2) {
    cam.z = Math.min(cam.z, Math.max(lerp(o.z0, o.z1, 0.5), Math.min(e.z, o.z1)));
    cam.y = Math.max(cam.y, lerp(h.floor, def.deck, clamp((cam.z - o.z0) / (o.z1 - o.z0), 0, 1)) + 0.3);
  }
  const lim = Math.max(0, holdHalfWidth(def, cam.z, cam.y) - 0.3);
  cam.x = clamp(cam.x, -lim, lim);
}
/** The view from behind a gun, with everything that would hang in the way cleared. */
function aimView(gun: number, dt: number): void {
  const her = fight.under(net!), on = her ? RAIDER : def, c = on.cannons[gun];
  gunView.update(c, on, her?.pose ?? pose, controls, camera, fight.shake * sway * 0.03, dt);
  $('dot').hidden = gunView.ring;
  const settled = gunView.settled > 0.25;
  ship.furlFor(settled && !her);
  for (const f of fight.foes) { f.ship.furlFor(settled && f === her); f.ship.fade(f === her && c ? gun : -1, dt); }
  // A mortar is out of the picture, below. A cannon is right in front of you, so it fades.
  ship.fade(!her && c && c.kind !== 'mortar' ? gun : -1, dt);
}
function placeCamera(dt: number): void {
  const n = net!, m = memory[n.slot], deck = deckPose(n.self.frame), aboard = deck !== undefined, on = onFoe(n.self.frame) ? RAIDER : def, home = deck ?? pose;
  worldToShip(home, m.feet.x, m.feet.y, m.feet.z, local);
  if (fixedCamera) {
    const c = fixedCamera, on = c.foe ? fight.foes[0].pose : pose;
    if (c.ship) { shipToWorld(on, c.from.x, c.from.y, c.from.z, a); camera.position.set(a.x, a.y, a.z); shipToWorld(on, c.to.x, c.to.y, c.to.z, a); look.set(a.x, a.y, a.z); }
    else { camera.position.set(c.from.x, c.from.y, c.from.z); look.set(c.to.x, c.to.y, c.to.z); }
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    return;
  }
  if (staged()) return sunset.look(camera, def, pose, sea);
  if (notYet()) {
    // Warm the harbour view while the title covers the game.
    const g = pose.heading - 2.2 + Math.sin(performance.now() * 0.00006) * 0.35, long = def.bow - def.stern, r = long * 0.78 + 8;
    camera.position.set(pose.x + Math.sin(g) * r, 0, pose.z + Math.cos(g) * r);
    camera.position.y = Math.max(2 + long * 0.14, sea.height(camera.position.x, camera.position.z) + 2.5);
    camera.lookAt(pose.x + Math.cos(g) * -r / 2.3, pose.y + def.mast.top * 0.36, pose.z + Math.sin(g) * r / 2.3);
    return;
  }
  if (lying) {
    lieWay = lookOn(m.feet, guards.hulks, lieWay, lieAt, lieCut);
    look.set(m.feet.x, m.feet.y + 0.5, m.feet.z);
    let near = 9; for (const h of guards.hulks) { const far = Math.hypot(h.x - m.feet.x, h.z - m.feet.z); if (far < near) { near = far; a.x = h.x; a.y = h.y + 1.4; a.z = h.z; } }
    if (near < 9) look.lerp(behind.set(a.x, a.y, a.z), 0.4 * (1 - near / 9));
    const k = lieCut ? 1 : 1 - Math.exp(-dt * 3); lieCut = false;
    camera.position.lerp(lieAt, k); lieLook.lerp(look, k); outOf(camera.position, guards.hulks);
    camera.up.set(0, 1, 0); camera.lookAt(lieLook); low = 1;
    return;
  }
  // Your feet always ride the ship. The setting decides how much of its tilt your view follows.
  qFrame.identity();
  // Riding our own ship down, it follows less and less: the deck tilts under you, and the horizon does not go with it.
  const lean = sway * (1 - glass.up) * (foundering.aboard ? 1 - foundering.sink * 0.45 : 1);
  if (deck) qFrame.setFromEuler(euler.set(deck.pitch * lean, deck.heading, deck.roll * lean));
  qLook.setFromEuler(euler.set(controls.pitch, controls.yaw + Math.PI, 0));
  camera.quaternion.copy(qFrame).multiply(qLook);
  eye.copy(m.feet);
  // Stand a little taller at the wheel, to see over it.
  tall += ((n.self.station === STATION.HELM ? 0.16 : 0) - tall) * (1 - Math.exp(-dt * 6));
  const at = n.self.station;
  low += ((at === STATION.DOWN ? 1 : 0) - low) * (1 - Math.exp(-dt * 7));
  eye.y += PLAYER.height - 0.16 + tall - low * 1.05;
  // Guns and hits shake the view, as much as the sway setting allows.
  const jolt = fight.shake * sway * 0.05, beat = performance.now() * 0.001;
  if (jolt > 1e-4) camera.quaternion.multiply(qLook.setFromEuler(euler.set(jolt * (0.6 + Math.sin(beat * 71)), jolt * Math.sin(beat * 53) * 0.7, jolt * Math.sin(beat * 61) * 0.8)));
  const her = fight.under(n), speed = n.timeline.now[her ? S.fspeed + her.o : S.speed], fov = glass.lens(baseFov + clamp(speed, 0, 11) * 0.45);
  if (Math.abs(camera.fov - fov) > 0.02) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * (camera.fov < baseFov - 3 || glass.up > 0 ? 14 : 3))); camera.updateProjectionMatrix(); }
  if (first) { camera.position.copy(eye); chase = sunk = 0; close = false; }
  else {
    const helm = n.self.station === STATION.HELM, below = aboard && ((inHouse(on, local.y, local.z) && Math.abs(local.x) < hullHalfWidth(on, local.z)) || (local.y < on.deck - 0.5 && !(local.y + 1.5 > on.deck + 0.2 && overOpening(on, local.x, local.z, 0.1))));
    chase += ((helm ? 1 : 0) - chase) * (1 - Math.exp(-dt * 3));
    if (chase < 0.002) chase = 0;
    // At the wheel the camera draws back to show the whole ship, riding high enough to see over the sail.
    if (chase > 0) { shipToWorld(home, 0, on.sail.yard + 0.5, on.mast.z, a); eye.lerp(look.set(a.x, a.y, a.z), chase); }
    dir.set(0.1 * (1 - chase) + sunk * 0.18, 0.09, 1).applyQuaternion(camera.quaternion).normalize();
    worldToShip(home, eye.x, eye.y, eye.z, a);
    const ex = a.x, ey = a.y, ez = a.z, long = (on.bow - on.stern) * 1.15;
    worldToShip(home, eye.x + dir.x, eye.y + dir.y, eye.z + dir.z, a);
    a.x -= ex; a.y -= ey; a.z -= ez;
    let far = 4.4;
    // Pull in rather than pass through the deck or the ship's side.
    if (!below && chase === 0) for (let d = 0.3; d <= 4.4; d += 0.15) {
      const x = ex + a.x * d, y = ey + a.y * d, z = ez + a.z * d;
      if (aboard && Math.abs(x) < hullHalfWidth(on, z) && y > on.keel && y < deckHeight(on, z) + 0.25) { far = Math.max(0.3, d - 0.15); break; }
    }
    if (n.self.frame === FRAME.LAND) for (let d = 0.6; d <= 4.4; d += 0.2) {
      const x = eye.x + dir.x * d, z = eye.z + dir.z * d;
      if (eye.y + dir.y * d < landFloor(x, z, eye.y) + 0.3 || walledAt(x, eye.y + dir.y * d, z, 0.12)) { far = Math.max(0.5, d - 0.2); break; }
    }
    // In at once, out gently.
    reach = Math.min(far, reach + (far - reach) * (1 - Math.exp(-dt * 6)));
    camera.position.copy(eye).addScaledVector(dir, lerp(reach, long, chase));
    if (!aboard) camera.position.y = Math.max(camera.position.y, seaBed(camera.position.x, camera.position.z) + 0.35);
    // A diver's camera goes under with them, and one on the surface stays out of it, with no hovering in between.
    if (n.self.frame === FRAME.WATER || foundering.aboard) {
      const top = sea.height(camera.position.x, camera.position.z), head = eye.y - sea.height(eye.x, eye.z), y = camera.position.y;
      dipped = clamp(dipped + (head < -0.15 ? dt : -dt) * 5, 0, 1);
      camera.position.y = lerp(Math.max(y, top + 0.3), Math.min(y, top - 0.3), dipped);
    } else dipped = 0;
    if ((aboard && !foundering.aboard) || (n.self.frame !== FRAME.WATER && camera.position.y > 0)) camera.position.y = Math.max(camera.position.y, sea.height(camera.position.x, camera.position.z) + 0.35);
    sunk = clamp(sunk + (below ? dt : -dt) * 5, 0, 1);
    if (sunk > 0) {
      indoors(on, { x: ex, y: ey, z: ez }, a, dt);
      shipToWorld(home, cam.x, cam.y, cam.z, a);
      camera.position.lerp(behind.set(a.x, a.y, a.z), sunk * sunk * (3 - 2 * sunk));
    } else room.live = false;
    // Backed right up against a wall: hide your own head rather than look through it.
    close = camera.position.distanceTo(eye) < 0.8;
  }
  aimView(at - STATION.CANNON, dt);
}

/** The first time on deck you come down to it from outside. Not below, in the water or ashore, where there is no open way in, nor for whoever asks for less movement. */
function descend(dt: number): void {
  const n = net!, feet = memory[n.slot].feet;
  if (arriving) {
    arriving = false;
    worldToShip(pose, feet.x, feet.y, feet.z, local);
    const open = onShip(n.self.frame) && local.y > deckHeight(def, local.z) - 0.5 && !inHouse(def, local.y, local.z);
    if (open && !calm.matches && !fixedCamera && !lying && !foundering.aboard && n.self.station === STATION.NONE) descent.begin(camera, def, pose);
  }
  descent.place(camera, def, pose, dt);
  $('hud').classList.toggle('arriving', descent.on);
}
// Any key cuts it short, and does what it always does. A click only cuts it short: nobody means to fire at what they cannot aim at yet.
addEventListener('keydown', () => descent.hurry(), true);
addEventListener('mousedown', (e) => { if (descent.on) { descent.hurry(); e.stopImmediatePropagation(); } }, true);
/** What was on the screen until now, fading over what comes next: the evening, or the dark of the choosing screen. */
function dissolve(evening: boolean): void {
  const veil = document.createElement('canvas'), x = veil.getContext('2d')!;
  veil.className = 'veil'; veil.width = evening ? canvas.width : 1; veil.height = evening ? canvas.height : 1;
  // The picture is wiped once it has been shown, so it is drawn again to be copied.
  if (evening) { renderer.render(scene, camera); x.drawImage(canvas, 0, 0); } else { x.fillStyle = '#0b0d13'; x.fillRect(0, 0, 1, 1); }
  veil.onanimationend = () => veil.remove();
  canvas.after(veil);
}

// --- Menu, settings and start-up ---

const status = $('status'), board = $<HTMLButtonElement>('board'), pause = $('pause'), hint = $('pause-hint');
function setMode(to: typeof mode): void {
  if (to === mode) return;
  if (to === 'playing' && arriving) dissolve(mode === 'title');
  if (to !== 'playing') descent.stop();
  mode = to;
  const on = to === 'playing';
  controls.active = on;
  if (on) feel.deck();
  if (!on) { controls.release(); lent = false; chart.show(false); }
  $('menu').hidden = to !== 'title';
  if (to === 'choosing') chooser.open(net!); else chooser.close();
  $('hud').hidden = !on;
  pause.hidden = to !== 'paused';
  hint.textContent = '';
  if (to === 'paused') {
    page('settings');
    // The panel itself, so no button wears a ring until Tab is pressed.
    pause.focus();
    const n = net?.crewSize ?? 1;
    $('pause-crew').textContent = `${def.name}, ${n === 1 ? 'sailing alone' : `crew of ${n}`}`;
  }
}
/** When the browser last let go of the mouse because of an Esc press. */
let pausedAt = -1e9;
/** We gave the mouse back on purpose because Cmd was pressed. */
let lent = false, lentAt = 0, moved = 0;
/** Where sponsors would stand is drawn only when asked for. */
pause.classList.toggle('sponsors', params.get('ads') === '1');
heroKeys($('hero-keys')); pairKeys($('pair-keys'));
/** What the panel shows: settings or controls. */
function page(name: string): void {
  for (const p of pause.querySelectorAll<HTMLElement>('[data-page]')) p.hidden = p.dataset.page !== name;
  for (const b of pause.querySelectorAll<HTMLElement>('[data-go]')) b.setAttribute('aria-current', String(b.dataset.go === name));
}
for (const b of pause.querySelectorAll<HTMLElement>('[data-go]')) b.onclick = () => page(b.dataset.go!);

/** The flag maker. It can be opened from any page: `flagMaker.show()`. */
const flagMaker = new FlagMaker({ flying: () => net?.flag ?? '', commands: () => net?.captain ?? false, hoist: (text) => net?.hoist(text), closed: (flown) => { if (flown) hint.textContent = 'Your flag is going up'; if (flown && chooser.opened) chooser.show('ships'); } });
$('make-flag').onclick = () => flagMaker.show();
// It is one of the choices before a voyage too, and once it is made, the ships there are seen flying it.
chooser.tabs.append(Object.assign(document.createElement('button'), { textContent: 'Flag', onclick: () => flagMaker.show() }));

/** Without a captured mouse you could not look around, so play starts once we have it. */
async function grabMouse(say: HTMLElement): Promise<void> {
  if (loose) return setMode('playing');
  // Browsers refuse for about a second after Esc, so keep asking for a moment.
  for (let i = 0; i < 6; i++) {
    try { await canvas.requestPointerLock(); return; }
    catch { say.textContent = 'One moment'; await new Promise((r) => setTimeout(r, 350)); }
  }
  say.textContent = 'Your browser is still holding the mouse. Click again.';
}
// A test goes straight on deck, and so does whoever comes back to a place they already had.
const straight = (): boolean => (testing && params.get('choose') !== '1') || !!net?.returned;
board.onclick = () => { if (straight()) void grabMouse(status); else setMode('choosing'); };
chooser.onPick = (hero) => { if (warm.shown) audio.voices?.greet(hero); };
chooser.onReady = () => void grabMouse(status);
$('crewing').onclick = () => setMode('choosing');
$('resume').onclick = () => grabMouse(hint);
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { lent = false; setMode('playing'); }
  else if (mode === 'playing' && lent) return;
  // Esc folds the map up. The browser has let go of the mouse for it, so the next click takes it back.
  else if (mode === 'playing' && chart.open) { chart.show(false); lent = true; }
  else if (mode === 'playing') { setMode('paused'); pausedAt = performance.now(); }
  grab.hidden = !!document.pointerLockElement;
});
/**
 * Esc closes the panel too, but browsers will not hand the mouse back on an Esc press.
 * So play carries on, and the next click or key captures it.
 */
const grab = $('grab');
const regrab = (e: Event): void => {
  if (loose || mode !== 'playing' || document.pointerLockElement || (e as KeyboardEvent).code === 'Escape' || (e as KeyboardEvent).metaKey) return;
  // Lent for a screenshot: only a click takes it back, so keys can still be used.
  if (lent && e.type !== 'mousedown') return;
  Promise.resolve(canvas.requestPointerLock()).catch(() => {});
};
addEventListener('keydown', regrab);
addEventListener('mousedown', regrab);
/**
 * While we hold the mouse, the Mac's Cmd+Shift+4 crosshair cannot move. So Cmd lends it back without stopping play.
 * The reminder to click waits until the mouse moves over the page again, which keeps it out of the picture.
 */
controls.onCommand = () => {
  held = -1;
  if (!document.pointerLockElement || mode !== 'playing') return;
  lent = true;
  lentAt = performance.now();
  moved = 0;
  document.exitPointerLock();
};
addEventListener('mousemove', (e) => {
  // Letting go makes the browser report a small movement of its own, so wait a moment and for a real one.
  if (!lent || !grab.hidden || e.metaKey || document.pointerLockElement || performance.now() - lentAt < 800) return;
  moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  if (moved > 60) grab.hidden = false;
});
// Browsers only let sound start from a click or a key.
for (const e of ['mousedown', 'keydown']) addEventListener(e, () => { if (!document.hidden) audio.wake(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) feel.hidden(); });
$('exit').onclick = async () => {
  await net?.leave().catch(() => {});
  const u = new URL(location.href);
  u.searchParams.delete('room');
  location.assign(u.href);
};
declare const __LAN__: string;
function inviteLink(): string {
  const u = new URL(location.href);
  if (__LAN__ && /^(localhost|127\.)/.test(u.hostname)) u.hostname = __LAN__;
  for (const k of ['test', 'dpr', 'view', 'storm', 'seed', 'hour']) u.searchParams.delete(k);
  return u.href;
}
for (const b of document.querySelectorAll<HTMLElement>('.invite')) b.onclick = async () => {
  try { await navigator.clipboard.writeText(inviteLink()); b.textContent = 'Link copied'; }
  catch { b.textContent = 'Copy the address bar instead'; }
  setTimeout(() => { b.textContent = b.dataset.label!; }, 2500);
};
for (const b of document.querySelectorAll<HTMLElement>('.code')) b.onclick = async () => {
  const says = b.querySelector('span')!;
  try { await navigator.clipboard.writeText(net!.room.roomId); says.textContent = 'Copied'; }
  catch { says.textContent = 'Read it out'; }
  setTimeout(() => { says.textContent = 'Copy'; }, 2500);
};
/** The four places on the title screen: yours, then your friends by name. A place burns once somebody has it. */
function berths(on: Net): void {
  const friends = [0, 1, 2, 3].filter((i) => i !== on.slot && !on.isBot(i)).map((i) => on.nameOf(i)).filter(Boolean);
  document.querySelectorAll('#berths li').forEach((li, i) => {
    if (!i) return;
    li.classList.toggle('lit', i <= friends.length);
    li.textContent = friends[i - 1] ?? '';
  });
}
/** Why a friend cannot come aboard, with the code they gave. */
const NO_SHIP: Record<Exclude<Afloat, 'here'>, (code: string) => string> = {
  full: (c) => `Every place on ship ${c} is taken. Four is a full crew.`,
  gone: (c) => `The voyage of ship ${c} is over. Ask your friends for their new code.`,
  none: (c) => `No ship has the code ${c}. Check each letter.`,
};
const joining = $('joining');
joining.onclick = () => { joining.hidden = true; join.hidden = false; joinCode.focus(); };
const join = $<HTMLFormElement>('join'), joinCode = $<HTMLInputElement>('join-code'), joinSay = $('join-say');
joinCode.oninput = () => { joinSay.textContent = ''; };
// Left empty, it folds up again.
join.addEventListener('focusout', (e) => { if (!joinCode.value && !join.contains(e.relatedTarget as Node | null)) { join.hidden = true; joining.hidden = false; joinSay.textContent = ''; } });
join.onsubmit = async (e) => {
  e.preventDefault();
  const code = readCode(joinCode.value);
  if (!code) { joinSay.textContent = joinCode.value.trim() ? 'A code is five letters, like KBMTX. A whole invite link works too.' : 'Type the code your friend sees on their screen.'; joinCode.focus(); return; }
  joinCode.value = code;
  if (code === net?.room.roomId) { joinSay.textContent = 'That is your own ship. Give this code to a friend.'; return; }
  joinSay.textContent = 'Looking for her…';
  const is = await Net.ask(code, num('port')).catch(() => undefined);
  if (is !== 'here') { joinSay.textContent = is ? NO_SHIP[is](code) : 'The server does not answer. Try again in a moment.'; joinCode.select(); return; }
  joinSay.textContent = `Going to ship ${code}…`;
  await net?.leave().catch(() => {});
  const u = new URL(location.href);
  u.searchParams.set('room', code);
  location.assign(u.href);
};
const saved = (k: string, or: string) => { try { return localStorage.getItem(`dm-${k}`) ?? or; } catch { return or; } };
const save = (k: string, v: string) => { try { localStorage.setItem(`dm-${k}`, v); } catch { /* Private windows may refuse. */ } };
const DEFAULTS: Record<string, string> = { motion: '0.5', picture: '1', sens: '1', fov: '74', volume: '0.8', music: '0.5', effects: '1', voices: '1', invert: '0', hints: '1' };
/** Which sounds each slider moves. */
const LOUD: Record<string, Group> = { volume: 'all', music: 'music', effects: 'effects', voices: 'voices' };
const form = pause.querySelector<HTMLFormElement>('form')!;
const field = (k: string) => form.elements.namedItem(k) as HTMLInputElement | RadioNodeList;
function apply(k: string, v: string): void {
  if (k === 'motion') sway = Number(v);
  else if (k === 'picture') { if (picture !== Number(v)) { picture = Number(v); resize(); } }
  else if (k === 'sens') controls.sensitivity = Number(v);
  else if (k === 'fov') { baseFov = Number(v); if (!notYet()) { camera.fov = baseFov; camera.updateProjectionMatrix(); } }
  else if (k in LOUD) audio.volume(LOUD[k], Number(v) ** 2);
  else if (k === 'invert') controls.invert = v === '1';
  else if (k === 'hints') $('keys').hidden = v !== '1';
  const f = field(k);
  if (f instanceof HTMLInputElement && f.type === 'range') f.nextElementSibling!.textContent = k === 'fov' ? `${v}°` : k in LOUD ? `${Math.round(Number(v) * 100)}%` : Number(v).toFixed(1);
}
function show(k: string, v: string): void {
  const f = field(k);
  if (f instanceof HTMLInputElement && f.type === 'checkbox') f.checked = v === '1'; else f.value = v;
  apply(k, v);
}
for (const k of Object.keys(DEFAULTS)) show(k, saved(k, DEFAULTS[k]));
form.oninput = (e) => {
  const f = e.target as HTMLInputElement, v = f.type === 'checkbox' ? (f.checked ? '1' : '0') : f.value;
  apply(f.name, v);
  save(f.name, v);
};
form.onreset = (e) => { e.preventDefault(); for (const k of Object.keys(DEFAULTS)) { show(k, DEFAULTS[k]); save(k, DEFAULTS[k]); } };
form.onsubmit = (e) => e.preventDefault();

/** Tap T at something lying about to have it brought aboard, at an enemy to mark her for the guns, or anywhere else to have Bo sail the way you are looking. Hold it and he stops the ship. */
/** Seconds T has been held, by the frames drawn meanwhile, or -1. A page that stalls during a tap is not a long press. */
let held = -1;
function order(stop: boolean): void {
  if (held < 0 || !net || mode !== 'playing') return;
  held = -1;
  // Something lying about, close by, comes before a ship behind it.
  if (!stop && point.press(net)) return;
  // A press a moment too long must not stop the ship when somebody means "at her".
  if (marked.press(net, fight, camera, env.sight, glass.zoom, audio)) return;
  net.order(stop ? 'stop' : wrapAngle(controls.yaw + (deckPose(net.self.frame)?.heading ?? 0)));
}
addEventListener('keyup', (e) => { if (e.code === 'KeyT') order(false); });
addEventListener('blur', () => { held = -1; });
let stormy = (num('storm') ?? 0) > 0.5;
controls.onKey = (code) => {
  if (mode === 'choosing') return;
  if (code === 'F3' || code === 'Backquote') stats.toggle();
  // The same Esc that opened the panel must not close it again.
  if (mode === 'paused' && code === 'Escape') {
    if (performance.now() - pausedAt > 200) { setMode('playing'); grab.hidden = loose; }
    return;
  }
  if (mode !== 'playing') return;
  if (code === 'KeyM') return orders.shown ? undefined : chart.show(!chart.open);
  if (chart.open) { if (code === 'Escape') return chart.show(false); if (code === 'KeyE' || code === 'KeyT') chart.show(false); }
  if (stall.key(code, reachable.act)) return;
  // With the mouse captured the browser takes Esc itself, and the lock change above opens the panel.
  if (code === 'Escape') return setMode('paused');
  if (code === 'KeyV') first = !first;
  if (code === 'KeyE') orders.press(() => controls.yaw + (deckPose(net!.self.frame)?.heading ?? 0), feetOf);
  if (code === 'KeyT') held = 0;
  if (code === 'KeyB') { stormy = !stormy; net?.weather(stormy ? 1 : 0); }
};
if (testing) stats.toggle();

/** Once the sea can be drawn, the flag over it burns away, and the menu comes out from behind it. */
function lift(): void {
  const menu = $('menu'), flag = $('black-flag');
  if (!staged()) { flag.remove(); menu.classList.remove('waiting'); return; }
  void burn(flag, () => menu.classList.remove('waiting'));
}
async function start(): Promise<void> {
  const began = performance.now();
  void audio.ready();
  // Most shaders are known already. The browser builds them by itself while we join and put the ship together.
  warm.ask();
  const link = params.get('room'), roomId = link && (readCode(link) ?? link);
  let note = '';
  const choice = lastChoice();
  if (num('ship') !== undefined) delete choice.level;
  // A crew's first ship is the smallest.
  else choice.level ??= SLOOP.level;
  const options = { port: num('port'), seed: num('seed'), storm: num('storm'), level: num('ship'), foe: num('foe'), hour: num('hour'), mates: num('mates'), drawn: num('drawn'), ...(testing ? { tempest: num('tempest') } : {}), start: num('start'), t: num('clock'), hero: num('hero'), flag: savedFlag(), ...(testing && params.get('choose') !== '1' ? {} : choice) };
  const before = status.textContent;
  const { net: joined, fresh } = await joinFor(roomId, (id) => Net.join({ roomId: id, ...options }), (what) => { status.textContent = what; });
  status.textContent = before;
  if (fresh) {
    const is = await Net.ask(roomId!, options.port).catch(() => undefined);
    note = `${is && is !== 'here' && readCode(roomId!) ? NO_SHIP[is](roomId!) : 'That voyage is over or full.'} Here is a ship of your own. `;
  }
  mark('joined');
  params.set('room', joined.room.roomId);
  history.replaceState(null, '', `?${params}`);
  for (const b of document.querySelectorAll('.code b')) b.textContent = joined.room.roomId;
  joined.onHold = (waiting) => { $('cut-off').hidden = !waiting; };
  joined.onLost = () => {
    $('cut-off').hidden = true;
    document.exitPointerLock?.();
    document.getElementById('black-flag')?.remove(); $('menu').classList.remove('waiting');
    setMode('title');
    status.className = '';
    status.textContent = 'Lost the connection to the ship. Reload the page to sail again.';
    board.disabled = true;
  };
  joined.timeline.update(performance.now() / 1000);
  launch(joined.ship, joined.slot);
  joined.onRefit = () => { stale = true; };
  joined.onBattle = (type, m) => { if (type === 'rock' || type === 'news') volcano.receive(type, m); if (type === 'bolt' || type === 'news') weather.receive(type, m); if (type === 'broke') { tornado.receive(m, camera.position, fight.fx, audio); fight.prize(loot.rain(m, joined.voyage.loot)); return; } if (type !== 'rock' && type !== 'bolt') told(type, m); };
  const told = (type: string, m: any): void => type === 'spied' ? glass.receive(m) : type === 'felled' ? (m.slot === joined.slot ? hud.fell(felledBy(m.act, m.kind)) : undefined) : type === 'say' ? orders.hear(m) : (type === 'refused' ? stall.refused(m.ware, m.no) : (type === 'shot' || type === 'cut' || type === 'met' ? weapons : fight).receive(type, m));
  fight.onBought = (m) => { stall.bought(m.ware); if (m.ware === WARE.SHIP) save('fleet', String((lastChoice().fleet ?? 0) | 1 << FOR_SALE)); };
  fight.onNews = (m) => { if (m.id === 'foe-sighted') lookout.sighted(pose, m.to ?? 0, m.n ?? 1); else if (m.id === 'tornado-seen') lookout.call('tornado', m.x ?? 0, m.z ?? 0); else chatter.news(m.id, joined, feetOf, audio.voices); };
  fight.onSold = () => loot.burst(TRADER_AT.x + Math.sin(TRADER_AT.yaw) * 0.9, trader.group.position.y + 1.1, TRADER_AT.z + Math.cos(TRADER_AT.yaw) * 0.9);
  mark('ship');
  // Start warming the ship and sea first.
  wake.ask(renderer); warm.ask(ocean.mesh); warm.ask(ship.group); warm.ask(sky);
  await kitReady;
  mark('islands');
  net = joined;
  joined.adrift = adrift;
  guards.join(joined); orders.join(joined); sharks.join(joined);

  env.follow(shipAt);
  // Our hands are dressed first, so that they are warm too.
  weapons.view.dress(lookOf(joined.self.hero));
  // Warm the rest of the game behind the flag before enabling play.
  warm.ask();
  mark('built');
  joined.timeline.resync();
  last = performance.now();
  requestAnimationFrame(frame);
  // Whoever has a pirate to choose can do so while the rest is made ready, and goes on deck when it is.
  chooser.wait(true);
  await Promise.all([chooser.made, straight() ? warm.all : warm.big]);
  const waiting = [0, 1, 2, 3].filter((i) => i !== joined.slot && !joined.isBot(i)).map((i) => joined.nameOf(i)).filter(Boolean);
  status.classList.toggle('plain', !note && !waiting.length);
  status.textContent = note + (waiting.length ? `${new Intl.ListFormat('en').format(waiting)} ${waiting.length > 1 ? 'are' : 'is'} aboard already. Meet them on deck.` : 'Sail solo or invite up to three friends.');
  board.disabled = false;
  $('extras').hidden = false;
  berths(joined);
  setInterval(() => { if (!$('menu').hidden) berths(joined); }, 1000);
  mark('open');
  lift();
  await warm.all;
  mark('drawn');
  joined.timeline.resync();
  chooser.wait(false);
  loadMs = performance.now() - began;
}
let loadMs = 0;
start().catch((e) => {
  console.error(e);
  status.className = '';
  status.textContent = 'Something broke while making the ship ready. Reload the page to try again.';
});

if (testing) {
  Object.assign(window, {
    __dm: {
      ready: () => loadMs > 0 && !board.disabled,
      net: () => net, draw: () => renderer.render(scene, camera), constellations, parts: () => ({ sky, stars: constellations.mesh, ocean: ocean.mesh, ship: ship.group, enemy: fight.foes[0].ship.group, enemy2: fight.foes[1].ship.group, effects: fight.fx.group, islands: islands.group, loot: loot.group, rocks: rocks.group, below: depths.group, guards: guards.group }), env, pace: () => ({ sharp: pace.sharp, shadows: pace.shadows }), def: () => def, stats, controls, renderer, fight: () => fight, weapons: () => weapons, hud, sea, pose, memory, handy: () => reachable,
      invite: inviteLink, weather, volcano, crew, abilities, guards, sharks, depths, names, flagMaker, lookout, ship: () => ship,
      audio,
      loadMs: () => loadMs,
      board: () => setMode('playing'), pause: () => setMode('paused'), choose: () => setMode('choosing'),
      glass: () => glass, chart, camera,
      thirdPerson: (on: boolean) => { first = !on; },
      sway: (v: number) => { sway = v; },
      cam: (c: typeof fixedCamera) => { fixedCamera = c; },
      self: () => ({ ...net!.self, x: net!.value('x'), y: net!.value('y'), z: net!.value('z') }),
    },
  });
}
