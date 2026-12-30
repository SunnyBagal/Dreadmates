import * as THREE from 'three';
import { hears, BODIES, DEVIL, FLOW, FRAME, HERO, RAIDER, WORK, clamp, foeOf, hullHalfWidth, isUnder, onFoe, shipToWorld, worldY, type Vec3, type Work } from '@dreadmates/shared';
import { Builder } from '../scene/build.ts';
import { submerge } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';

/** The water Nix sets running, and Nix in it. */
export class NixView implements HeroView {
  readonly group = new THREE.Group();
  private held = false;
  /** Our own spout was thrown up on the press: until when the server's word of it is no news. */
  private own = 0; private spent = false;
  /** The chain, drawn link by link along its way: up out of the deep, over her rail, across her deck and down the far side. */
  private links: THREE.InstancedMesh | undefined;
  private age = 0; private on = false; private slack = 9; private ship = -1; private low = 1; private beast = new THREE.Vector3();
  private way = Array.from({ length: 9 }, () => new THREE.Vector3()); private many = 0;
  private a: Vec3 = { x: 0, y: 0, z: 0 }; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private n = new THREE.Vector3(); private s = new THREE.Vector3(); private roll = new THREE.Quaternion();

  make(env: View['env']): void {
    this.links = new THREE.InstancedMesh(link(), submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), env), LINKS * 2);
    for (let i = 0; i < LINKS * 2; i++) this.links.setMatrixAt(i, GONE);
    this.links.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.links.frustumCulled = false; this.links.visible = false; this.links.castShadow = true;
    this.group.add(this.links);
  }

  told(k: string, m: any, v: View): void {
    const { audio, fight, spray, wake } = v, c = v.camera.position, r = Math.random, y = v.sea.height(m.x ?? 0, m.z ?? 0), far = m.x === undefined ? 12 : Math.hypot(m.x - c.x, m.z - c.z);
    if (k === 'splash') {
      // The sea comes aboard with Nix.
      const many = m.spout ? 130 : 70, out = m.spout ? 6 : 4;
      for (let i = 0; i < many; i++) { const g = i * 6.283 / many, s = out + r() * 4; spray.drop(m.x, m.y + 0.2 + r() * 0.4, m.z, Math.sin(g) * s, 1.5 + r() * 3.5, Math.cos(g) * s, 0.7 + r() * 0.4); }
      audio.play(far, 26, (n, a) => { a.hiss(0.9 * n, 2600, 260, 0.5); a.tone(0.8 * n, 130, 44, 0.24); if (m.n) a.tone(0.5 * n, 250, 90, 0.13, 0.03, 'triangle'); });
      fight.shake = Math.max(fight.shake, Math.max(0, 0.6 - far / 30));
    } else if (k === 'spout') { if (m.slot !== v.net.slot || v.clock > this.own) this.burst(v, m.x, m.z); }
    else if (k === 'ram') {
      this.a.x = m.x; this.a.y = 1.4; this.a.z = m.z;
      for (const x of [1, -1]) fight.fx.splinters(this.a, x, 0, 18);
      spray.splash(m.x, y, m.z, 13, 120); wake.puck(m.x, m.z, 0, 0, 4, 1, 3);
      audio.crash(far * 0.4); audio.play(far, 60, (n, a) => { a.tone(1.1 * n, 66, 26, 1.1); a.tone(0.35 * n, 58, 110, 0.9, 0.1, 'sawtooth'); });
      fight.shake = 1.4;
    } else if (k === 'hacked') audio.play(far, 50, (n, a) => { a.tone(0.5 * n, 2100, 1900, 0.5, 0, 'triangle'); a.tone(0.5 * n, 1420, 1380, 0.8, 0.01, 'triangle'); a.hiss(0.5 * n, 5000, 900, 0.14); });
  }

  /** Racing water where Nix has been: streaks of foam on top, streaming bubbles below. */
  draw(v: View): void {
    this.devil(v);
    const { net, sea, camera, wake, spray, depths, crew, audio, dt } = v;
    const diving = net.self.hero === HERO.NIX && (net.self.knack ?? 0) > 0;
    if (diving && !this.held) audio.surge();
    this.held = diving;
    // Ours goes up the moment we press.
    const up = diving && net.self.hook === 1;
    if (up && !this.spent) { this.own = v.clock + 1.5; this.burst(v, v.feet.x, v.feet.z); }
    this.spent = up;
    if (diving && !up && net.self.frame === FRAME.WATER && hears(net.self)) v.hint = 'Spout!';
    const f = net.voyage.flows;
    for (let i = 0; i < f.length; i++) {
      const o = f[i];
      if (!o.on || Math.abs(o.x - camera.position.x) > 70 || Math.abs(o.z - camera.position.z) > 70) continue;
      const r = Math.random;
      if (o.on === FLOW.SPOUT) { this.column(v, o.x, o.z, o.dx, o.dz); continue; }
      if (o.y > -2.6 && r() < dt * 9) {
        const s = (r() - 0.5) * 2.6;
        wake.puck(o.x - o.dz * s, o.z + o.dx * s, o.dx * 5, o.dz * 5, 0.35 + r() * 0.3, 0.75, 0.9);
      }
      if (camera.position.y < 0.5 && r() < dt * 16) depths.bubble(o.x + (r() - 0.5) * 2 + o.dx * r(), worldY(o.y, sea.height(o.x, o.z)) + 0.4 + r() * 1.4, o.z + (r() - 0.5) * 2 + o.dz * r(), 0.02 + r() * 0.05);
    }
    // And the spray off whoever is making it.
    for (let i = 0; i < BODIES; i++) {
      const p = i === net.slot ? net.self : net.mateAt(i);
      if (!p || p.hero !== HERO.NIX || !(p.knack! > 0) || p.frame !== FRAME.WATER) continue;
      const at = crew[i].group.position;
      if (!isUnder(p)) { wake.puck(at.x, at.z, p.vx * 0.2, p.vz * 0.2, 0.8, 0.9, 1.1); for (let n = 0; n < 2; n++) spray.drop(at.x, at.y + 1.3, at.z, (Math.random() - 0.5) * 3 - p.vx * 0.2, 2 + Math.random() * 2, (Math.random() - 0.5) * 3 - p.vz * 0.2, 0.5); }
      else for (let n = 0; n < 2; n++) depths.bubble(at.x + (Math.random() - 0.5) * 0.6, at.y + Math.random() * 1.4, at.z + (Math.random() - 0.5) * 0.6, 0.02 + Math.random() * 0.06);
    }
  }
  /** The sea goes up, with somebody on top of it. */
  private burst(v: View, x: number, z: number): void {
    const y = v.sea.height(x, z), c = v.camera.position, far = Math.hypot(x - c.x, z - c.z), r = Math.random;
    for (let i = 0; i < 110; i++) { const g = r() * 6.283, s = r() * 2.4; v.spray.drop(x + Math.cos(g) * 0.5, y, z + Math.sin(g) * 0.5, Math.cos(g) * s, 5 + r() * 8, Math.sin(g) * s, 0.7 + r() * 0.7); }
    for (let i = 0; i < 16; i++) v.fight.fx.puffAt(x + (r() - 0.5) * 1.2, y + r() * 0.8, z + (r() - 0.5) * 1.2, (r() - 0.5) * 2, 2 + i * 0.6, (r() - 0.5) * 2, 0.5 + r() * 0.4, 0.7 + r() * 0.3, 0.08, 0.85);
    v.wake.puck(x, z, 0, 0, 3.4, 1, 2.6);
    v.audio.play(far, 60, (n, a) => { a.hiss(0.9 * n, 500, 3200, 0.45); a.hiss(0.5 * n, 2400, 300, 0.9, 0.35); a.tone(0.7 * n, 60, 150, 0.35); });
  }
  /** It goes on standing there for friends: a column of white water, leaning the way it throws. */
  private column(v: View, x: number, z: number, dx: number, dz: number): void {
    const y = v.sea.height(x, z), r = Math.random;
    for (let n = Math.min(6, v.dt * 130 + r()); n >= 1; n--) { const g = r() * 6.283, s = r() * 0.7; v.spray.drop(x + Math.cos(g) * 0.55, y, z + Math.sin(g) * 0.55, dx * 1.6 + Math.cos(g) * s, 5.5 + r() * 3, dz * 1.6 + Math.sin(g) * s, 0.7 + r() * 0.4); }
    // White all the way up, thin at the foot and spreading at the head.
    if (r() < v.dt * 26) v.fight.fx.puffAt(x + (r() - 0.5) * 0.4, y + 0.1, z + (r() - 0.5) * 0.4, dx * 1.4, 6 + r() * 2, dz * 1.4, 0.4 + r() * 0.15, 0.55 + r() * 0.15, 0.1, 0.85);
    if (r() < v.dt * 9) v.wake.puck(x + (r() - 0.5), z + (r() - 0.5), 0, 0, 1.4 + r(), 0.9, 1.3);
    if (v.camera.position.y < 0.5 && r() < v.dt * 60) v.depths.bubble(x + (r() - 0.5) * 1.6, y - r() * 4, z + (r() - 0.5) * 1.6, 0.03 + r() * 0.06);
  }
  // The chain.

  private devil(v: View): void {
    const works = v.net.voyage.works; let w: Work | undefined;
    for (let i = 0; i < works.length; i++) if (works[i].kind === WORK.CHAIN && v.t >= works[i].from) w = works[i];
    for (const f of v.fight.foes) f.heel = 0;
    if (w && !this.on) this.rise(v, w);
    this.on = !!w; this.age += v.dt;
    if (w) { this.slack = 0; if (this.ship >= 0) v.fight.foes[this.ship].heel = -this.low * DEVIL.list; else this.beast.set(w.x, 0, w.z); } else this.slack += v.dt;
    const show = this.slack < 1.1 && this.links !== undefined;
    if (this.links) this.links.visible = show;
    if (!show) return;
    this.many = 0;
    if (this.ship >= 0) for (const [z, late] of BINDS) this.bind(v, z, clamp((this.age - late) / 0.55, 0, 1));
    else { const { way, beast } = this; way[0].set(beast.x + 1, -16, beast.z); way[1].set(beast.x + 0.6, 0.5, beast.z); way[2].set(beast.x - 0.8, 1.6, beast.z + 0.6); way[3].set(beast.x - 1, -8, beast.z); this.lay(v, 4, clamp(this.age / 0.7, 0, 1)); }
    for (let i = this.many; i < LINKS * 2; i++) this.links!.setMatrixAt(i, GONE);
    this.links!.instanceMatrix.needsUpdate = true;
    // The sea boils where it goes down.
    if (w && Math.random() < v.dt * 26) { const p = this.way[1], r = Math.random; v.wake.puck(p.x + (r() - 0.5) * 3, p.z + (r() - 0.5) * 8, 0, 0, 0.8 + r(), 1, 1.3); if (r() < 0.5) v.spray.splash(p.x + (r() - 0.5) * 2, v.sea.height(p.x, p.z), p.z + (r() - 0.5) * 6, 3.5, 7); }
  }
  private rise(v: View, w: Work): void {
    this.age = 0; this.ship = onFoe(w.frame) ? foeOf(w.frame) : -1; this.low = w.yaw < 0 ? -1 : 1; this.beast.set(w.x, 0, w.z);
    const o = this.ship >= 0 ? v.fight.foes[this.ship].pose : this.beast, c = v.camera.position, far = Math.hypot(o.x - c.x, o.z - c.z);
    if (this.ship >= 0) for (const [z] of BINDS) { shipToWorld(v.fight.foes[this.ship].pose, this.low * (RAIDER.beam + 2.2), 0, z, this.a); v.spray.splash(this.a.x, v.sea.height(this.a.x, this.a.z), this.a.z, 21, 130); v.wake.puck(this.a.x, this.a.z, 0, 0, 5, 1, 3.5); }
    v.audio.chain(far * 0.4);
    v.audio.play(far, 90, (n, a) => { a.tone(0.5 * n, 44, 92, 1.3, 0, 'sawtooth'); a.tone(1 * n, 88, 30, 0.8, 0.55); a.hiss(0.8 * n, 300, 1600, 0.7); a.hiss(0.6 * n, 1800, 150, 0.9, 0.55); for (let i = 0; i < 12; i++) a.tone(0.12 * n, 900 + Math.random() * 900, 700, 0.09, 0.1 + i * 0.05, 'square'); });
    v.fight.shake = Math.max(v.fight.shake, clamp(1 - far / 90, 0.15, 0.8));
  }
  /** Once round her, `z` metres along. */
  private bind(v: View, z: number, k: number): void {
    const { way, low, a } = this, { pose } = v.fight.foes[this.ship], w = hullHalfWidth(RAIDER, z), rail = RAIDER.deck + RAIDER.rail + 0.2;
    const put = (i: number, x: number, y: number, dz = 0): void => { shipToWorld(pose, x, y, z + dz, a); way[i].set(a.x, a.y, a.z); };
    put(1, low * (w + 1.5), 0.1, 0.4); way[0].set(way[1].x, -20, way[1].z);
    put(2, low * (w + 0.18), rail); put(3, low * (w - 0.45), RAIDER.deck + 0.8); put(4, 0, RAIDER.deck + 0.68, -0.3); put(5, -low * (w - 0.45), RAIDER.deck + 0.8); put(6, -low * (w + 0.18), rail); put(7, -low * (w + 0.3), -0.8);
    this.lay(v, 8, k);
  }
  /** Links along the way, as far as the head of the chain has come. When it is let go it drops back where it came from. */
  private lay(v: View, points: number, k: number): void {
    const { way, p, n, q, m, s, roll } = this; let long = 0;
    for (let i = 1; i < points; i++) long += way[i].distanceTo(way[i - 1]);
    let seg = 1, from = 0; const head = long * k * k * (3 - 2 * k), drop = this.slack * this.slack * 16, end = Math.min(LINKS, Math.floor(head / LONG));
    for (let i = 0; i < end; i++) {
      let at = (i + 0.5) * LONG;
      while (seg < points - 1 && at > from + way[seg].distanceTo(way[seg - 1])) from += way[seg].distanceTo(way[seg++ - 1]);
      n.subVectors(way[seg], way[seg - 1]); const l = n.length() || 1; at = (at - from) / l;
      p.copy(way[seg - 1]).addScaledVector(n, at); n.divideScalar(l);
      // Taut, and shivering with the strain. The head of it lashes about before it bites.
      const loose = (1 - k) * Math.max(0, 1 - (end - i) / 9) * 1.6 + 0.012;
      p.x += Math.sin(v.clock * 23 + i) * loose; p.y += Math.cos(v.clock * 19 + i * 1.3) * loose - drop;
      q.setFromUnitVectors(AHEAD, n).multiply(roll.setFromAxisAngle(AHEAD, i % 2 ? Math.PI / 2 : 0.15));
      this.links!.setMatrixAt(this.many++, m.compose(p, q, s.setScalar(1)));
    }
  }
}
/** Links in one bind, metres each covers, and where the binds go round her with how much later the second comes. */
const LINKS = 52, LONG = 0.82, BINDS = [[0.4, 0], [-3.1, 0.18]] as const;
const AHEAD = new THREE.Vector3(0, 0, 1), GONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** One great iron link, lying along +z, with weed on it. */
function link(): THREE.BufferGeometry {
  const b = new Builder(), r = 0.105, w = 0.26, l = 0.37, pts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const g = i / 8 * Math.PI; pts.push([Math.cos(g) * w, l + Math.sin(g) * w * 0.8]); }
  const ring = [...pts, ...pts.map(([x, z]): [number, number] => [-x, -z])];
  for (let i = 0; i < ring.length; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length]; b.color(i % 5 === 2 ? 0x4c7257 : 0x6a6c72); b.bar([x0, 0, z0], [x1, 0, z1], r, r, 5, false); }
  return b.build(false);
}
