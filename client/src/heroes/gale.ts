import * as THREE from 'three';
import { BLOWS_ON, EYE, FRAME, HERO, MEETS, SWELL, WIND, WORK, aheadOf, crestAt, inWind, meetsWave, noCrest, onDeck, onFoe, onShip, windOn, windSide, type Crest } from '@dreadmates/shared';
import type { Env } from '../scene/env.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, workOf } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, MANY = 72, GONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Seconds our own wind blows on trust, ahead of the server's word. */
const EAGER = 0.6;
const DOES = ['', 'Fill the sail', 'Wall of wind', 'Blow them back'];

/** One streak of wind: a thin ribbon with a curl to it, a metre long, tapering to nothing at both ends. */
function ribbon(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], rows = 12;
  for (let i = 0; i <= rows; i++) {
    const k = i / rows, wide = Math.sin(k * Math.PI) ** 0.8 * 0.5, x = Math.sin(k * 5.2) * 0.9;
    for (const s of [-1, 1]) { pos.push(x + s * wide, Math.sin(k * 4 + 1) * 0.8, k - 0.5); col.push(1, 1, 1); }
    if (i < rows) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

/** Gale: her wind, whichever of the three it is, and the great wave coming. The wave itself is the sea's. */
export class GaleView implements HeroView {
  readonly group = new THREE.Group();
  private streaks: THREE.InstancedMesh; private air = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false }); private dark: THREE.IUniform;
  /** What we sent off ourselves a moment ago, by the page's own clock. */
  private sent = { at: -9, n: 0, yaw: 0, x: 0, y: 0, z: 0, frame: 0 };
  private blew = 0; private sighs = 0; private roars = 0; private crest: Crest = noCrest();
  private at = new THREE.Vector3(); private to = new THREE.Vector3(); private s = new THREE.Vector3(); private q = new THREE.Quaternion(); private roll = new THREE.Quaternion(); private m = new THREE.Matrix4();
  private ahead = new THREE.Vector3(0, 0, 1);

  constructor(env: Env) {
    // The same shader as the glow round a leak. It knows nothing of the light, so it is told when it is dark.
    this.dark = env.u.uDark;
    this.streaks = new THREE.InstancedMesh(ribbon(), this.air, MANY);
    this.streaks.frustumCulled = false; this.streaks.visible = false; this.streaks.renderOrder = 6;
    for (let i = 0; i < MANY; i++) this.streaks.setMatrixAt(i, GONE);
    this.group.add(this.streaks);
  }

  told(k: string, m: any, v: View): void {
    if (k === 'washed') {
      const far = Math.hypot(m.x - v.eye.x, m.z - v.eye.z), own = m.slot === v.net.slot;
      v.spray.splash(m.x, m.y + 0.4, m.z, 5, 40); if (own) v.fight.shake = 1.2;
      v.audio.play(own ? 0 : far, 50, (g, a) => { a.hiss(0.9 * g, 3000, 300, 0.8); a.tone(0.3 * g, 380, 700, 0.25, 0.05, 'sawtooth'); a.tone(0.3 * g, 680, 220, 0.8, 0.25, 'sawtooth'); }); return;
    }
    if (k !== 'rolled' && k !== 'ram') return;
    const pose = m.ship ? v.fight.foes[m.ship - 1]?.pose : v.pose;
    if (!pose) return;
    const far = Math.hypot(pose.x - v.eye.x, pose.z - v.eye.z);
    if (!m.ship || k === 'ram') v.fight.shake = Math.max(v.fight.shake, k === 'ram' ? 0.9 : 0.7);
    if (k === 'rolled') {
      // A green sea right over her.
      for (let i = 0; i < 6; i++) v.spray.splash(pose.x + off(7), pose.y + 1.5, pose.z + off(12), 6 + r() * 4, 26);
      v.audio.play(far, 70, (g, a) => { a.hiss(0.9 * g, 2400, 200, 1.9); a.tone(0.6 * g, 90, 38, 1.1); for (let i = 0; i < 4; i++) a.tone(0.25 * g, 240 + r() * 160, 120, 0.12, 0.2 + i * 0.17, 'square'); });
    } else {
      this.at.set((pose.x + v.pose.x) / 2, 2.4, (pose.z + v.pose.z) / 2);
      for (let i = 0; i < 3; i++) v.fight.fx.splinters(this.at, off(2), off(2), 22);
      v.audio.play(far, 80, (g, a) => { a.tone(g, 105, 32, 0.6); a.hiss(0.9 * g, 1500, 180, 0.7); for (let i = 0; i < 6; i++) a.hiss(0.4 * g, 3000, 900, 0.06, 0.1 + r() * 0.6, 'bandpass'); });
    }
  }
  ult(k: string, _m: unknown, v: View): void {
    // A low horn from under the sea, and then the water itself.
    if (k === 'call') v.audio.play(0, 1, (g, a) => { for (const [n, by] of [[55, 0.4], [82, 0.3], [110, 0.16]]) a.tone(by * g, n, n * 1.06, 2.4, 0, 'sawtooth'); a.hiss(0.25 * g, 120, 500, 2.4); });
  }

  draw(v: View): void { this.wind(v); this.wave(v); }

  /** Is one of theirs on our deck, and before us? The server asks the same of where we saw him. */
  private boarder(v: View): boolean {
    const me = v.net.self;
    for (const { seen, men } of v.fight.foes) if (seen) for (let i = 0; i < men.over.length; i++) {
      if (!men.over[i] || !(men.bits >> i & 1)) continue;
      const at = men.place(i);
      if (inWind(at.x - me.x, at.y + 0.9 - me.y - EYE, at.z - me.z, me.yaw, WIND.looks)) return true;
    }
    return false;
  }
  private wind(v: View): void {
    const me = v.net.self, { sent } = this, own = me.hero === HERO.GALE, w = workOf(v, WORK.WIND);
    const would = windOn(onShip(me.frame), onShip(me.frame) ? own && this.boarder(v) : onFoe(me.frame) || me.frame === FRAME.LAND, me.yaw);
    if (own && w && w.slot === v.net.slot && w.n !== BLOWS_ON.GUST) v.hint = `${w.n === BLOWS_ON.SAIL ? 'Fair wind' : 'Wall'} ${Math.max(1, Math.ceil(w.until - v.t))}`;
    else if (own && v.ready) v.hint = DOES[would];
    if (own && v.press && would) { Object.assign(sent, { at: v.clock, n: would, yaw: would === BLOWS_ON.WALL ? windSide(me.yaw) : me.yaw, x: me.x, y: me.y, z: me.z, frame: me.frame }); this.gasp(v, 0); }
    const trust = v.clock - sent.at < EAGER, on = w ?? (trust ? sent : undefined);
    if (w && w.from !== this.blew) { this.blew = w.from; if (w.slot !== v.net.slot) this.gasp(v, inWorld(v, w.frame, w.x, w.y, w.z, this.at).distanceTo(v.camera.position)); }
    this.streaks.visible = !!on;
    if (!on) return;
    // As pale as cloud by day, and hardly lit by night.
    this.air.color.setHex(0xe6f0f8).multiplyScalar(1 - 0.72 * this.dark.value);
    const age = w && !(trust && w.slot === v.net.slot) ? v.t - w.from : v.clock - sent.at, left = w ? w.until - v.t : 9;
    if (on.n !== BLOWS_ON.GUST && (this.sighs -= v.dt) < 0) { this.sighs = 0.9; v.audio.play(on.n === BLOWS_ON.WALL ? 8 : 4, 14, (g, a) => a.hiss(0.22 * g, 350 + r() * 250, 900 + r() * 500, 1.5, 0, 'bandpass')); }
    const full = Math.min(1, age * 3, Math.max(0, left * 2)), { def } = v, n = on.n;
    const deck = onDeck(on.frame);
    for (let i = 0; i < MANY; i++) {
      // Each streak has a lane of its own, and comes round again and again.
      const a = (i * 0.618) % 1, b = (i * 0.383) % 1; let k: number, long: number, wide: number;
      if (n === BLOWS_ON.SAIL) {
        // From behind her into the belly of the sail, and spilling out round its edges.
        k = (age * 0.85 + a) % 1; long = 3.6 + b * 2.4; wide = 0.2;
        const z = def.stern - 7 + k * (def.bow - def.stern + 12), past = Math.max(0, z - def.mast.z) * 0.16, side = (b - 0.5) * 2;
        const y = def.deck + 2.2 + a * (def.sail.yard - def.deck - 1), flat = side * def.sail.half * 1.05;
        inWorld(v, FRAME.SHIP, flat * (1 + past * 0.35), y + past * 0.8, z, this.at); inWorld(v, FRAME.SHIP, flat * (1 + past * 0.45), y + past, z + 1, this.to);
      } else if (n === BLOWS_ON.WALL) {
        // Straight up off the sea along her whole side, and curling in over the top.
        k = (age * 1.25 + a) % 1; long = 4 + b * 3.4; wide = 0.4;
        const z = def.stern - WIND.past + ((i + 0.5) / MANY) * (def.bow - def.stern + WIND.past * 2) + Math.sin(age * 1.7 + i) * 1.1, x = def.beam + WIND.off, over = Math.max(0, k - 0.6) ** 2 * 16;
        inWorld(v, FRAME.SHIP, on.yaw * (x + off(0.05) - over), -1 + k * (WIND.high + 2), z, this.at); inWorld(v, FRAME.SHIP, on.yaw * (x - over - Math.max(0, k - 0.6) * 1.4), k * (WIND.high + 2), z + 0.25, this.to);
        if (i % 6 === 0 && r() < v.dt * 14) { inWorld(v, FRAME.SHIP, on.yaw * x, 0, z, this.s); v.spray.drop(this.s.x, v.sea.height(this.s.x, this.s.z) + 0.2, this.s.z, off(1.5), 7 + r() * 7, off(1.5), 0.7 + r() * 0.5); if (r() < 0.3) v.wake.puck(this.s.x, this.s.z, 0, 0, 0.8 + r(), 0.8, 1.2); }
      } else {
        // One blast, out of her hands and away.
        k = (age / WIND.blows) * 0.7 - a * 0.35; long = 1.8 + b * 1.8; wide = 0.17;
        const g = on.yaw + (b - 0.5) * 2 * WIND.cone, d = 0.6 + Math.max(0, k) * WIND.reach, y = on.y + 0.5 + a * 1.5 + (b - 0.5) * k * 0.8;
        inWorld(v, on.frame, on.x + Math.sin(g) * d, y, on.z + Math.cos(g) * d, this.at); inWorld(v, on.frame, on.x + Math.sin(g) * (d + 1), y, on.z + Math.cos(g) * (d + 1), this.to);
        if (deck && k > 0 && k < 1 && r() < v.dt * 3) v.fight.fx.puffAt(this.at.x, this.at.y, this.at.z, (this.to.x - this.at.x) * 9, 0.3, (this.to.z - this.at.z) * 9, 0.25, 0.45, -0.2, 0.3);
      }
      const show = n === BLOWS_ON.GUST ? (k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0) : Math.sin(k * Math.PI) * full;
      if (show <= 0.02) { this.streaks.setMatrixAt(i, GONE); continue; }
      this.to.sub(this.at).normalize();
      this.q.setFromUnitVectors(this.ahead, this.to).multiply(this.roll.setFromAxisAngle(this.ahead, i * 2.4 + (n === BLOWS_ON.WALL ? 0 : age)));
      this.streaks.setMatrixAt(i, this.m.compose(this.at, this.q, this.s.set(wide * show * 1.6, 0.35, long * (0.4 + 0.6 * show))));
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }
  /** A breath drawn in, and let go. */
  private gasp(v: View, far: number): void { v.audio.play(far, 30, (g, a) => { a.hiss(0.3 * g, 500, 2400, 0.16, 0, 'bandpass'); a.hiss(0.8 * g, 2200, 260, 0.95, 0.12, 'bandpass'); a.tone(0.12 * g, 320, 140, 0.7, 0.12, 'triangle'); }); }

  private wave(v: View): void {
    const c = crestAt(v.net.voyage.swell, v.t, this.crest);
    if (!c.high) { this.roars = 0; return; }
    const ahead = aheadOf(c, v.eye.x, v.eye.z), big = c.high / SWELL.high;
    // It is heard before it is felt, and loudest as it goes under.
    if ((this.roars -= v.dt) < 0) { this.roars = 0.5; v.audio.play(Math.abs(ahead), 38, (g, a) => { a.hiss(0.6 * g * big, 260 + r() * 120, 150, 1.1); a.hiss(0.22 * g * big, 1500 + r() * 900, 700, 0.9, 0, 'bandpass'); }); }
    if (ahead > 0 && ahead < 30) v.fight.shake = Math.max(v.fight.shake, 0.1 * big);
    if (meetsWave(c, v.pose) !== MEETS.RIDES) return;
    // Riding it, she throws the sea off both bows.
    const s = Math.sin(v.pose.heading), z = v.def.bow - 1.2;
    for (const side of [1, -1]) if (r() < v.dt * 60) {
      inWorld(v, FRAME.SHIP, side * 0.8, 0, z, this.at);
      const cos = Math.cos(v.pose.heading), out = side * (4 + r() * 4), on = 6 + r() * 8;
      v.spray.drop(this.at.x, v.sea.height(this.at.x, this.at.z) + 0.3, this.at.z, cos * out + s * on, 4 + r() * 5, -s * out + cos * on, 0.8 + r() * 0.6);
    }
  }
}
