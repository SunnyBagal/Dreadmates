import * as THREE from 'three';
import { BODIES, FRAME, HERO, STICKY, WORK, foeOf, lob, lobbed, onFoe, onShip, shipToWorld, type Vec3, type Work } from '@dreadmates/shared';
import { itemMaterial, powderKeg } from '../scene/models/index.ts';
import { submerge } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';

/** Kegs that can be about at once, and how long the one that has just been thrown waits for the server to agree. */
const KEGS = 6, WAITS = 1.1;
/** A keg is a little one, and lies on its side. Its fuse is at the top end. */
const SIZE = 0.72;
interface Keg { on: boolean; slot: number; id: number; from: Vec3; v: Vec3; born: number; late: number; sure: boolean; spin: number; work: number; at: THREE.Vector3; was: THREE.Vector3; hop: number; tick: number; gone: number }
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
/** The scale the guns sing up, as shares of the lowest note. */
const NOTES = [1, 1.189, 1.335, 1.498, 1.782, 2] as const;

/** Ember's kegs from the hand to the bang, and the guns when they sing. */
export class EmberView implements HeroView {
  readonly group = new THREE.Group();
  private kegs: Keg[] = Array.from({ length: KEGS }, () => ({ on: false, slot: 0, id: -1, from: vec(), v: vec(), born: 0, late: 0, sure: false, spin: 0, work: -1, at: new THREE.Vector3(), was: new THREE.Vector3(), hop: 0, tick: 0, gone: 0 }));
  private casks: THREE.InstancedMesh | undefined;
  /** How far the blast will reach, on whatever it lies on. */
  private rings: THREE.InstancedMesh;
  private a: Vec3 = vec(); private q = new THREE.Quaternion(); private tilt = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private m = new THREE.Matrix4(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private note = 0;

  constructor() {
    const b = new THREE.RingGeometry(0.955, 1, 48, 1);
    b.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(b, new THREE.MeshBasicMaterial({ color: 0xff6a26, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), KEGS);
    this.rings.renderOrder = 6;
    this.ready(this.rings);
  }
  private ready(o: THREE.InstancedMesh): void {
    for (let i = 0; i < KEGS; i++) o.setMatrixAt(i, GONE);
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.visible = false;
    this.group.add(o);
  }
  /** Before play: the material needs the sea it may float in. */
  make(env: View['env']): void {
    this.casks = new THREE.InstancedMesh(powderKeg(), submerge(itemMaterial().clone(), env), KEGS);
    this.casks.castShadow = this.casks.receiveShadow = true;
    this.ready(this.casks);
  }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot((m.x ?? v.pose.x) - v.camera.position.x, (m.z ?? v.pose.z) - v.camera.position.z);
    if (k === 'lob') {
      const own = m.slot === v.net.slot ? this.kegs.find((o) => o.on && !o.sure && o.slot === m.slot) : undefined, g = own ?? this.cast(m.slot, m.t);
      if (!g) return;
      g.id = m.id; g.sure = true; g.late = own ? Math.max(0, Math.min(1, m.t - g.born)) : 0;
      g.from.x = m.x; g.from.y = m.y; g.from.z = m.z; g.v.x = m.vx; g.v.y = m.vy; g.v.z = m.vz;
      if (!own) this.heft(v, far);
    } else if (k === 'heave') {
      v.audio.play(6, 20, (n, a) => { a.tone(0.3 * n, 130, 210, 0.3, 0, 'sawtooth'); a.hiss(0.25 * n, 800, 1500, 0.25, 0, 'bandpass'); }, true);
    } else if (k === 'hot') { v.fight.fx.heat(m.id); this.sing(v, m.gun); }
  }
  private heft(v: View, far: number): void { v.audio.play(far, 14, (n, a) => { a.hiss(0.3 * n, 700, 2400, 0.22, 0, 'bandpass'); a.tone(0.2 * n, 210, 120, 0.16, 0, 'triangle'); }); }
  private cast(slot: number, t: number): Keg | undefined {
    const g = this.kegs.find((o) => !o.on);
    if (g) { g.on = true; g.slot = slot; g.id = -1; g.sure = false; g.born = t; g.late = 0; g.spin = Math.random() * 6; g.work = -1; g.hop = g.gone = 0; g.tick = 0; }
    return g;
  }

  /** One gun's voice: a sailor's bark on the next note up, over the crack of it. */
  private sing(v: View, gun: number): void {
    const f = 146.8 * NOTES[this.note++ % NOTES.length], { pose } = v, far = Math.hypot(pose.x - v.camera.position.x, pose.z - v.camera.position.z);
    v.audio.play(far, 70, (n, a) => {
      for (const [k, g] of [[1, 0.16], [1.498, 0.11], [2, 0.08]]) { a.tone(g * n, f * k * 0.97, f * k, 0.5, 0.03, 'sawtooth'); a.tone(g * n * 0.6, f * k * 1.006, f * k * 1.002, 0.62, 0.05, 'triangle'); }
      a.hiss(0.1 * n, 900, 700, 0.4, 0.03, 'bandpass');
    }, true);
    const c = v.def.cannons[gun];
    if (!c) return;
    shipToWorld(pose, c.x + c.side * 1.4, v.def.deck + 0.68, c.z, this.a);
    for (let i = 0; i < 5; i++) v.fight.fx.puffAt(this.a.x, this.a.y, this.a.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 5, (Math.random() - 0.5) * 3, 0.16, 0.7 + Math.random() * 0.5, 1, 1);
  }

  draw(v: View): void {
    if (v.press && v.net.self.hero === HERO.EMBER) {
      const g = this.cast(v.net.slot, v.t);
      if (g) { g.from.x = v.eye.x; g.from.y = v.eye.y - 0.15; g.from.z = v.eye.z; lob(v.look, g.v); }
      this.heft(v, 0);
    }
    const works = v.net.voyage.works;
    let any = false;
    for (let i = 0; i < works.length; i++) {
      const w = works[i];
      if (w.kind === WORK.CHOIR) this.glow(v, w);
      if (w.kind !== WORK.KEG || v.t < w.from) continue;
      let g = this.kegs.find((o) => o.on && (o.work === i || (o.work < 0 && o.sure && o.slot === w.slot && (o.id & 255) === w.n)));
      // One that was already lying there when we came.
      if (!g) { g = this.cast(w.slot, w.from); if (!g) continue; g.id = w.n; g.sure = true; }
      if (g.work < 0) this.bite(v, g);
      g.work = i;
    }
    for (let i = 0; i < KEGS; i++) { const g = this.kegs[i]; if (g.on) { any = true; this.show(v, g, i); } }
    if (this.casks) this.casks.visible = any;
    this.rings.visible = any;
    if (any) { if (this.casks) this.casks.instanceMatrix.needsUpdate = true; this.rings.instanceMatrix.needsUpdate = true; }
  }
  /** It has stuck: a wet smack, so that everybody aboard looks round. */
  private bite(v: View, g: Keg): void {
    g.hop = 0;
    v.audio.play(g.at.distanceTo(v.camera.position), 26, (n, a) => { a.tone(0.5 * n, 260, 70, 0.14, 0, 'triangle'); a.hiss(0.5 * n, 1500, 300, 0.12); a.hiss(0.22 * n, 5200, 6800, 0.9, 0.05, 'highpass'); });
  }
  private show(v: View, g: Keg, i: number): void {
    const { p, q, m, s } = this, w = g.work >= 0 ? v.net.voyage.works[g.work] : undefined, live = w?.kind === WORK.KEG && w.n === (g.id & 255);
    let ring = 0;
    if (g.work >= 0 && !live) { g.on = false; this.casks?.setMatrixAt(i, GONE); this.rings.setMatrixAt(i, GONE); return; }
    if (live) {
      this.lie(v, w, p);
      // Heaved over the side: it goes in an arc, not in a blink.
      if (g.hop <= 0 && g.tick > 0 && p.distanceToSquared(g.at) > 6) { g.hop = 1; g.was.copy(g.at); }
      if (g.hop > 0) { g.hop -= v.dt / 0.75; const k = 1 - Math.max(0, g.hop); p.lerpVectors(g.was, this.s.copy(p), k); p.y += Math.sin(Math.PI * k) * 2.6; if (g.hop <= 0) v.spray.splash(p.x, p.y, p.z, 4, 24); }
      g.at.copy(p);
      const left = Math.max(0, w.until - 0.5 - v.t), near = 1 - Math.min(1, left / 6);
      // It ticks faster and faster.
      if ((g.tick -= v.dt) <= 0) { g.tick = 0.09 + left * 0.085; v.audio.play(p.distanceTo(v.camera.position), 16, (n, a) => { a.tone(0.2 * n, 1500 + near * 900, 1300 + near * 900, 0.05, 0, 'square'); a.hiss(0.14 * n, 5000, 7000, 0.08, 0, 'highpass'); }); }
      const beat = 0.5 + 0.5 * Math.sin(v.clock * (7 + near * 26)), swell = SIZE * (1 + near * near * 0.16 * beat);
      m.compose(p, q.setFromAxisAngle(UP, g.spin).premultiply(this.tilt).multiply(LYING), s.setScalar(swell));
      // On the deck or the sand it is plain how far to run.
      ring = g.hop > 0 ? 0 : STICKY.reach * (0.98 + 0.02 * beat);
      this.sparks(v, p, 1 + near * 2);
    } else {
      const since = v.t - g.born, age = since - g.late * Math.min(1, since / 0.5);
      if (since > 6 || (!g.sure && since > WAITS)) { g.on = false; this.casks?.setMatrixAt(i, GONE); this.rings.setMatrixAt(i, GONE); return; }
      lobbed(g.from, g.v, Math.max(0, age), this.a);
      p.set(this.a.x, this.a.y, this.a.z);
      // What the server has found wood in the way of does not sail on through it while the word is under way.
      const sea = v.sea.height(p.x, p.z); if (p.y < sea) p.y = sea;
      g.at.copy(p);
      m.compose(p, q.setFromEuler(this.e.set(g.spin + age * 11, Math.atan2(g.v.x, g.v.z), 0)), s.setScalar(SIZE * Math.min(1, 0.35 + age * 4)));
      this.sparks(v, p, 1.6);
    }
    this.casks?.setMatrixAt(i, m);
    this.rings.setMatrixAt(i, ring ? m.compose(p.setY(p.y - 0.12), this.tilt, s.setScalar(ring)) : GONE);
  }
  /** Where one lies, and how that place is tipped. */
  private lie(v: View, w: Work, out: THREE.Vector3): void {
    const { a, tilt } = this;
    tilt.identity();
    // On Rook's back it goes where Rook is drawn.
    for (let i = 0; i < BODIES; i++) {
      const p = i === v.net.slot ? v.net.self : v.net.mateAt(i);
      if (!p || p.hero !== HERO.ROOK || p.frame !== w.frame || Math.abs(p.x - w.x) + Math.abs(p.y + 1.1 - w.y) + Math.abs(p.z - w.z) > 1) continue;
      if (i === v.net.slot) out.copy(v.feet); else out.copy(v.crew[i].group.position);
      out.y += 1.1;
      return;
    }
    if (onShip(w.frame) || onFoe(w.frame)) {
      const pose = onShip(w.frame) ? v.pose : v.fight.foes[foeOf(w.frame)].pose;
      shipToWorld(pose, w.x, w.y, w.z, a); tilt.setFromEuler(this.e.set(pose.pitch, pose.heading, pose.roll));
      out.set(a.x, a.y, a.z);
    } else out.set(w.x, w.frame === FRAME.WATER ? v.sea.height(w.x, w.z) + 0.1 : w.y, w.z);
  }
  /** The fuse, seen from another ship. */
  private sparks(v: View, p: THREE.Vector3, much: number): void {
    const r = Math.random, wide = Math.max(1, p.distanceTo(v.camera.position) * 0.03);
    for (let n = r() < v.dt * 42 * much ? 1 : 0; n > 0; n--) v.fight.fx.puffAt(p.x + (r() - 0.5) * 0.12, p.y + 0.3, p.z + (r() - 0.5) * 0.12, (r() - 0.5) * 2.6, 1.6 + r() * 2.6, (r() - 0.5) * 2.6, 0.07 * wide, 0.3 + r() * 0.2, 1, 1);
    if (r() < v.dt * 9) v.fight.fx.puffAt(p.x, p.y + 0.35, p.z, 0.3, 1.2, 0.2, 0.12, 1.1, -0.2, 0.35);
  }
  /** While the choir sings, every muzzle on that side glows and spits embers. */
  private glow(v: View, w: Work): void {
    const r = Math.random;
    for (const c of v.def.cannons) {
      if (c.side !== w.yaw || c.kind === 'mortar' || r() > v.dt * 26) continue;
      shipToWorld(v.pose, c.x + c.side * 1.5, v.def.deck + 0.68, c.z, this.a);
      v.fight.fx.puffAt(this.a.x, this.a.y, this.a.z, (r() - 0.5) * 0.8, 1.2 + r() * 2.2, (r() - 0.5) * 0.8, 0.1 + r() * 0.1, 0.5 + r() * 0.5, 1, 1);
    }
  }
}
/** On its side, with its middle where the place is. */
const LYING = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
