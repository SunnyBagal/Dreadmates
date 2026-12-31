import * as THREE from 'three';
import { BODIES, BOON, FRAME, HERO, RAIDER, SPILL, STATION, SUPPER, WORK, aimAt, floorAt, foeOf, groundHeight, hullHalfWidth, mayKick, onDeck, onFoe, onShip, potSpot, spillOut, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { Builder } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { surface } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, stand, workOf } from './place.ts';
import { bodies } from './woes.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by;
/** Seconds our own pot stands on trust. Rows and columns of the stew that runs out of it. */
const EAGER = 0.7, ROWS = 26, COLS = 8;

/** An iron pot on three legs over a tray of coals, brim full, with the spoon left in. */
function pot(): THREE.BufferGeometry {
  const b = new Builder(), IRON = 0x2c2a2e, STEW = 0xe2601c;
  b.color(0x6e4a2c); b.spin([0, 0, 0], [0, 1, 0], [[0, 0.02], [0, 0.42], [0.05, 0.45], [0.05, 0.36]], 12);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.07 + (i % 4) * 0.075; b.color(i % 3 ? 0xff7a22 : 0x3a2520, i % 3 ? 1.5 : 1); b.ball([Math.cos(a) * d, 0.09, Math.sin(a) * d], 0.075, 0.05, 0.075, 6, 4); }
  b.color(IRON); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; b.bar([Math.cos(a) * 0.38, 0.03, Math.sin(a) * 0.38], [Math.cos(a) * 0.27, 0.36, Math.sin(a) * 0.27], 0.035, 0.045, 6); }
  b.spin([0, 0.2, 0], [0, 1, 0], [[0, 0.05], [0.03, 0.22], [0.13, 0.36], [0.28, 0.42], [0.42, 0.39], [0.52, 0.33], [0.55, 0.38], [0.6, 0.39], [0.6, 0.31], [0.53, 0.3]], 16, [0.8, 0.85, 0.95, 1.05, 1.1, 1.2, 1.4, 1.5, 1]);
  for (const s of [1, -1]) b.path([[s * 0.37, 0.66, -0.1], [s * 0.5, 0.7, -0.07], [s * 0.5, 0.7, 0.07], [s * 0.37, 0.66, 0.1]], 0.022, 5);
  b.color(STEW, 1.15); b.spin([0, 0.74, 0], [0, 1, 0], [[0, 0.31], [0.015, 0.17], [0.02, 0]], 14);
  // What is in it is best not asked.
  for (const [x, z, c, s] of [[0.12, 0.1, 0xb03a20, 0.06], [-0.14, 0.06, 0xf0c85a, 0.055], [0.02, -0.17, 0x6f8f3a, 0.05], [-0.08, -0.12, 0xb03a20, 0.045], [0.18, -0.07, 0xf0c85a, 0.04]]) { b.color(c); b.ball([x, 0.765, z], s, s * 0.6, s, 7, 4); }
  b.color(0xa9764a); b.bar([0.08, 0.7, -0.02], [0.34, 1.12, -0.16], 0.02, 0.026, 6);
  return b.build();
}

/** Saffron: the pot and its smell, the stew underfoot, hot hands, and breath that burns. */
export class SaffronView implements HeroView {
  readonly group = new THREE.Group();
  private pot: THREE.Mesh; private stew: THREE.Mesh; private flat: THREE.BufferAttribute;
  /** Set down or kicked by us a moment ago, by the page's own clock. */
  private sent = { at: -9, frame: 0, x: 0, y: 0, z: 0, yaw: 0 }; private kicked = -9;
  private was = { from: -1, on: false, spilt: -1 }; private bubbling = 0; private roar = 0; private wobble = 0;
  private a = new THREE.Vector3(); private look: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(env: Env) {
    this.pot = new THREE.Mesh(pot(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), env));
    this.pot.castShadow = this.pot.receiveShadow = true;
    const g = new THREE.BufferGeometry(), idx: number[] = [], col: number[] = [], c = new THREE.Color();
    for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
      // Darker and thicker at its edges, with lumps in it.
      const rim = Math.abs(j / (COLS - 1) - 0.5) * 2; c.setHex((i * 7 + j * 3) % 11 === 0 ? 0xe0a83c : (i * 5 + j * 11) % 13 === 0 ? 0x8a3414 : 0xc4601a).multiplyScalar(1.05 - rim * rim * 0.55 + ((i * 5 + j) % 3) * 0.06); col.push(c.r, c.g, c.b);
      if (i + 1 < ROWS && j + 1 < COLS) { const a = i * COLS + j; idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1); }
    }
    this.flat = new THREE.BufferAttribute(new Float32Array(ROWS * COLS * 3), 3); const up = new THREE.BufferAttribute(new Float32Array(ROWS * COLS * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3);
    g.setAttribute('position', this.flat); g.setAttribute('normal', up); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    this.stew = new THREE.Mesh(g, surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), env));
    this.stew.receiveShadow = true; this.stew.frustumCulled = false;
    for (const o of [this.pot, this.stew]) { o.visible = false; this.group.add(o); }
  }

  told(k: string, m: any, v: View): void {
    if (k === 'kick' || k === 'tip') { if (!(k === 'kick' && m.slot === v.net.slot)) this.clang(v, inWorld(v, m.frame, m.x, m.y, m.z, this.a)); }
    else if (k === 'ring') {
      for (let i = 0; i < 26; i++) { const g = (i / 26) * 6.283; v.fight.fx.flameAt(m.x + Math.cos(g) * 0.6, m.y + 0.25, m.z + Math.sin(g) * 0.6, Math.cos(g) * 10, 1.5 + r(), Math.sin(g) * 10, 0.2 + r() * 0.12, 0.42 + r() * 0.15); }
      v.audio.play(Math.hypot(m.x - v.eye.x, m.y - v.eye.y, m.z - v.eye.z), 40, (g, a) => { a.hiss(0.9 * g, 500, 1800, 0.6, 0, 'bandpass'); a.tone(0.5 * g, 130, 50, 0.4); });
    }
  }
  ult(k: string, _m: unknown, v: View): void {
    if (k !== 'on') return;
    // A gulp, a silence, and a hiccup.
    v.audio.play(0, 1, (g, a) => { a.tone(0.3 * g, 260, 110, 0.12, 0, 'triangle'); a.tone(0.3 * g, 230, 90, 0.14, 0.16, 'triangle'); a.tone(0.25 * g, 300, 720, 0.09, 0.5, 'triangle'); a.hiss(0.7 * g, 400, 1700, 0.8, 0.6, 'bandpass'); });
  }
  private clang(v: View, at: THREE.Vector3): void {
    v.audio.play(at.distanceTo(v.camera.position), 30, (g, a) => { for (const [n, by] of [[311, 0.4], [467, 0.28], [741, 0.2], [1190, 0.1]]) a.tone(by * g, n, n * 0.985, 0.55, 0, 'triangle'); a.hiss(0.6 * g, 3800, 900, 1.5, 0.12); });
    for (let i = 0; i < 5; i++) v.fight.fx.puffAt(at.x + off(0.8), at.y + 0.15, at.z + off(0.8), off(3), 0.4 + r(), off(3), 0.15, 0.5 + r() * 0.4, 0, 0.3);
  }

  draw(v: View): void { this.stove(v); this.hot(v); this.breath(v); }

  private stove(v: View): void {
    const me = v.net.self, { sent, was, pot, stew } = this, own = me.hero === HERO.SAFFRON, w = workOf(v, WORK.POT), mine = !!w && w.slot === v.net.slot;
    if (own && v.press && me.grounded && me.station === STATION.NONE && me.frame !== FRAME.WATER) { const at = potSpot(this.hull(v, me.frame), me); Object.assign(sent, { at: v.clock, frame: me.frame, x: at.x, y: at.y, z: at.z, yaw: me.yaw }); this.set(v, inWorld(v, me.frame, at.x, at.y, at.z, this.a)); }
    const trust = v.clock - sent.at < EAGER, at = w && !(trust && mine && w.from < v.t - EAGER) ? w : trust ? sent : undefined;
    const near = !!w && mine && w.n === 0 && w.frame === me.frame && mayKick(w, me);
    if (near) {
      v.hint = 'Kick it over';
      // It goes over the moment we kick it.
      if (v.awake && !v.press && v.controls.tapped('KeyQ') && v.clock - this.kicked > EAGER) { this.kicked = v.clock; this.clang(v, inWorld(v, w.frame, w.x, w.y, w.z, this.a)); }
    } else if (mine && w!.n === 0) v.hint = `Pot ${Math.max(1, Math.ceil(w!.until - v.t))}`;
    pot.visible = !!at; stew.visible = false;
    if (!at) { was.spilt = -1; was.from = -1; return; }
    if (w && w.from !== was.from && w.n === 0) { was.from = w.from; if (!mine) this.set(v, inWorld(v, w.frame, w.x, w.y, w.z, this.a)); }
    const spilt = w?.n === 1, over = spilt || v.clock - this.kicked < EAGER;
    this.wobble *= Math.exp(-4 * v.dt);
    stand(v, pot, at.frame, at.x, at.y, at.z, over && !spilt ? me.yaw : at.yaw);
    if (over) { pot.rotateX(1.35); pot.translateY(-0.1); } else { pot.rotateZ(Math.sin(v.clock * 22) * 0.12 * this.wobble); pot.scale.setScalar(1 + 0.12 * this.wobble); }
    inWorld(v, at.frame, at.x, at.y, at.z, this.a);
    if (!over) {
      // The smell of it, going up where anyone can see, and a lick of flame under it.
      if (r() < v.dt * 5) v.fight.fx.puffAt(this.a.x + off(0.35), this.a.y + 0.95, this.a.z + off(0.35), off(0.3), 1.5 + r() * 0.8, off(0.3), 0.06, 0.9 + r() * 0.5, 0, 0.26);
      if (r() < v.dt * 14) v.fight.fx.flameAt(this.a.x + off(0.6), this.a.y + 0.12, this.a.z + off(0.6), off(0.3), 0.5 + r() * 0.5, off(0.3), 0.07 + r() * 0.05, 0.3);
      if ((this.bubbling -= v.dt) < 0) { this.bubbling = 0.12 + r() * 0.22; v.audio.play(this.a.distanceTo(v.camera.position), 5, (g, a) => { const n = 170 + r() * 220; a.tone(0.12 * g, n, n * 1.8, 0.06, 0, 'triangle'); }); }
      return;
    }
    if (!spilt) return;
    if (was.spilt !== w.from) { was.spilt = w.from; this.pour(v, w); }
    const age = v.t - w.from, rows = Math.min(ROWS - 1, Math.max(1, Math.ceil((spillOut(age) / SPILL.far) * (ROWS - 1))));
    stew.visible = true; stew.geometry.setDrawRange(0, rows * (COLS - 1) * 6);
    stand(v, stew, onDeck(w.frame) ? w.frame : FRAME.LAND, 0, 0, 0, 0);
    // In its last second it is only a stain, sinking into the planks.
    stew.position.y -= Math.max(0, 1 - (w.until - v.t)) * 0.09;
    if (r() < v.dt * 8) { const d = r() * spillOut(age); inWorld(v, w.frame, w.x + Math.sin(w.yaw) * d + off(1.6), w.y + 0.1, w.z + Math.cos(w.yaw) * d + off(1.6), this.a); v.fight.fx.puffAt(this.a.x, this.a.y, this.a.z, off(0.3), 0.6 + r() * 0.4, off(0.3), 0.08, 0.7 + r() * 0.4, 0, 0.2); }
  }
  private hull(v: View, frame: number): ShipDef | undefined { return onShip(frame) ? v.def : onFoe(frame) ? RAIDER : undefined; }
  private set(v: View, at: THREE.Vector3): void { this.wobble = 1; v.audio.play(at.distanceTo(v.camera.position), 18, (g, a) => { a.tone(0.45 * g, 190, 120, 0.16, 0, 'triangle'); a.tone(0.2 * g, 520, 505, 0.35, 0.02, 'triangle'); a.hiss(0.25 * g, 2600, 700, 0.5, 0.06); }); }
  /** Lay it out where it will run, over whatever is there, no wider than the deck. Only once to a kick. */
  private pour(v: View, w: { frame: number; x: number; y: number; z: number; yaw: number }): void {
    const def = this.hull(v, w.frame), s = Math.sin(w.yaw), c = Math.cos(w.yaw);
    let y = w.y;
    for (let i = 0; i < ROWS; i++) {
      const on = (i / (ROWS - 1)) * SPILL.far, tip = 1 - Math.max(0, i - (ROWS - 6)) ** 2 / 34, wide = (0.32 + (SPILL.wide - 0.32) * Math.min(1, on / 4)) * tip;
      for (let j = 0; j < COLS; j++) {
        const u = (j / (COLS - 1)) * 2 - 1, side = u * wide * (1 + 0.2 * Math.sin(i * 1.3 + (u > 0 ? 2 : 0)) + 0.1 * Math.sin(i * 2.9 + (u > 0 ? 0 : 4))), z0 = w.z + c * on - s * side, rim = def ? Math.max(0, hullHalfWidth(def, z0) - 0.2) : Infinity;
        const x = Math.max(-rim, Math.min(rim, w.x + s * on + c * side));
        // Over the edge of a hatch it pours down. It runs under a gun, not over it.
        const floor = def ? floorAt(def, x, z0, w.y + 0.3) : groundHeight(x, z0);
        if (floor > w.y - 4 && floor < w.y + 0.35) y = floor;
        this.flat.setXYZ(i * COLS + j, x, y + 0.035 - Math.abs(u) ** 6 * 0.025, z0);
      }
    }
    this.flat.needsUpdate = true;
  }

  /** Whoever has stood at the pot has fire about their hands. */
  private hot(v: View): void {
    for (let i = 0; i < BODIES; i++) {
      if (!((v.net.voyage.boons?.[i] ?? 0) & BOON.HOT) || r() > v.dt * 11) continue;
      const mine = i === v.net.slot;
      if (mine && v.first) { const { eye, look } = v, flat = Math.hypot(look.x, look.z) || 1; v.fight.fx.flameAt(eye.x + look.x * 0.75 - (look.z / flat) * 0.34 + off(0.1), eye.y + look.y * 0.75 - 0.36, eye.z + look.z * 0.75 + (look.x / flat) * 0.34 + off(0.1), off(0.2), 0.3, off(0.2), 0.02 + r() * 0.015, 0.3); continue; }
      v.crew[i].grip(this.a);
      v.fight.fx.flameAt(this.a.x + off(0.12), this.a.y + off(0.1), this.a.z + off(0.12), off(0.4), 1.2, off(0.4), 0.06 + r() * 0.04, 0.35);
    }
  }
  /** Metres of clear air before the breath from here meets the front of somebody, or more than it carries. */
  private stopped(v: View, at: THREE.Vector3): number {
    const { look } = this; let near = 99;
    bodies(v, (b) => {
      const dx = b.x - at.x, dz = b.z - at.z, flat = Math.hypot(look.x, look.z) || 1, on = (dx * look.x + dz * look.z) / flat, high = at.y + look.y / flat * on;
      if (on > 0 && Math.abs(dx * look.z - dz * look.x) / flat < b.round + 0.12 && high > b.y - 0.3 && high < b.y + b.tall + 0.3) near = Math.min(near, Math.max(0.35, on - b.round) / flat);
    });
    return near;
  }
  private breath(v: View): void {
    let nearest = 99;
    for (let i = 0; i < BODIES; i++) {
      const p = i === v.net.slot ? v.net.self : v.net.mateAt(i);
      if (!p || !((v.net.voyage.boons?.[i] ?? 0) & BOON.FIRE) || p.station === STATION.DOWN) continue;
      const mine = i === v.net.slot, at = this.a;
      if (mine) { at.set(v.eye.x, v.eye.y, v.eye.z); this.look.x = v.look.x; this.look.y = v.look.y; this.look.z = v.look.z; }
      else { at.copy(v.crew[i].group.position); at.y += 1.5; aimAt(p.yaw + (onShip(p.frame) ? v.pose.heading : onFoe(p.frame) ? v.fight.foes[foeOf(p.frame)]?.pose.heading ?? 0 : 0), p.pitch, this.look); }
      nearest = Math.min(nearest, at.distanceTo(v.camera.position));
      const { look } = this, near = this.stopped(v, at), from = Math.min(mine && v.first ? 1.1 : 0.35, Math.max(0.3, near - 0.7)), low = mine && v.first ? 0.38 : 0.05;
      for (let n = Math.floor(v.dt * 75 + r()); n > 0; n--) {
        // Carried as far as it burns, small at the lips and broad at the end. Begun anywhere in the frame's own way, so that it never comes in lumps.
        const wide = r(), fast = 17 - wide * 4, on = from + r() * Math.min(v.dt * fast, Math.max(0.05, near - from)), thick = mine && v.first ? 0.6 : 0.9;
        // Somebody stands in it: more than half of it breaks on him and goes round, where it can be seen. Inside him it could not.
        if (near < SUPPER.far && r() < 0.62) {
          const g = off(2.6), side = Math.sin(g), flat = Math.hypot(look.x, look.z) || 1, rx = look.z / flat, rz = -look.x / flat, back = near + 0.38 * (1 - Math.cos(g)), up = off(1.5);
          v.fight.fx.flameAt(at.x + look.x * back + rx * side * 0.52, at.y - 0.35 + look.y * back + up, at.z + look.z * back + rz * side * 0.52, look.x * 3 + rx * side * 5 + off(1), 1.3 + up * 1.6 + r(), look.z * 3 + rz * side * 5 + off(1), 0.17 + r() * 0.13, 0.3 + r() * 0.16, thick);
          continue;
        }
        v.fight.fx.flameAt(at.x + look.x * on, at.y - low + look.y * on, at.z + look.z * on, look.x * fast + off(1.6 + wide * 3), look.y * fast + off(1.2 + wide * 2), look.z * fast + off(1.6 + wide * 3), 0.13 + wide * 0.1, near < SUPPER.far ? Math.max(0.07, (near - on) / fast) : 0.4 + r() * 0.16, thick);
      }
    }
    if (nearest < 90 && (this.roar -= v.dt) < 0) { this.roar = 0.22; v.audio.play(nearest, 24, (g, a) => { a.hiss(0.42 * g, 700 + r() * 500, 260, 0.42, 0, 'bandpass'); a.hiss(0.2 * g, 180, 90, 0.4); }); }
  }
}
