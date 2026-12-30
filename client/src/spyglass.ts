import * as THREE from 'three';
import { FRAME, GLASS, ISLANDS, ITEM, LOOT, MAX_CREW, RAIDER, ROCKS, SPY, approach, clamp, isUnder, spot, wields, type Sea, type Spied, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import { glimpse, islandLabel } from './goal.ts';
import { goods } from './goods.ts';
import type { Hud } from './hud.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';

const $ = (id: string) => document.getElementById(id)!;
/** Marks on show at once. */
const CHIPS = 6;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
interface Mark { what: number; id: number; until: number; at: Vec3; seen: boolean }
interface Chip { box: HTMLElement; name: HTMLElement; text: string; on: boolean }

/** The spyglass: up to the eye, what it is on, and the marks the crew put on things with it. */
export class Spyglass {
  /** 0 in the hand to 1 at the eye. */
  up = 0;
  private step = 0;
  private things: Spied[] = Array.from({ length: 1 + ISLANDS.length + ROCKS.length + 40 + MAX_CREW }, () => ({ what: 0, id: 0, r: 0, ...vec() }));
  private n = 0;
  /** What it is held on, and for how long. */
  private what = 0; private id = 0; private held = 0; private sent = false;
  private marks: Mark[] = [];
  private box = $('glass'); private tag = $('glass-tag'); private fill = $('glass-fill'); private power = $('glass-power');
  private chips: Chip[];
  private text = ''; private shown = -1; private size = ''; private full = -1;
  private dir = vec(); private look = new THREE.Vector3(); private v = new THREE.Vector3();
  private feet: { feet: THREE.Vector3 }[];
  private audio: Audio;
  /** Sharks to be seen, for whoever keeps them. Any with `y` near the surface can be spied. */
  sharks: ArrayLike<Vec3> = [];

  constructor(feet: { feet: THREE.Vector3 }[], audio: Audio) {
    this.feet = feet; this.audio = audio;
    this.chips = Array.from({ length: CHIPS }, () => {
      const box = document.createElement('p'), name = document.createElement('span');
      box.append(document.createElement('i'), name);
      $('spied-marks').append(box);
      return { box, name, text: '', on: false };
    });
  }

  /** How much closer things look right now. */
  get zoom(): number { return 1 + (GLASS.zooms[this.step] - 1) * this.eye; }
  /** How far the round view has closed in, 0 to 1. */
  get eye(): number { return clamp((this.up - 0.55) / 0.45, 0, 1); }

  /** Before the camera is placed: raise or lower it, and let the wheel zoom. */
  raise(net: Net, controls: Controls, playing: boolean, dt: number): void {
    const want = playing && wields(net.self) === ITEM.GLASS, was = this.up;
    this.up = approach(this.up, want ? 1 : 0, dt * (want ? 4.2 : 6));
    if (want && was === 0) { this.step = 0; this.audio.glass(true); }
    if (!want && was === 1) this.audio.glass(false);
    controls.zooming = want;
    if (controls.zoomed) { const to = clamp(this.step + controls.zoomed, 0, GLASS.zooms.length - 1); if (want && to !== this.step) { this.step = to; this.audio.click(); } controls.zoomed = 0; }
    // The same hand movement moves the picture as far as it ever did.
    controls.fine = 1 / this.zoom;
  }
  /** The lens for this field of view, in degrees. */
  lens(fov: number): number { return this.eye > 0 ? Math.atan(Math.tan((fov * Math.PI) / 360) / this.zoom) * 360 / Math.PI : fov; }

  receive(m: { t: number; what: number; id: number }): void {
    const old = this.marks.find((k) => k.what === m.what && k.id === m.id);
    if (old) old.until = m.t + GLASS.lasts;
    else { if (this.marks.length === CHIPS) this.marks.shift(); this.marks.push({ what: m.what, id: m.id, until: m.t + GLASS.lasts, at: vec(), seen: false }); }
    this.audio.spied();
  }

  /** Once the camera stands where it will be drawn from. `view` is the way we face, for the compass. */
  update(net: Net, fight: Fight, sea: Sea, camera: THREE.PerspectiveCamera, sight: number, view: number, hud: Hud, dt: number): void {
    const t = net.timeline.now[S.t], eye = this.eye;
    if (Math.abs(eye - this.shown) > 0.004) { this.shown = eye; this.box.hidden = eye === 0; this.box.style.opacity = eye.toFixed(2); }
    if (eye > 0.9) this.watch(net, fight, sea, camera, sight, dt); else { this.what = 0; this.held = 0; }
    this.draw(net, fight, sea, camera, t, view, hud);
  }

  private watch(net: Net, fight: Fight, sea: Sea, camera: THREE.PerspectiveCamera, sight: number, dt: number): void {
    this.gather(net, fight, sea, camera, sight);
    camera.getWorldDirection(this.look);
    const { dir, things } = this, eye = camera.position;
    dir.x = this.look.x; dir.y = this.look.y; dir.z = this.look.z;
    const i = spot(eye, dir, things, this.n, 0.08 / this.zoom), s = i < 0 ? undefined : things[i];
    if ((s?.what ?? 0) !== this.what || (s?.id ?? 0) !== this.id) { this.what = s?.what ?? 0; this.id = s?.id ?? 0; this.held = 0; this.sent = false; }
    let text = '';
    if (s) text = `${this.name(net, s.what, s.id)}  ${metres(Math.max(0, Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z) - (s.what === SPY.ISLAND || s.what === SPY.ROCK ? s.r : 0)))}`;
    // Bare water: how far off that patch is.
    else if (dir.y < -0.004) { const far = eye.y / -dir.y; if (far < Math.min(sight, GLASS.far)) text = metres(far); }
    const markable = s !== undefined && s.what !== SPY.ROCK;
    if (markable) {
      this.held += dt;
      if (this.held >= GLASS.hold && !this.sent) { this.sent = true; net.room.send('spy', { what: s.what, id: s.id }); }
    }
    if (text !== this.text) { this.text = text; this.tag.textContent = text; }
    const full = markable ? Math.round(Math.min(1, this.held / GLASS.hold) * 30) : 0;
    if (full !== this.full) { this.full = full; this.fill.style.transform = `scaleX(${full / 30})`; this.box.classList.toggle('marked', full === 30); }
    const size = `×${GLASS.zooms[this.step]}`;
    if (size !== this.size) { this.size = size; this.power.textContent = size; }
  }
  private put(what: number, id: number, x: number, y: number, z: number, r: number): void { const s = this.things[this.n++]; s.what = what; s.id = id; s.x = x; s.y = y; s.z = z; s.r = r; }
  /** Everything there is to be seen from here. */
  private gather(net: Net, fight: Fight, sea: Sea, camera: THREE.PerspectiveCamera, sight: number): void {
    this.n = 0;
    const e = camera.position, clear = (x: number, z: number, r: number) => Math.hypot(x - e.x, z - e.z) < Math.min(GLASS.far, sight + r), { v } = this;
    ISLANDS.forEach((i) => { if (clear(i.x, i.z, i.r)) this.put(SPY.ISLAND, i.id, i.x, 6, i.z, i.r * 0.8); });
    ROCKS.forEach((k, i) => { if (clear(k.x, k.z, k.r)) this.put(SPY.ROCK, i, k.x, k.h * 0.4, k.z, k.r); });
    if (this.where(SPY.RAIDER, 0, net, fight, sea, v) && glimpse(Math.hypot(v.x - e.x, v.z - e.z), sight, fight.flashed) > 0.3) this.put(SPY.RAIDER, 0, v.x, v.y, v.z, 6);
    for (let i = 0; i < net.voyage.loot.length; i++) if (this.where(SPY.LOOT, i, net, fight, sea, v) && clear(v.x, v.z, 0)) this.put(SPY.LOOT, i, v.x, v.y, v.z, 0.6);
    for (let i = 0; i < MAX_CREW; i++) if (this.where(SPY.SWIMMER, i, net, fight, sea, v) && clear(v.x, v.z, 0)) this.put(SPY.SWIMMER, i, v.x, v.y, v.z, 0.7);
    for (let i = 0; i < Math.min(4, this.sharks.length); i++) if (this.where(SPY.SHARK, i, net, fight, sea, v) && clear(v.x, v.z, 0)) this.put(SPY.SHARK, i, v.x, v.y, v.z, 1);
  }
  /** Where something is now, or false if it is no longer there to be pointed at. */
  private where(what: number, id: number, net: Net, fight: Fight, sea: Sea, out: Vec3): boolean {
    const T = net.timeline.now, at = (x: number, y: number, z: number) => { out.x = x; out.y = y; out.z = z; return true; };
    if (what === SPY.RAIDER) return T[S.foe] === 1 && at(fight.pose.x, fight.pose.y + RAIDER.deck, fight.pose.z);
    if (what === SPY.ISLAND) return at(ISLANDS[id].x, 14, ISLANDS[id].z);
    if (what === SPY.SHARK) { const s = this.sharks[id]; return !!s && s.y > -1.5 && at(s.x, s.y, s.z); }
    if (what === SPY.LOOT) {
      const l = net.voyage.loot[id];
      return !!l && l.kind !== LOOT.NONE && !l.deep && !l.by && l.frame !== FRAME.SHIP && at(l.x, l.frame === FRAME.WATER ? sea.height(l.x, l.z) + l.y + 0.3 : l.y + 0.3, l.z);
    }
    if (what === SPY.SWIMMER) {
      const s = S.crew + id * C.size, f = this.feet[id].feet;
      return id !== net.slot && T[s + C.on] === 1 && T[s + C.frame] === FRAME.WATER && !isUnder({ frame: FRAME.WATER, y: T[s + C.y] }) && at(f.x, f.y + 1.5, f.z);
    }
    return false;
  }
  private name(net: Net, what: number, id: number): string {
    if (what === SPY.LOOT) { const n = goods(net.voyage.loot[id]?.kind ?? 0).afloat; return n[0].toUpperCase() + n.slice(1); }
    if (what === SPY.ISLAND) { const n = islandLabel(id, net.voyage.lair); return n[0].toUpperCase() + n.slice(1); }
    if (what === SPY.SWIMMER) { for (const p of net.voyage.players.values()) if (p.slot === id && 'name' in p && p.name) return `${p.name}, swimming`; return 'Mate in the water'; }
    return what === SPY.RAIDER ? 'Raider' : what === SPY.SHARK ? 'Shark' : 'Rock';
  }

  /** The crew's marks: a small diamond over each, with its name and distance, and the newest on the compass. */
  private draw(net: Net, fight: Fight, sea: Sea, camera: THREE.PerspectiveCamera, t: number, view: number, hud: Hud): void {
    const { marks, v } = this, e = camera.position;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      if (t > m.until || !this.where(m.what, m.id, net, fight, sea, m.at)) marks.splice(i, 1);
    }
    // The raider has a line of her own there already.
    let last: Mark | undefined;
    for (const m of marks) if (m.what !== SPY.RAIDER) last = m;
    if (last) hud.spied(view, Math.atan2(last.at.x - e.x, last.at.z - e.z), `${this.name(net, last.what, last.id)} ${metres(Math.hypot(last.at.x - e.x, last.at.z - e.z))}`);
    else hud.spied(view, undefined, '');
    if (marks.length) camera.updateMatrixWorld();
    for (let i = 0; i < CHIPS; i++) {
      const c = this.chips[i], m = marks[i];
      let on = false;
      if (m) {
        const lift = m.what === SPY.ISLAND ? 0 : m.what === SPY.RAIDER ? 10.5 : 0.9;
        v.set(m.at.x, m.at.y + lift, m.at.z).project(camera);
        on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
        if (on) {
          c.box.style.transform = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px, ${((1 - v.y) * innerHeight / 2).toFixed(1)}px)`;
          const text = `${this.name(net, m.what, m.id)} ${metres(Math.hypot(m.at.x - e.x, m.at.z - e.z))}`;
          if (text !== c.text) { c.text = text; c.name.textContent = text; }
          c.box.style.opacity = Math.min(1, (m.until - t) / 1.5).toFixed(2);
        }
      }
      if (on !== c.on) { c.on = on; c.box.classList.toggle('on', on); }
    }
  }
}
/** Distances a person would say: to the metre near by, to the ten far off. */
const metres = (d: number): string => `${d < 100 ? Math.round(d) : d < 300 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10} m`;
