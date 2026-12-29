import * as THREE from 'three';
import {
  FRAME, MAX_CREW, PLAYER, SHIP, STATION, Sea, clamp, deckHeight, hullHalfWidth, sailEfficiency, shipPose, shipToWorld, worldToShip, wrapAngle,
  type Pose, type Vec3,
} from '@dreadmates/shared';
import { Controls } from './controls.ts';
import { Hud } from './hud.ts';
import { Net } from './net.ts';
import { Stats } from './stats.ts';
import { C, S } from './timeline.ts';
import { CrewMesh, type CrewView } from './scene/crew.ts';
import { Env, createSky } from './scene/env.ts';
import { Ocean } from './scene/ocean.ts';
import { createRocks } from './scene/rocks.ts';
import { ShipMesh, type ShipPose } from './scene/shipmesh.ts';
import { Spray } from './scene/spray.ts';
import { Wake } from './scene/wake.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const num = (k: string): number | undefined => { const v = params.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
const testing = params.get('test') === '1';

const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, 1, 0.08, 4000);
const env = new Env(scene);
const wake = new Wake(env);
const ocean = new Ocean(env, wake);
const ship = new ShipMesh(env);
const spray = new Spray(env);
const crew = Array.from({ length: MAX_CREW }, (_, i) => new CrewMesh(i));
ship.group.matrixAutoUpdate = false;
const sky = createSky(env);
scene.add(sky, ocean.mesh, ship.group, createRocks(), spray.group, ...crew.map((c) => c.group));

/** Sharp on small screens, but never more than about 3.7 million pixels. */
const MAX_PIXELS = 3.7e6;
function resize(): void {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(num('dpr') ?? Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (w * h))));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const controls = new Controls();
const hud = new Hud();
const stats = new Stats();
const sea = new Sea();
const pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
const rig: ShipPose = { wheel: 0, sail: 0, trim: 0, anchor: 1, fill: 0.5 };
const view: CrewView = { frame: 0, speed: 0, forward: 1, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0 };

/** What each crew member needs remembered between frames: last drawn place, and the glide after changing frame. */
const memory = Array.from({ length: MAX_CREW }, () => ({ seen: false, frame: 0, feet: new THREE.Vector3(), glide: new THREE.Vector3() }));

let net: Net | undefined;
let playing = false;
let first = !testing || params.get('view') !== '3';
let turn = 0, lastHeading = 0, sway = 0.5, bowWas = 0, tall = 0, under = false;
let fixedCamera: { from: Vec3; to: Vec3; ship: boolean } | undefined;
let last = performance.now();

const a: Vec3 = { x: 0, y: 0, z: 0 }, local: Vec3 = { x: 0, y: 0, z: 0 };
const eye = new THREE.Vector3(), dir = new THREE.Vector3(), feet = new THREE.Vector3(), look = new THREE.Vector3();
const qFrame = new THREE.Quaternion(), qLook = new THREE.Quaternion(), qShip = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
const one = new THREE.Vector3(1, 1, 1), shipAt = new THREE.Vector3();

function frame(now: number): void {
  requestAnimationFrame(frame);
  const raw = now - last;
  last = now;
  if (!net || raw <= 0) return;
  const start = performance.now();
  const dt = Math.min(raw / 1000, 0.1);
  if (raw > 150) net.timeline.resync();
  net.update(now, dt, controls.fill);

  const T = net.timeline.now, t = T[S.t], storm = T[S.storm];
  sea.set(t, storm);
  env.update(t, storm);
  const swing = wrapAngle(T[S.heading] - lastHeading) / dt;
  lastHeading = T[S.heading];
  turn += (clamp(swing, -0.5, 0.5) - turn) * (1 - Math.exp(-dt * 5));
  shipPose({ x: T[S.x], z: T[S.z], heading: T[S.heading], speed: T[S.speed], flood: T[S.flood] }, turn, sea, pose);
  shipAt.set(pose.x, pose.y, pose.z);
  qShip.setFromEuler(euler.set(pose.pitch, pose.heading, pose.roll));
  ship.group.matrix.compose(shipAt, qShip, one);
  ship.group.matrixWorldNeedsUpdate = true;

  drawCrew(t, dt);
  drawRig(t, storm, dt);
  placeCamera(dt);

  const level = sea.height(camera.position.x, camera.position.z);
  const nowUnder = camera.position.y < level - 0.02;
  if (nowUnder !== under) { under = nowUnder; $('under').style.opacity = under ? '1' : '0'; }
  ocean.update(sea, camera.position, ship.group.matrix, storm, under);
  if (under) { env.fog.color.setHex(0x0b4a56); env.fog.density = 0.05; }
  // Distant lightning, timed by the shared clock so everyone sees the same flash.
  const beat = t % 11.3;
  env.u.uFlash.value = storm > 0.7 && beat < 0.5 ? Math.exp(-beat * 9) + (beat > 0.18 ? Math.exp(-(beat - 0.18) * 14) * 0.7 : 0) : 0;
  spray.update(dt, storm);
  env.follow(shipAt);

  renderer.info.reset();
  wake.render(renderer, camera.position.x, camera.position.z, dt);
  renderer.render(scene, camera);
  stats.calls = renderer.info.render.calls;
  stats.triangles = renderer.info.render.triangles;
  stats.frame(raw, performance.now() - start);
  stats.show(now, net, renderer.info, `${canvas.width}x${canvas.height}`);
}

function drawCrew(t: number, dt: number): void {
  const n = net!, T = n.timeline.now;
  for (let i = 0; i < MAX_CREW; i++) {
    const at = S.crew + i * C.size, m = memory[i], g = crew[i].group, mine = i === n.slot;
    g.visible = mine || T[at + C.on] === 1;
    if (!g.visible) { m.seen = false; continue; }
    const me = n.self;
    const f = mine ? me.frame : T[at + C.frame];
    const x = mine ? n.value('x') : T[at + C.x], y = mine ? n.value('y') : T[at + C.y], z = mine ? n.value('z') : T[at + C.z];
    const yaw = mine ? controls.yaw : T[at + C.yaw];
    if (f === FRAME.SHIP) { shipToWorld(pose, x, y, z, a); feet.set(a.x, a.y, a.z); }
    else feet.set(x, y + sea.height(x, z), z);
    if (!m.seen) { m.seen = true; m.frame = f; m.glide.set(0, 0, 0); }
    else if (m.frame !== f) {
      // Keep them where they were drawn, then ease to the new place. Long hauls just cut.
      m.glide.subVectors(m.feet, feet);
      if (m.glide.length() > 12) m.glide.set(0, 0, 0);
      m.frame = f;
      if (mine) controls.yaw = wrapAngle(controls.yaw + (f === FRAME.WATER ? pose.heading : -pose.heading));
      if (f === FRAME.WATER) spray.splash(feet.x, sea.height(feet.x, feet.z), feet.z, 4.5, 60);
    }
    m.glide.multiplyScalar(Math.exp(-dt * 9));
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
    // At a station the body faces the work while the head stays free.
    const face = view.station === STATION.NONE ? own : view.station === STATION.CLIMB_PORT ? -Math.PI / 2 : view.station === STATION.CLIMB_STARBOARD ? Math.PI / 2 : 0;
    qLook.setFromEuler(euler.set(0, face, 0));
    g.quaternion.copy(f === FRAME.SHIP ? qShip : qFrame.identity()).multiply(qLook);
    crew[i].animate(view, dt);
    crew[i].mesh.visible = !(mine && first && !fixedCamera && playing);
  }
}

function drawRig(t: number, storm: number, dt: number): void {
  const n = net!, T = n.timeline.now, me = n.self;
  // Your own hands move the wheel and sail at once; everyone else's arrive with the timeline.
  rig.wheel = me.station === STATION.HELM ? n.value('ctl') : T[S.wheel];
  rig.sail = me.station === STATION.SAIL ? n.value('ctl') : T[S.sail];
  rig.trim = me.station === STATION.SAIL ? n.value('ctl2') : T[S.trim];
  rig.anchor = me.station === STATION.CAPSTAN ? n.value('ctl') : T[S.anchor];
  const fill = 0.2 + sailEfficiency(T[S.heading], rig.trim, t) * 0.8;
  rig.fill += (fill - rig.fill) * (1 - Math.exp(-dt * 2.5));
  ship.update(rig, storm);
  wake.ship(pose.x, pose.z, pose.heading, T[S.speed], dt);

  // Spray when the bow drops into a wave.
  shipToWorld(pose, 0, 0.6, 11.2, a);
  const depth = sea.height(a.x, a.z) - a.y, rush = (depth - bowWas) / dt;
  bowWas = depth;
  const hit = clamp(rush * 0.35, 0, 1.4) * (depth > -0.4 ? 1 : 0) * clamp(0.25 + T[S.speed] * 0.12, 0, 1.4);
  if (hit > 0.12) {
    const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
    for (const s of [1, -1]) for (let i = 0; i < hit * 7; i++) {
      const lx = s * (hullHalfWidth(9.6) * 0.8 + Math.random() * 0.5), lz = 8.8 + Math.random() * 3, out = s * (1.5 + Math.random() * 4) * hit;
      const x = pose.x + cos * lx + sin * lz, z = pose.z - sin * lx + cos * lz;
      spray.drop(x, sea.height(x, z) + 0.1, z, cos * out + sin * T[S.speed] * 0.5, (2.5 + Math.random() * 5) * Math.min(1.2, hit + 0.3), -sin * out + cos * T[S.speed] * 0.5, 0.6 + Math.random() * 0.9);
    }
  }
}

function placeCamera(dt: number): void {
  const n = net!, m = memory[n.slot], onShip = n.self.frame === FRAME.SHIP;
  worldToShip(pose, m.feet.x, m.feet.y, m.feet.z, local);
  if (fixedCamera) {
    const c = fixedCamera;
    if (c.ship) { shipToWorld(pose, c.from.x, c.from.y, c.from.z, a); camera.position.set(a.x, a.y, a.z); shipToWorld(pose, c.to.x, c.to.y, c.to.z, a); look.set(a.x, a.y, a.z); }
    else { camera.position.set(c.from.x, c.from.y, c.from.z); look.set(c.to.x, c.to.y, c.to.z); }
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    return;
  }
  if (!playing) {
    // Slow drift round the ship behind the menu.
    const g = pose.heading + 2.5 + Math.sin(performance.now() * 0.00006) * 0.35, r = 27;
    camera.position.set(pose.x + Math.sin(g) * r, 0, pose.z + Math.cos(g) * r);
    camera.position.y = Math.max(5.5, sea.height(camera.position.x, camera.position.z) + 2.5);
    // Aim left of the ship, leaving room for the menu.
    camera.lookAt(pose.x + Math.cos(g) * -9, pose.y + 7, pose.z + Math.sin(g) * 9);
    return;
  }
  // Your feet always ride the ship. The setting decides how much of its tilt your view follows.
  qFrame.identity();
  if (onShip) qFrame.setFromEuler(euler.set(pose.pitch * sway, pose.heading, pose.roll * sway));
  qLook.setFromEuler(euler.set(controls.pitch, controls.yaw + Math.PI, 0));
  camera.quaternion.copy(qFrame).multiply(qLook);
  eye.copy(m.feet);
  // Stand a little taller at the wheel, to see over it.
  tall += ((n.self.station === STATION.HELM ? 0.16 : 0) - tall) * (1 - Math.exp(-dt * 6));
  eye.y += PLAYER.height - 0.16 + tall;
  const speed = n.timeline.now[S.speed], fov = 74 + clamp(speed, 0, 11) * 0.45;
  if (Math.abs(camera.fov - fov) > 0.02) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix(); }
  if (first) camera.position.copy(eye);
  else {
    dir.set(0.1, 0.09, 1).applyQuaternion(camera.quaternion).normalize();
    let far = 4.4;
    // Pull in rather than pass through the deck or cabin.
    for (let d = 0.4; d <= 4.4; d += 0.4) {
      worldToShip(pose, eye.x + dir.x * d, eye.y + dir.y * d, eye.z + dir.z * d, local);
      if (Math.abs(local.x) < hullHalfWidth(local.z) && local.y > SHIP.keel && local.y < deckHeight(local.z) + 0.25) { far = Math.max(0.4, d - 0.4); break; }
    }
    camera.position.copy(eye).addScaledVector(dir, far);
    if (onShip || camera.position.y > 0) camera.position.y = Math.max(camera.position.y, sea.height(camera.position.x, camera.position.z) + 0.35);
  }
  worldToShip(pose, m.feet.x, m.feet.y, m.feet.z, local);
  hud.update(n, controls.yaw, local, Math.hypot(m.feet.x - pose.x, m.feet.z - pose.z), dt);
}

// --- Menu, settings and start-up ---

const status = $('status'), board = $<HTMLButtonElement>('board');
function setPlaying(on: boolean): void {
  if (on === playing) return;
  playing = on;
  controls.active = on;
  if (!on) controls.release();
  $('menu').hidden = on;
  $('hud').hidden = !on;
}
board.onclick = () => {
  if (testing) return setPlaying(true);
  // Without a captured mouse you could not look around, so wait for it.
  Promise.resolve(canvas.requestPointerLock()).catch(() => { status.textContent = 'Your browser is not letting go of the mouse yet. Wait a second and try again.'; });
};
document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === canvas));
declare const __LAN__: string;
function inviteLink(): string {
  const u = new URL(location.href);
  if (__LAN__ && /^(localhost|127\.)/.test(u.hostname)) u.hostname = __LAN__;
  for (const k of ['test', 'dpr', 'view', 'storm', 'seed']) u.searchParams.delete(k);
  return u.href;
}
$('invite').onclick = async () => {
  const b = $('invite');
  try { await navigator.clipboard.writeText(inviteLink()); b.textContent = 'Link copied'; }
  catch { b.textContent = 'Copy the address bar instead'; }
  setTimeout(() => { b.textContent = 'Copy invite link'; }, 2500);
};
const saved = (k: string, or: string) => { try { return localStorage.getItem(`dm-${k}`) ?? or; } catch { return or; } };
const save = (k: string, v: string) => { try { localStorage.setItem(`dm-${k}`, v); } catch { /* Private windows may refuse. */ } };
const motion = $<HTMLSelectElement>('motion'), sens = $<HTMLInputElement>('sens');
motion.value = saved('motion', '0.5'); sway = Number(motion.value);
sens.value = saved('sens', '1'); controls.sensitivity = Number(sens.value);
motion.onchange = () => { sway = Number(motion.value); save('motion', motion.value); };
sens.oninput = () => { controls.sensitivity = Number(sens.value); save('sens', sens.value); };

let stormy = (num('storm') ?? 0) > 0.5;
controls.onKey = (code) => {
  if (code === 'F3' || code === 'Backquote') stats.toggle();
  if (!playing) return;
  if (code === 'KeyV') first = !first;
  if (code === 'KeyB') { stormy = !stormy; net?.weather(stormy ? 1 : 0); }
};
if (testing) stats.toggle();

async function start(): Promise<void> {
  const began = performance.now();
  const roomId = params.get('room');
  let note = '';
  const options = { port: num('port'), seed: num('seed'), storm: num('storm') };
  let joined: Net;
  try { joined = await Net.join({ roomId, ...options }); }
  catch (e) {
    if (!roomId) throw e;
    note = 'That voyage is over or full, so here is a fresh ship. ';
    joined = await Net.join({ roomId: null, ...options });
  }
  params.set('room', joined.room.roomId);
  history.replaceState(null, '', `?${params}`);
  joined.onLost = () => {
    document.exitPointerLock?.();
    setPlaying(false);
    status.textContent = 'Lost the connection to the ship. Reload the page to sail again.';
    board.disabled = true;
  };
  joined.timeline.update(performance.now() / 1000, 0.001);
  net = joined;

  // Draw every material and effect once before play, so nothing compiles mid-voyage.
  for (const c of crew) c.group.visible = c.mesh.visible = true;
  spray.group.children.forEach((c) => { c.visible = true; });
  env.follow(shipAt);
  await renderer.compileAsync(scene, camera);
  wake.render(renderer, 0, 0, 0.016);
  renderer.render(scene, camera);
  joined.timeline.resync();
  last = performance.now();
  requestAnimationFrame(frame);
  status.textContent = `${note}Send the invite link to a mate, then meet them on deck.`;
  board.disabled = false;
  $('extras').hidden = false;
  loadMs = performance.now() - began;
}
let loadMs = 0;
start().catch((e) => {
  console.error(e);
  status.textContent = 'Could not reach the ship. Check that the game server is running, then reload.';
});

if (testing) {
  Object.assign(window, {
    __dm: {
      ready: () => !!net && !board.disabled,
      net: () => net, draw: () => renderer.render(scene, camera), parts: { sky, ocean: ocean.mesh, ship: ship.group }, stats, controls, renderer, sea, pose, memory,
      invite: inviteLink, crew,
      loadMs: () => loadMs,
      board: () => setPlaying(true),
      thirdPerson: (on: boolean) => { first = !on; },
      sway: (v: number) => { sway = v; },
      cam: (c: typeof fixedCamera) => { fixedCamera = c; },
      self: () => ({ ...net!.self, x: net!.value('x'), y: net!.value('y'), z: net!.value('z') }),
    },
  });
}
