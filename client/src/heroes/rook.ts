import * as THREE from 'three';
import {
  BODIES, foeOf, FRAME, HERO, STATION, aimHook, hookFlight, noCatch, onFoe, onShip, shipToWorld,
  type Catch, type Vec3,
} from '@dreadmates/shared';
import type { Net } from '../net.ts';
import { Builder } from '../scene/build.ts';
import { C, S } from '../timeline.ts';
import type { HeroView, View } from './part.ts';

/** Points along one rope, and seconds a hook takes to come back. */
const BEADS = 14, BACK = 0.22;
/** `n` steps of flight, then where it holds: a place in a ship's or the world's space (`frame`), something afloat, or somebody. -1 is empty air. */
interface Thrown { on: boolean; age: number; flight: number; frame: number; at: THREE.Vector3; item: number; mate: number; hook: number; back: number; rung: boolean }

/** Ropes and hooks, and the mark on whatever the next one would catch. */
export class RookView implements HeroView {
  readonly group = new THREE.Group();
  private ropes: Thrown[] = Array.from({ length: BODIES }, () => ({ on: false, age: 0, flight: 0, frame: 0, at: new THREE.Vector3(), item: -1, mate: -1, hook: 0, back: 0, rung: false }));
  private line: THREE.Mesh; private spots = new Float32Array(BODIES * BEADS * 2 * 3); private hooks: THREE.InstancedMesh;
  private mark: THREE.Sprite;
  private caught = noCatch(); private seen: Catch | undefined; private threw = -9;
  private from = new THREE.Vector3(); private to = new THREE.Vector3(); private p = new THREE.Vector3(); private side = new THREE.Vector3(); private last = new THREE.Vector3();
  private m = new THREE.Matrix4(); private qt = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private one = new THREE.Vector3(1, 1, 1); private a: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.spots, 3).setUsage(THREE.DynamicDrawUsage));
    for (let r = 0; r < BODIES; r++) for (let i = 0; i < BEADS - 1; i++) { const o = (r * BEADS + i) * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    g.setIndex(index);
    this.line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9a7a4e, side: THREE.DoubleSide }));
    const b = new Builder();
    b.color(0x3c3d42); b.bar([0, 0, -0.1], [0, 0, 0.16], 0.022, 0.022, 6);
    for (let i = 0; i < 3; i++) { const t = i * 2.094, x = Math.sin(t), y = Math.cos(t); b.bar([0, 0, 0.16], [x * 0.13, y * 0.13, 0.12], 0.022, 0.018, 5); b.bar([x * 0.13, y * 0.13, 0.12], [x * 0.17, y * 0.17, 0], 0.018, 0.004, 5); }
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
    this.hooks = new THREE.InstancedMesh(b.build(false), iron, BODIES);
    const s = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = s.getContext('2d')!;
    for (const [c, k] of [['#1c0f08cc', 9], ['#ffd27a', 4.5]] as const) { x.strokeStyle = c; x.lineWidth = k; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32, 32, 22, i * 1.571 + 0.35, i * 1.571 + 1.22); x.stroke(); } }
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(s), depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }));
    this.mark.scale.setScalar(0.05); this.mark.renderOrder = 20;
    for (const o of [this.line, this.hooks]) { o.frustumCulled = false; o.visible = false; }
    this.mark.visible = false;
    this.group.add(this.line, this.hooks, this.mark);
  }

  /** The word on a throw. Our own is already in the air. */
  told(_k: string, m: any, v: View): void {
    const r = this.ropes[m.slot], ours = m.slot === v.net.slot && r.on && v.clock - this.threw < 1.2;
    if (!ours) { this.cast(r, m.n / 60); if (m.slot !== v.net.slot) v.audio.fling(12); }
    r.frame = m.frame; r.at.set(m.x, m.y, m.z); r.item = m.item; r.mate = m.mate; r.hook = m.hook;
    if (ours) r.flight = Math.max(r.age + 0.03, m.n / 60);
  }
  private cast(r: Thrown, flight: number): void { r.on = true; r.age = r.back = 0; r.flight = flight; r.rung = false; }

  draw(v: View): void {
    const { net, sea, eye, look } = v, me = net.self, T = net.timeline.now, loot = net.voyage.loot;
    // What the hook would catch, by the server's own rule.
    this.seen ??= { def: v.def, pose: v.pose, foes: [], trim: 0, afloat: true, loot, swimmers: { [Symbol.iterator]: () => net.voyage.players.values() }, level: (x, z) => sea.height(x, z) };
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
      r.frame = got ? c.frame : -1; r.item = got ? c.item : -1; r.mate = got ? c.mate : -1; r.hook = got ? c.hook : 0;
      if (got) r.at.set(c.x, c.y, c.z); else r.at.set(eye.x + look.x * 19, eye.y + look.y * 19, eye.z + look.z * 19);
      v.audio.fling(0);
    }
    this.throws(v);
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
      const busy = r.hook ? station === STATION.ROPE || r.age < r.flight + 0.12 + (mine ? net.ping / 1000 : 0) : r.item >= 0 ? this.towing(net, r) : r.mate >= 0 ? this.adrift(net, r) : false;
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
  private holds(r: Thrown, { net, pose, fight, sea, crew }: View, out: THREE.Vector3): void {
    if (r.item >= 0) { const l = net.voyage.loot[r.item]; if (l.frame === FRAME.WATER) { out.set(l.x, sea.height(l.x, l.z) + 0.25, l.z); r.at.copy(out); } else out.copy(r.at); return; }
    if (r.mate >= 0) { const g = crew[r.mate]?.group; if (g) { out.copy(g.position); out.y += 1.1; r.at.copy(out); } else out.copy(r.at); return; }
    if (onShip(r.frame) || onFoe(r.frame)) { shipToWorld(onShip(r.frame) ? pose : fight.foes[foeOf(r.frame)].pose, r.at.x, r.at.y, r.at.z, this.a); out.set(this.a.x, this.a.y, this.a.z); return; }
    out.copy(r.at);
  }
  private towing(net: Net, r: Thrown): boolean { const l = net.voyage.loot[r.item]; return l.kind > 0 && l.by === 0 && l.frame === FRAME.WATER && r.age < r.flight + 5; }
  private adrift(net: Net, r: Thrown): boolean { return net.timeline.now[S.crew + r.mate * C.size + C.frame] === FRAME.WATER && r.age < r.flight + 5; }
}
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
