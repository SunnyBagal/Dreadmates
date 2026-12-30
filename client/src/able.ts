import * as THREE from 'three';
import {
  BODIES, COOL, EYE, FRAME, HERO, SLAP, STATION, aimAt, aimHook, aimPatch, coolOf, foeOf, hookFlight, isUnder, noCatch, onFoe, onShip, primed, shipToWorld, worldY,
  type Catch, type Pose, type Sea, type ShipDef, type Vec3,
} from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import { ABLE } from './choose.ts';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import { port } from './look.ts';
import type { Net } from './net.ts';
import { Builder } from './scene/build.ts';
import type { CrewMesh } from './scene/crew.ts';
import type { Underworld } from './scene/deep.ts';
import type { Spray } from './scene/spray.ts';
import type { Wake } from './scene/wake.ts';
import { C, S } from './timeline.ts';

/** Points along one rope, and seconds a hook takes to come back. */
const BEADS = 14, BACK = 0.22;
/** `n` steps of flight, then where it holds: a place in a ship's or the world's space (`frame`), something afloat, or somebody. -1 is empty air. */
interface Thrown { on: boolean; age: number; flight: number; frame: number; at: THREE.Vector3; item: number; mate: number; hook: number; back: number; rung: boolean }
interface Board { on: boolean; age: number; from: THREE.Vector3; hole: number }

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** The four abilities as they are seen, heard and offered on the display. What they do is in the shared rules and on the server. */
export class Abilities {
  readonly group = new THREE.Group();
  private ropes: Thrown[] = Array.from({ length: BODIES }, () => ({ on: false, age: 0, flight: 0, frame: 0, at: new THREE.Vector3(), item: -1, mate: -1, hook: 0, back: 0, rung: false }));
  private boards: Board[] = Array.from({ length: 4 }, () => ({ on: false, age: 0, from: new THREE.Vector3(), hole: 0 }));
  private line: THREE.Mesh; private spots = new Float32Array(BODIES * BEADS * 2 * 3); private hooks: THREE.InstancedMesh; private planks: THREE.InstancedMesh;
  private mark: THREE.Sprite;
  private box = document.createElement('div');
  private dial: { box: HTMLElement; wait(left: number): void } | undefined; private hero = 0; private lit = '';
  private caught = noCatch(); private seen: Catch | undefined; private held = false;
  private from = new THREE.Vector3(); private to = new THREE.Vector3(); private p = new THREE.Vector3(); private side = new THREE.Vector3(); private last = new THREE.Vector3(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  private one = new THREE.Vector3(1, 1, 1); private e = new THREE.Euler(); private a = vec(); private eye = vec(); private dir = vec(); private look = new THREE.Vector3();
  private spare = 0; private threw = -9; private clock = 0;
  private audio: Audio; private spray: Spray; private wake!: Wake; private depths: Underworld;

  constructor(audio: Audio, spray: Spray, depths: Underworld) {
    this.audio = audio; this.spray = spray; this.depths = depths;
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
    const w = new Builder();
    w.color(0xc08a4e); for (const x of [-0.17, 0, 0.17]) w.boxAt(0.16, 0.6, 0.04, x, 0, 0); w.color(0x8a5c30); for (const y of [-0.2, 0.2]) w.boxAt(0.54, 0.08, 0.05, 0, y, 0.035);
    this.planks = new THREE.InstancedMesh(w.build(false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 4);
    const s = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = s.getContext('2d')!;
    for (const [c, k] of [['#1c0f08cc', 9], ['#ffd27a', 4.5]] as const) { x.strokeStyle = c; x.lineWidth = k; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32, 32, 22, i * 1.571 + 0.35, i * 1.571 + 1.22); x.stroke(); } }
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(s), depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }));
    this.mark.scale.setScalar(0.05); this.mark.renderOrder = 20;
    for (const o of [this.line, this.hooks, this.planks]) { o.frustumCulled = false; o.visible = false; }
    this.mark.visible = false;
    this.group.add(this.line, this.hooks, this.planks, this.mark);
    this.box.id = 'able'; this.box.hidden = true;
    document.getElementById('hud')!.append(this.box);
  }

  /** The server's word on a throw. `slot` threw it; our own is already in the air. */
  told(type: string, m: any, net: Net): void {
    if (type === 'hook') {
      const r = this.ropes[m.slot], ours = m.slot === net.slot && r.on && this.clock - this.threw < 1.2;
      if (!ours) { this.cast(r, m.n / 60); if (m.slot !== net.slot) this.audio.fling(12); }
      r.frame = m.frame; r.at.set(m.x, m.y, m.z); r.item = m.item; r.mate = m.mate; r.hook = m.hook;
      if (ours) r.flight = Math.max(r.age + 0.03, m.n / 60);
      return;
    }
    if (m.slot === net.slot && this.clock - this.threw < 1.2) { for (const b of this.boards) if (b.on && b.age < 1) b.hole = m.hole; return; }
    this.slap(m.slot, m.hole);
  }
  private cast(r: Thrown, flight: number): void { r.on = true; r.age = r.back = 0; r.flight = flight; r.rung = false; }
  private slap(slot: number, hole: number): void {
    const b = this.boards[this.spare++ % this.boards.length], hand = this.crew[slot];
    b.on = true; b.age = 0; b.hole = hole;
    hand.hand.getWorldPosition(b.from);
  }
  private crew: CrewMesh[] = [];

  /** `feet` is where our own were drawn. `playing` is false behind a panel. */
  update(net: Net, d: ShipDef, pose: Pose, fight: Fight, sea: Sea, controls: Controls, camera: THREE.PerspectiveCamera, wake: Wake, crew: CrewMesh[], feet: THREE.Vector3, first: boolean, playing: boolean, dt: number): void {
    this.crew = crew; this.wake = wake; this.clock += dt;
    const me = net.self, T = net.timeline.now, v = net.voyage;
    if (me.hero !== this.hero) { this.hero = me.hero; this.dial = me.hero ? port(ABLE[me.hero], 'Q') : undefined; this.box.replaceChildren(...(this.dial ? [this.dial.box] : [])); }
    this.box.hidden = !this.dial;
    const cool = me.cool ?? 0;
    this.dial?.wait(cool <= COOL.tap && !(me.hero === HERO.ROOK && me.hook) ? 0 : cool / coolOf(me.hero));
    const lit = primed(me) ? 'ready' : '';
    if (lit !== this.lit) { this.lit = lit; this.box.classList.toggle('lit', lit !== ''); if (lit) this.audio.prime(); }

    // What the hook would catch, by the server's own rule.
    this.seen ??= { def: d, pose, foes: [], trim: 0, afloat: true, loot: v.loot, swimmers: { [Symbol.iterator]: () => v.players.values() }, level: (x, z) => sea.height(x, z) };
    const q = this.seen; q.def = d; q.loot = v.loot; q.trim = T[S.trim]; q.afloat = T[S.flood] < 1;
    // Theirs too, while they sail and once they have struck, but not when they are going down.
    for (const f of fight.foes) { const o = (q.foes[f.id] ??= { trim: 0 }); o.pose = f.boardable(T) ? f.pose : undefined; o.trim = T[S.ftrim + f.o]; }
    const awake = playing && net.hp > 0, press = awake && controls.tapped('KeyQ');
    this.eye.x = feet.x; this.eye.y = feet.y + EYE; this.eye.z = feet.z;
    aimAt(controls.aimYaw, controls.aimPitch, this.dir); this.look.set(this.dir.x, this.dir.y, this.dir.z);
    const ready = awake && me.hero === HERO.ROOK && me.station !== STATION.ROPE && cool === 0, got = ready && aimHook(q, me, this.eye, this.dir, this.caught);
    this.mark.visible = got;
    if (got) this.mark.position.set(this.caught.at.x, this.caught.at.y, this.caught.at.z);
    if (press && cool === 0) {
      this.threw = this.clock;
      if (ready) {
        const r = this.ropes[net.slot], c = this.caught;
        this.cast(r, got ? hookFlight(c.far) / 60 : 0.3);
        r.frame = got ? c.frame : -1; r.item = got ? c.item : -1; r.mate = got ? c.mate : -1; r.hook = got ? c.hook : 0;
        if (got) r.at.set(c.x, c.y, c.z); else r.at.set(this.eye.x, this.eye.y, this.eye.z).addScaledVector(this.look, 19);
        this.audio.fling(0);
      } else if (me.hero === HERO.TULLY && me.frame !== FRAME.LAND) {
        const hole = aimPatch(v.holes, onShip(me.frame) ? me : { x: 0, y: 0, z: 0 }, controls.yaw);
        if (hole >= 0) { this.slap(net.slot, hole); this.audio.fling(0); }
      }
    }
    const diving = me.hero === HERO.NIX && (me.knack ?? 0) > 0;
    if (diving && !this.held) this.audio.surge();
    this.held = diving;

    this.throws(net, pose, fight, sea, camera, crew, feet, first, dt);
    this.slaps(net, pose, camera, fight, dt);
    this.currents(net, sea, camera, dt);
  }

  private throws(net: Net, pose: Pose, fight: Fight, sea: Sea, camera: THREE.PerspectiveCamera, crew: CrewMesh[], feet: THREE.Vector3, first: boolean, dt: number): void {
    const T = net.timeline.now, { from, to, p, side } = this;
    let any = false;
    for (let i = 0; i < BODIES; i++) {
      const r = this.ropes[i], o = i * BEADS * 6;
      if (!r.on) { this.spots.fill(0, o, o + BEADS * 6); this.hooks.setMatrixAt(i, GONE); continue; }
      any = true;
      r.age += dt;
      const mine = i === net.slot, station = mine ? net.self.station : T[S.crew + i * C.size + C.station];
      // Where it holds, wherever that has got to.
      this.holds(r, net, pose, fight, sea, to);
      if (mine && first) from.set(0.24, -0.3, -0.45).applyMatrix4(camera.matrixWorld);
      else if (crew[i].group.visible) crew[i].hand.getWorldPosition(from);
      else from.copy(mine ? feet : crew[i].group.position);
      const k = Math.min(1, r.age / r.flight);
      if (k >= 1 && !r.rung) { r.rung = true; if (r.frame >= 0) this.audio.bite(to.distanceTo(camera.position)); }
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
      this.m.lookAt(to, from, this.up); this.q.setFromRotationMatrix(this.m);
      this.hooks.setMatrixAt(i, this.m.compose(to, this.q, this.one));
    }
    this.line.visible = this.hooks.visible = any;
    if (!any) return;
    this.line.geometry.attributes.position.needsUpdate = true;
    this.hooks.instanceMatrix.needsUpdate = true;
  }
  private holds(r: Thrown, net: Net, pose: Pose, fight: Fight, sea: Sea, out: THREE.Vector3): void {
    if (r.item >= 0) { const l = net.voyage.loot[r.item]; if (l.frame === FRAME.WATER) { out.set(l.x, sea.height(l.x, l.z) + 0.25, l.z); r.at.copy(out); } else out.copy(r.at); return; }
    if (r.mate >= 0) { const g = this.crew[r.mate]?.group; if (g) { out.copy(g.position); out.y += 1.1; r.at.copy(out); } else out.copy(r.at); return; }
    if (onShip(r.frame) || onFoe(r.frame)) { shipToWorld(onShip(r.frame) ? pose : fight.foes[foeOf(r.frame)].pose, r.at.x, r.at.y, r.at.z, this.a); out.set(this.a.x, this.a.y, this.a.z); return; }
    out.copy(r.at);
  }
  private towing(net: Net, r: Thrown): boolean { const l = net.voyage.loot[r.item]; return l.kind > 0 && l.by === 0 && l.frame === FRAME.WATER && r.age < r.flight + 5; }
  private adrift(net: Net, r: Thrown): boolean { return net.timeline.now[S.crew + r.mate * C.size + C.frame] === FRAME.WATER && r.age < r.flight + 5; }

  /** A patch spinning across the ship to its hole. */
  private slaps(net: Net, pose: Pose, camera: THREE.PerspectiveCamera, fight: Fight, dt: number): void {
    let any = false;
    for (let i = 0; i < this.boards.length; i++) {
      const b = this.boards[i];
      if (!b.on) { this.planks.setMatrixAt(i, GONE); continue; }
      any = true;
      b.age += dt;
      const h = net.holes[b.hole], k = Math.min(1, b.age / SLAP.flight);
      shipToWorld(pose, h.x, h.y, h.z, this.a); this.to.set(this.a.x, this.a.y, this.a.z);
      if (k >= 1) {
        b.on = false; this.planks.setMatrixAt(i, GONE);
        this.audio.slap(this.to.distanceTo(camera.position));
        for (let n = 0; n < 5; n++) fight.fx.puffAt(this.to.x, this.to.y, this.to.z, (Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2, 0.12, 0.5, -0.1, 0.5);
        continue;
      }
      this.p.lerpVectors(b.from, this.to, k); this.p.y += Math.sin(k * Math.PI) * 1.1;
      this.planks.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e.set(b.age * 14, b.age * 9, 0)), this.one));
    }
    this.planks.visible = any;
    if (any) this.planks.instanceMatrix.needsUpdate = true;
  }

  /** Racing water where Nix has been: streaks of foam on top, streaming bubbles below. */
  private currents(net: Net, sea: Sea, camera: THREE.PerspectiveCamera, dt: number): void {
    const f = net.voyage.flows;
    for (let i = 0; i < f.length; i++) {
      const o = f[i];
      if (!o.on || Math.abs(o.x - camera.position.x) > 70 || Math.abs(o.z - camera.position.z) > 70) continue;
      const r = Math.random;
      if (o.y > -2.6 && r() < dt * 9) {
        const s = (r() - 0.5) * 2.6;
        this.wake.puck(o.x - o.dz * s, o.z + o.dx * s, o.dx * 5, o.dz * 5, 0.35 + r() * 0.3, 0.75, 0.9);
      }
      if (camera.position.y < 0.5 && r() < dt * 16) this.depths.bubble(o.x + (r() - 0.5) * 2 + o.dx * r(), worldY(o.y, sea.height(o.x, o.z)) + 0.4 + r() * 1.4, o.z + (r() - 0.5) * 2 + o.dz * r(), 0.02 + r() * 0.05);
    }
    // And the spray off whoever is making it.
    for (let i = 0; i < BODIES; i++) {
      const p = i === net.slot ? net.self : net.mateAt(i);
      if (!p || p.hero !== HERO.NIX || !(p.knack! > 0) || p.frame !== FRAME.WATER) continue;
      const at = this.crew[i].group.position;
      if (!isUnder(p)) { this.wake.puck(at.x, at.z, p.vx * 0.2, p.vz * 0.2, 0.8, 0.9, 1.1); for (let n = 0; n < 2; n++) this.spray.drop(at.x, at.y + 1.3, at.z, (Math.random() - 0.5) * 3 - p.vx * 0.2, 2 + Math.random() * 2, (Math.random() - 0.5) * 3 - p.vz * 0.2, 0.5); }
      else for (let n = 0; n < 2; n++) this.depths.bubble(at.x + (Math.random() - 0.5) * 0.6, at.y + Math.random() * 1.4, at.z + (Math.random() - 0.5) * 0.6, 0.02 + Math.random() * 0.06);
    }
  }
}
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
