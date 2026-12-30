import * as THREE from 'three';
import {
  BODIES, FOE_MEN, LINES, RAIDER, WORK, clamp, deckHeight, foeOf, FRAME, HERO, STATION, aimHook, hullHalfWidth, railTop, worldToShip, hookFlight, noCatch, onFoe, onShip, shipToWorld,
  type Catch, type Pose, type Vec3, type Work,
} from '@dreadmates/shared';
import type { Net } from '../net.ts';
import { Builder } from '../scene/build.ts';
import { surface } from '../scene/water.ts';
import { C, S } from '../timeline.ts';
import type { HeroView, View } from './part.ts';

/** Points along one rope, and seconds a hook takes to come back. */
const BEADS = 14, BACK = 0.22;
/** `n` steps of flight, then where it holds: a place in a ship's or the world's space (`frame`), something afloat, or somebody. -1 is empty air. */
interface Thrown { on: boolean; age: number; flight: number; frame: number; at: THREE.Vector3; item: number; mate: number; man: number; hook: number; back: number; rung: boolean }

/** Ropes and hooks, and the mark on whatever the next one would catch. */
export class RookView implements HeroView {
  readonly group = new THREE.Group();
  private ropes: Thrown[] = Array.from({ length: BODIES }, () => ({ on: false, age: 0, flight: 0, frame: 0, at: new THREE.Vector3(), item: -1, mate: -1, man: -1, hook: 0, back: 0, rung: false }));
  private line: THREE.Mesh; private spots = new Float32Array(BODIES * BEADS * 2 * 3); private hooks: THREE.InstancedMesh;
  private mark: THREE.Sprite;
  /** All Aboard: stout cable in short pieces, and an iron claw on the end of each. */
  private cable: THREE.InstancedMesh; private claws: THREE.InstancedMesh;
  /** Seconds since each line was cut, and where its ends were. */
  private cut = LINES.at.map(() => 9); private held = 0; private ends = LINES.at.map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }));
  private caught = noCatch(); private seen: Catch | undefined; private threw = -9;
  private from = new THREE.Vector3(); private to = new THREE.Vector3(); private p = new THREE.Vector3(); private side = new THREE.Vector3(); private last = new THREE.Vector3();
  private m = new THREE.Matrix4(); private qt = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private one = new THREE.Vector3(1, 1, 1); private a: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.spots, 3).setUsage(THREE.DynamicDrawUsage));
    for (let r = 0; r < BODIES; r++) for (let i = 0; i < BEADS - 1; i++) { const o = (r * BEADS + i) * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    g.setIndex(index);
    // The same shader as the marks for bailing.
    this.line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9a7a4e, transparent: true, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    const b = new Builder();
    b.color(0x3c3d42); b.bar([0, 0, -0.1], [0, 0, 0.16], 0.022, 0.022, 6);
    for (let i = 0; i < 3; i++) { const t = i * 2.094, x = Math.sin(t), y = Math.cos(t); b.bar([0, 0, 0.16], [x * 0.13, y * 0.13, 0.12], 0.022, 0.018, 5); b.bar([x * 0.13, y * 0.13, 0.12], [x * 0.17, y * 0.17, 0], 0.018, 0.004, 5); }
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
    this.hooks = new THREE.InstancedMesh(b.build(false), iron, BODIES);
    const s = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = s.getContext('2d')!;
    for (const [c, k] of [['#1c0f08cc', 9], ['#ffd27a', 4.5]] as const) { x.strokeStyle = c; x.lineWidth = k; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32, 32, 22, i * 1.571 + 0.35, i * 1.571 + 1.22); x.stroke(); } }
    const rope = new Builder();
    rope.color(0xb08a55); rope.bar([0, 0, 0], [0, 0, 1], 0.09, 0.09, 7, false);
    this.cable = new THREE.InstancedMesh(rope.build(false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), LINES.at.length * PIECES);
    this.claws = new THREE.InstancedMesh(b.build(false), iron, LINES.at.length);
    for (const o of [this.cable, this.claws]) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.visible = false; o.castShadow = true; this.group.add(o); }
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(s), depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }));
    this.mark.scale.setScalar(0.05); this.mark.renderOrder = 20;
    for (const o of [this.line, this.hooks]) { o.frustumCulled = false; o.visible = false; }
    this.mark.visible = false;
    this.group.add(this.line, this.hooks, this.mark);
  }

  /** Before play: iron and cable are lit like everything else. */
  make(env: View['env']): void { for (const o of [this.hooks, this.cable]) surface(o.material as THREE.MeshStandardMaterial, env); }

  /** The word on a throw. Our own is already in the air. */
  told(k: string, m: any, v: View): void {
    if (k !== 'hook') return this.news(k, m, v);
    const r = this.ropes[m.slot], ours = m.slot === v.net.slot && r.on && v.clock - this.threw < 1.2;
    if (!ours) { this.cast(r, m.n / 60); if (m.slot !== v.net.slot) v.audio.fling(12); }
    r.frame = m.frame; r.at.set(m.x, m.y, m.z); r.item = m.item; r.mate = m.mate; r.man = m.man ?? -1; r.hook = m.hook;
    if (ours) r.flight = Math.max(r.age + 0.03, m.n / 60);
  }
  private cast(r: Thrown, flight: number): void { r.on = true; r.age = r.back = 0; r.flight = flight; r.rung = false; }

  draw(v: View): void {
    const { net, sea, eye, look } = v, me = net.self, T = net.timeline.now, loot = net.voyage.loot;
    // What the hook would catch, by the server's own rule.
    this.seen ??= { def: v.def, pose: v.pose, foes: [], trim: 0, afloat: true, loot, swimmers: { [Symbol.iterator]: () => net.voyage.players.values() }, level: (x, z) => sea.height(x, z), men: (fn) => this.each(v, fn) };
    const q = this.seen; q.def = v.def; q.loot = loot; q.trim = T[S.trim]; q.afloat = T[S.flood] < 1;
    // Theirs too, while they sail and once they have struck, but not when they are going down.
    for (const f of v.fight.foes) { const o = (q.foes[f.id] ??= { trim: 0 }); o.pose = f.boardable(T) ? f.pose : undefined; o.trim = T[S.ftrim + f.o]; }
    const got = me.hero === HERO.ROOK && (v.ready || v.press) && aimHook(q, me, eye, look, this.caught);
    this.mark.visible = got;
    if (got) this.mark.position.set(this.caught.at.x, this.caught.at.y, this.caught.at.z);
    if (v.press && me.hero === HERO.ROOK) {
      const r = this.ropes[net.slot], c = this.caught;
      this.threw = v.clock;
      this.cast(r, got ? hookFlight(c.far) / 60 : 0.3);
      r.frame = got ? c.frame : -1; r.item = got ? c.item : -1; r.mate = got ? c.mate : -1; r.man = got ? c.man : -1; r.hook = got ? c.hook : 0;
      if (got) r.at.set(c.x, c.y, c.z); else r.at.set(eye.x + look.x * 19, eye.y + look.y * 19, eye.z + look.z * 19);
      v.audio.fling(0);
    }
    this.throws(v);
    this.lines(v);
  }

  private throws(v: View): void {
    const { net, camera, crew, feet, first, dt } = v, T = net.timeline.now, { from, to, p, side } = this;
    let any = false;
    for (let i = 0; i < BODIES; i++) {
      const r = this.ropes[i], o = i * BEADS * 6;
      if (!r.on) { this.spots.fill(0, o, o + BEADS * 6); this.hooks.setMatrixAt(i, GONE); continue; }
      any = true;
      r.age += dt;
      const mine = i === net.slot, station = mine ? net.self.station : T[S.crew + i * C.size + C.station];
      // Where it holds, wherever that has got to.
      this.holds(r, v, to);
      if (mine && first) from.set(0.24, -0.3, -0.45).applyMatrix4(camera.matrixWorld);
      else if (crew[i].group.visible) crew[i].hand.getWorldPosition(from);
      else from.copy(mine ? feet : crew[i].group.position);
      const k = Math.min(1, r.age / r.flight);
      if (k >= 1 && !r.rung) { r.rung = true; if (r.frame >= 0) v.audio.bite(to.distanceTo(camera.position)); }
      // It comes home once nobody hangs from it and nothing is left to pull.
      const busy = r.hook ? station === STATION.ROPE || r.age < r.flight + 0.12 + (mine ? net.ping / 1000 : 0) : r.item >= 0 ? this.towing(net, r) : r.mate >= 0 ? this.adrift(net, r) : r.man >= 0 && r.age < r.flight + 0.55;
      if (k >= 1 && !busy) { r.back += dt / BACK; if (r.back >= 1) r.on = false; }
      const reach = k * (1 - Math.min(1, r.back));
      p.lerpVectors(from, to, reach);
      to.copy(p);
      const far = from.distanceTo(to), taut = r.hook && k >= 1 && !r.back, sag = taut ? 0 : Math.min(1.4, far * 0.09) * (k < 1 ? 1 : 0.6);
      side.subVectors(to, from).cross(this.last.subVectors(camera.position, from)).normalize();
      for (let n = 0; n < BEADS; n++) {
        const s = n / (BEADS - 1), y = -sag * 4 * s * (1 - s) + (k < 1 ? Math.sin(s * 19 - r.age * 40) * 0.05 * s : 0);
        p.lerpVectors(from, to, s); p.y += y;
        const off = p.distanceTo(camera.position), wide = Math.min(0.011 * off, Math.max(0.017, 0.0011 * off)), at = o + n * 6;
        this.spots[at] = p.x + side.x * wide; this.spots[at + 1] = p.y + side.y * wide; this.spots[at + 2] = p.z + side.z * wide;
        this.spots[at + 3] = p.x - side.x * wide; this.spots[at + 4] = p.y - side.y * wide; this.spots[at + 5] = p.z - side.z * wide;
      }
      this.m.lookAt(to, from, this.up); this.qt.setFromRotationMatrix(this.m);
      this.hooks.setMatrixAt(i, this.m.compose(to, this.qt, this.one));
    }
    this.line.visible = this.hooks.visible = any;
    if (!any) return;
    this.line.geometry.attributes.position.needsUpdate = true;
    this.hooks.instanceMatrix.needsUpdate = true;
  }
  private holds(r: Thrown, v: View, out: THREE.Vector3): void {
    const { net, pose, fight, sea, crew } = v;
    if (r.item >= 0) { const l = net.voyage.loot[r.item]; if (l.frame === FRAME.WATER) { out.set(l.x, sea.height(l.x, l.z) + 0.25, l.z); r.at.copy(out); } else out.copy(r.at); return; }
    if (r.mate >= 0) { const g = crew[r.mate]?.group; if (g) { out.copy(g.position); out.y += 1.1; r.at.copy(out); } else out.copy(r.at); return; }
    if (r.man >= 0) { if (this.place(v, r.man, out)) r.at.copy(out); else out.copy(r.at); return; }
    if (onShip(r.frame) || onFoe(r.frame)) { shipToWorld(onShip(r.frame) ? pose : fight.foes[foeOf(r.frame)].pose, r.at.x, r.at.y, r.at.z, this.a); out.set(this.a.x, this.a.y, this.a.z); return; }
    out.copy(r.at);
  }
  /** Everybody the hook might take by the belt, numbered as the server numbers them. */
  private each(v: View, fn: (id: number, x: number, y: number, z: number) => void): void {
    for (const f of v.fight.foes) if (f.seen) for (let i = 0; i < FOE_MEN; i++) if (f.men.bits >> i & 1 && this.place(v, f.id * FOE_MEN + i, this.last)) fn(f.id * FOE_MEN + i, this.last.x, this.last.y, this.last.z);
    const g = v.guards;
    g?.meshes.forEach((m, i) => { if (!g.dead(i)) { const o = m.group.position; fn(100 + i, o.x, o.y + 0.9, o.z); } });
  }
  private place(v: View, man: number, out: THREE.Vector3): boolean {
    if (man >= 100) { const g = v.guards?.meshes[man - 100]?.group.position; if (!g) return false; out.set(g.x, g.y + 0.9, g.z); return true; }
    const f = v.fight.foes[Math.floor(man / FOE_MEN)], at = f?.crew[man % FOE_MEN]?.group.position;
    if (!at) return false;
    shipToWorld(f.pose, at.x, at.y + 0.9, at.z, this.a); out.set(this.a.x, this.a.y, this.a.z);
    return true;
  }

  // Boots, belts and cable.

  private news(k: string, m: any, v: View): void {
    const { audio, fight } = v, c = v.camera.position, far = m.x === undefined ? 8 : Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z), near = Math.max(0, 1 - far / 18), r = Math.random;
    if (k === 'boots') {
      for (let i = 0; i < 14; i++) { const g = i * 0.449, s = 4 + r() * 2; fight.fx.puffAt(m.x, m.y + 0.12, m.z, Math.sin(g) * s, 0.5, Math.cos(g) * s, 0.24, 0.7 + r() * 0.3, 0, 0.55); }
      audio.play(far, 26, (n, a) => { a.tone(1 * n, 120, 38, 0.3); a.hiss(0.5 * n, 1300, 160, 0.2); if (m.n) { a.tone(0.5 * n, 260, 90, 0.12, 0.02, 'triangle'); a.hiss(0.45 * n, 2600, 500, 0.09, 0.02); } });
      fight.shake = Math.max(fight.shake, near * (m.n ? 0.75 : 0.4));
    } else if (k === 'overboard') {
      const f = fight.foes[m.foe]; f?.men.overboard(m.man, m.dx, m.dz, (f.men.over[m.man] ? v.pose : f.pose).heading);
      audio.play(far, 34, (n, a) => { a.tone(0.3 * n, 420, 760, 0.25, 0, 'sawtooth'); a.tone(0.34 * n, 740, 210, 0.95, 0.22, 'sawtooth'); a.hiss(0.14 * n, 1500, 700, 1, 0.1, 'bandpass'); }, true);
      this.drops.push({ x: m.x + m.dx * 7.5, z: m.z + m.dz * 7.5, left: 1.05 });
    } else if (k === 'cut') {
      const o = this.ropes[m.slot]; o.hook = 0; o.back = Math.max(o.back, 0.01);
      audio.play(6, 14, (n, a) => { a.hiss(0.5 * n, 5200, 1800, 0.06, 0, 'highpass'); a.tone(0.4 * n, 900, 180, 0.12, 0, 'triangle'); });
    } else if (k === 'chopped') { this.cut[m.i] = 0; audio.play(10, 30, (n, a) => { a.tone(0.6 * n, 700, 110, 0.18, 0, 'triangle'); a.hiss(0.5 * n, 4200, 900, 0.1); a.tone(0.3 * n, 95, 60, 0.5, 0.05, 'sawtooth'); }); }
    else if (k === 'crunch') {
      const d = v.def, p = this.a;
      for (const z of [-4, -1.5, 1, 3.5]) { shipToWorld(v.pose, m.side * (hullHalfWidth(d, z) + 0.3), d.deck, z, p); fight.fx.splinters(p, 0, 0, 9); v.spray.splash(p.x, v.sea.height(p.x, p.z), p.z, 6, 14); }
      fight.shake = 1.1;
      audio.crash(3); audio.play(3, 50, (n, a) => { a.tone(1 * n, 74, 30, 0.8); a.tone(0.3 * n, 60, 96, 0.8, 0.12, 'sawtooth'); });
    }
  }
  /** Where a man comes down in the sea, a moment after he left the deck. */
  private drops: { x: number; z: number; left: number }[] = [];

  private lines(v: View): void {
    for (let i = this.drops.length - 1; i >= 0; i--) if ((this.drops[i].left -= v.dt) <= 0) { const [o] = this.drops.splice(i, 1), y = v.sea.height(o.x, o.z); v.spray.splash(o.x, y, o.z, 6, 34); v.wake.puck(o.x, o.z, 0, 0, 1.4, 1, 2); v.audio.splash(Math.hypot(o.x - v.camera.position.x, o.z - v.camera.position.z)); }
    const works = v.net.voyage.works; let w: Work | undefined;
    for (let i = 0; i < works.length; i++) if (works[i].kind === WORK.LINES && v.t >= works[i].from) w = works[i];
    if (w && !this.held) { this.cut.fill(9); v.audio.fling(2); v.audio.play(4, 40, (n, a) => { for (let i = 0; i < 3; i++) { a.hiss(0.5 * n, 500, 3000, 0.3, i * 0.12, 'bandpass'); a.tone(0.5 * n, 150, 60, 0.2, i * 0.12, 'triangle'); } }); this.age = 0; }
    this.held = w ? 1 : 0; this.age += v.dt;
    let any = false;
    for (let i = 0; i < LINES.at.length; i++) {
      const whole = w && w.n >> i & 1;
      if (whole) { this.moor(v, w!, i); this.cut[i] = 0; any = true; this.stretch(v, i, clamp((this.age - i * 0.12) / 0.4, 0, 1), 0); }
      else if ((this.cut[i] += v.dt) < 0.9) { any = true; this.stretch(v, i, 1, this.cut[i] / 0.9); }
      else { for (let n = 0; n < PIECES; n++) this.cable.setMatrixAt(i * PIECES + n, GONE); this.claws.setMatrixAt(i, GONE); }
    }
    this.cable.visible = this.claws.visible = any;
    if (any) this.cable.instanceMatrix.needsUpdate = this.claws.instanceMatrix.needsUpdate = true;
  }
  private age = 0;
  /** The two ends of a line: from our rail to hers, or from Rook to whatever it holds ashore. */
  private moor(v: View, w: Work, i: number): void {
    const { a, b } = this.ends[i], p = this.a, z = LINES.at[i] * v.def.fit;
    if (!onFoe(w.frame)) {
      const g = v.crew[w.slot].group.position, t = i * 2.1, by = w.slot === v.net.slot ? v.feet : g;
      a.set(by.x, by.y + 1, by.z); b.set(w.x + Math.sin(t) * 0.5, w.y + 0.3 + i * 0.35, w.z + Math.cos(t) * 0.5);
      return;
    }
    const her = v.fight.foes[foeOf(w.frame)].pose, d = v.def;
    shipToWorld(v.pose, w.yaw * hullHalfWidth(d, z), railTop(d, z), z, p); a.set(p.x, p.y, p.z);
    // Over the rail she shows us, at the place that lies nearest.
    const l = worldToShip(her, p.x, p.y, p.z, p), side = this.across(her, v.pose), at = clamp(l.z, RAIDER.stern + 1.5, RAIDER.bow - 2.5);
    shipToWorld(her, side * hullHalfWidth(RAIDER, at), deckHeight(RAIDER, at) + RAIDER.rail, at, p); b.set(p.x, p.y, p.z);
  }
  private across(her: Pose, ours: Pose): number { return (ours.x - her.x) * Math.cos(her.heading) - (ours.z - her.z) * Math.sin(her.heading) < 0 ? -1 : 1; }
  /** Drawn from `a` towards `b`, `k` of the way there, sagging less as it comes taut. Once cut it falls. */
  private stretch(v: View, i: number, k: number, fallen: number): void {
    const { a, b } = this.ends[i], { p, side: q, m, qt } = this, far = a.distanceTo(b) * k, sag = (k < 1 ? far * 0.12 : far * 0.02 + Math.sin(v.clock * 31 + i) * 0.02) + fallen * fallen * 6;
    const spot = (s: number, out: THREE.Vector3): THREE.Vector3 => { out.lerpVectors(a, b, s * k); out.y -= sag * 4 * s * (1 - s) + (fallen ? fallen * fallen * 5 * s : 0); return out; };
    spot(0, p);
    for (let n = 0; n < PIECES; n++) {
      spot((n + 1) / PIECES, q);
      this.m.lookAt(q, p, this.up); qt.setFromRotationMatrix(m);
      this.cable.setMatrixAt(i * PIECES + n, m.compose(p, qt, this.last.set(1, 1, p.distanceTo(q) * 1.02)));
      p.copy(q);
    }
    this.claws.setMatrixAt(i, m.compose(p, qt, this.last.setScalar(fallen ? 0.001 : 2.6)));
  }
  private towing(net: Net, r: Thrown): boolean { const l = net.voyage.loot[r.item]; return l.kind > 0 && l.by === 0 && l.frame === FRAME.WATER && r.age < r.flight + 5; }
  private adrift(net: Net, r: Thrown): boolean { return net.timeline.now[S.crew + r.mate * C.size + C.frame] === FRAME.WATER && r.age < r.flight + 5; }
}
/** Straight pieces in one cable. */
const PIECES = 9;
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
