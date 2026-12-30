import * as THREE from 'three';
import { FRAME, HERO, OAK, STATION, WORK, hullHalfWidth, onShip, railTop, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { Builder } from '../scene/build.ts';
import { surface } from '../scene/water.ts';
import { woodTextures } from '../scene/textures.ts';
import type { HeroView, View } from './part.ts';

/** Most planks a wall needs, on the longest ship, and how wide and thick one is. */
const PLANKS = 96, WIDE = 0.5, THICK = 0.15;
/** Seconds a plank takes to come up, how much later the furthest one starts, and seconds the wall takes to fall across. */
const RISE = 0.16, WAVE = 0.3, FALL = 0.55;
/** One plank: where its foot stands, which way it faces, how high it is, and how it is knocked about. `lie` is a lintel over a gun. */
interface Plank { x: number; y: number; z: number; yaw: number; high: number; lie: boolean; late: number; lean: number; tip: number; jolt: number; off: number; fx: number; fy: number; fz: number }
/** Corners round the light, and its rows from her planks out over the sea: how far out, how high over the water, and how bright. */
const ROUND = 48, GLOW = [[0.1, 1.5, 0], [0.12, 0.1, 1], [1.7, 0.14, 0.36], [5.5, 0.16, 0]] as const;
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Tully's oak, on any of our ships and ashore. One draw call, however long the ship. */
export class TullyView implements HeroView {
  readonly group = new THREE.Group();
  private wood: THREE.InstancedMesh;
  private planks: Plank[] = Array.from({ length: PLANKS }, () => ({ x: 0, y: 0, z: 0, yaw: 0, high: 1, lie: false, late: 0, lean: 0, tip: 0, jolt: 0, off: 0, fx: 0, fy: 0, fz: 0 }));
  private n = 0;
  /** Which wall stands: nothing, one aboard on this side, or one ashore. */
  private state: 'none' | 'up' | 'down' | 'split' | 'across' = 'none';
  private aboard = true; private side = 1;
  /** Seconds in this state, and since our own key raised it with no word yet. */
  private age = 0; private asking = 0; private left = 0;
  private foot = new THREE.Matrix4(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private a: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    this.wood = new THREE.InstancedMesh(plank(), new THREE.MeshStandardMaterial({ ...woodTextures(), vertexColors: true, roughness: 0.8, normalScale: new THREE.Vector2(0.6, 0.6) }), PLANKS);
    for (let i = 0; i < PLANKS; i++) this.wood.setMatrixAt(i, GONE);
    this.wood.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wood.frustumCulled = false; this.wood.visible = false; this.wood.castShadow = this.wood.receiveShadow = true;
    this.wood.matrixAutoUpdate = false;
    this.group.add(this.wood);
    const g = new THREE.BufferGeometry(), index: number[] = [], many = (ROUND + 1) * GLOW.length, shade = new Float32Array(many * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(many * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // Gold where she meets the water, dying away over the sea and up her side, so that it has no edge anywhere.
    for (let i = 0; i <= ROUND; i++) for (let k = 0; k < GLOW.length; k++) {
      const o = i * GLOW.length + k, on = o + GLOW.length, l = GLOW[k][2];
      shade.set([l, l * 0.38, l * 0.03, 1], o * 4);
      if (i < ROUND && k < GLOW.length - 1) index.push(o, o + 1, on, on, o + 1, on + 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 4)); g.setIndex(index);
    // The same shader as the sweep of a blade, which has four parts to its colour.
    this.light = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.light.frustumCulled = false; this.light.visible = false; this.light.matrixAutoUpdate = false; this.light.renderOrder = 6;
    this.group.add(this.light);
  }

  /** Before play: the oak is lit like the rest of the ship. */
  make(env: View['env']): void { surface(this.wood.material as THREE.MeshStandardMaterial, env); }

  // Not today.

  /** The light that stands all round her while she is held up. */
  private light: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private bright = 0; private spared = false;
  private halo(v: View, dt: number): void {
    const works = v.net.voyage.works, { def, pose } = v; let on = false;
    for (let i = 0; i < works.length; i++) if (works[i].kind === WORK.SPARED && v.t >= works[i].from) on = true;
    if (on && !this.spared) this.lift(v);
    this.spared = on;
    this.bright += ((on ? 1 : 0) - this.bright) * (1 - Math.exp(-dt * (on ? 9 : 4)));
    this.light.visible = this.bright > 0.02;
    if (!this.light.visible) return;
    // It lies on the swell, and rides along with her.
    const at = this.light.geometry.attributes.position as THREE.BufferAttribute, half = ROUND / 2, sin = Math.sin(pose.heading), cos = Math.cos(pose.heading), long = def.bow - def.stern, mid = (def.bow + def.stern) / 2;
    for (let i = 0; i <= ROUND; i++) {
      const side = i <= half ? 1 : -1, k = i <= half ? i / half : (ROUND - i) / half, z = def.stern + 0.02 + (long - 0.04) * (0.5 - Math.cos(k * Math.PI) / 2), wide = hullHalfWidth(def, z), end = (z - mid) / long * 2;
      for (let n = 0; n < GLOW.length; n++) {
        const [out, up] = GLOW[n], x = side * (wide + out * Math.sqrt(1 - end * end * 0.96)), l = z + end * Math.abs(end) * out, wx = pose.x + cos * x + sin * l, wz = pose.z - sin * x + cos * l;
        at.setXYZ(i * GLOW.length + n, wx, v.sea.height(wx, wz) + up, wz);
      }
    }
    at.needsUpdate = true;
    this.light.material.opacity = this.bright * (0.8 + 0.16 * Math.sin(v.clock * 6));
    this.m.compose(this.p.set(pose.x, pose.y, pose.z), this.q.setFromEuler(this.e.set(pose.pitch, pose.heading, pose.roll)), this.s.set(1, 1, 1));
    if (!on) return;
    // The sea runs off her in sheets, and sparks go up from her rails.
    const r = Math.random;
    for (let n = 0; n < 5; n++) {
      const z = def.stern + 1 + r() * (def.bow - def.stern - 2.5), side = r() < 0.5 ? -1 : 1;
      shipLike(this.m, side * (hullHalfWidth(def, z) + 0.15), 0.4 + r() * def.deck, z, this.p);
      if (n < 4) v.spray.drop(this.p.x, this.p.y, this.p.z, Math.cos(pose.heading) * side * 1.2, 0.3, -Math.sin(pose.heading) * side * 1.2, 0.6);
      else if (r() < dt * 30) v.fight.fx.sparkAt(this.p.x, this.p.y + 1, this.p.z, 0, 6 + r() * 4, 0, 0.09, 0.9);
    }
  }
  private lift(v: View): void {
    const { def, pose } = v, far = Math.hypot(pose.x - v.camera.position.x, pose.z - v.camera.position.z);
    for (let i = 0; i < 12; i++) { const g = i / 12 * Math.PI * 2, x = pose.x + Math.sin(g) * def.beam * 1.8, z = pose.z + Math.cos(g) * def.bow; v.spray.splash(x, v.sea.height(x, z), z, 7, 16); v.wake.puck(x, z, Math.sin(g) * 2, Math.cos(g) * 2, 2.4, 1, 2.6); }
    v.audio.play(far, 90, (n, a) => {
      a.tone(0.6 * n, 48, 100, 1.1, 0, 'sawtooth'); a.hiss(0.8 * n, 260, 2200, 0.9); a.hiss(0.5 * n, 2600, 500, 1.6, 0.8);
      // A chord like a ship's bell that will not be told.
      for (const f of [196, 247, 294, 392, 587]) { a.tone(0.16 * n, f, f, 2.4, 0.28, 'triangle'); a.tone(0.05 * n, f * 2.01, f * 2, 1.6, 0.28); }
    });
    v.fight.shake = Math.max(v.fight.shake, 0.8);
  }

  told(k: string, m: any, v: View): void {
    if (k === 'due') {
      // And now the bill.
      v.audio.play(4, 40, (n, a) => { a.tone(0.4 * n, 104, 52, 1.1, 0, 'sawtooth'); a.hiss(0.3 * n, 700, 160, 1); for (let i = 0; i < m.n; i++) { a.tone(0.7 * n, 210 - i * 14, 62, 0.16, 0.25 + i * 0.13, 'triangle'); a.hiss(0.45 * n, 2600, 400, 0.1, 0.25 + i * 0.13); } });
      if (m.n) v.fight.shake = Math.max(v.fight.shake, 0.5);
      return;
    }
    if (k === 'thud') this.thud(v);
    else if (k === 'split') { this.thud(v); this.set('split'); v.audio.crash(this.far(v) * 0.7); v.fight.shake = Math.max(v.fight.shake, 0.6); for (const o of this.planks.slice(0, this.n)) this.fling(o); }
    else if (k === 'gangway') { this.set('across'); v.audio.play(this.far(v), 40, (n, a) => { a.tone(0.35 * n, 70, 120, FALL, 0, 'sawtooth'); a.tone(0.9 * n, 90, 30, 0.5, FALL, 'sine'); a.hiss(0.8 * n, 1800, 120, 0.5, FALL); }); }
  }
  private far(v: View): number { const o = this.planks[this.n >> 1]; if (!this.n) return 5; this.p.set(o.x, o.y + 1, o.z).applyMatrix4(this.foot); return this.p.distanceTo(v.camera.position); }
  private set(state: TullyView['state']): void { this.state = state; this.age = 0; }

  /** A ball home in the oak: one plank jumps, chips fly, and now and then a corner is gone. */
  private thud(v: View): void {
    if (!this.n) return;
    const o = this.planks[Math.floor(Math.random() * this.n)];
    o.jolt = 1; o.tip = (Math.random() - 0.5) * 0.22; if (!o.lie) o.high *= 0.8;
    this.p.set(o.x, o.y + o.high * 0.7, o.z).applyMatrix4(this.foot); this.a.x = this.p.x; this.a.y = this.p.y; this.a.z = this.p.z;
    v.fight.fx.splinters(this.a, 0, 0, 10);
    v.audio.play(this.far(v), 40, (n, a) => { a.tone(0.9 * n, 170, 58, 0.22, 0, 'triangle'); a.tone(0.35 * n, 420, 300, 0.12, 0, 'triangle'); a.hiss(0.5 * n, 2200, 300, 0.16); });
    v.fight.shake = Math.max(v.fight.shake, 0.18);
  }
  private fling(o: Plank): void { const r = Math.random; o.off = 0.01; o.fx = (r() - 0.5) * 5 + (this.aboard ? this.side * 5 : 0); o.fy = 3 + r() * 5; o.fz = (r() - 0.5) * 5; o.tip = (r() - 0.5) * 9; }

  /** One slab beside the next, all along that side, with a window left at every gun to shoot through. */
  private build(d: ShipDef, side: number, from: number): void {
    this.n = 0; this.aboard = true; this.side = side;
    for (let z = d.stern + 0.5; z < d.bow - 0.7 && this.n < PLANKS; z += WIDE + 0.02) {
      const gun = d.cannons.some((c) => c.side === side && c.kind !== 'mortar' && c.y >= d.deck && Math.abs(c.z - z) < 0.72 * d.fit + WIDE / 2), w = hullHalfWidth(d, z), deck = railTop(d, z) - d.rail;
      // It stands a hand's breadth outside the rail, and follows the curve of her side.
      const o = this.add(side * (w + 0.13), deck - 0.55, z, side * Math.atan2(hullHalfWidth(d, z - 0.25) - hullHalfWidth(d, z + 0.25), 0.5) + Math.PI / 2, OAK.high + 0.55 + Math.sin(z * 7.3) * 0.09, Math.abs(z - from));
      if (gun) { o.y = deck + 1.95; o.high = OAK.high - 1.95 + 0.2; }
    }
    for (const c of d.cannons) if (c.side === side && c.kind !== 'mortar' && c.y >= d.deck && this.n < PLANKS) {
      const o = this.add(side * (hullHalfWidth(d, c.z) + 0.2), railTop(d, c.z) - d.rail + 1.98, c.z, Math.PI / 2, 1.44 * d.fit + WIDE * 2.4, Math.abs(c.z - from));
      o.lie = true;
    }
    for (let i = 0; i < this.n; i++) this.planks[i].late = Math.min(WAVE, this.planks[i].late * 0.024);
  }
  private palisade(): void {
    this.n = 0; this.aboard = false;
    const each = WIDE + 0.03, half = Math.round(OAK.half / each);
    for (let i = -half; i <= half; i++) { const o = this.add(i * each, -0.5, 0, 0, OAK.high + 0.45 + Math.sin(i * 5.1) * 0.12, 0); o.late = Math.abs(i) * 0.025; o.lean = Math.sin(i * 3.7) * 0.05; }
  }
  private add(x: number, y: number, z: number, yaw: number, high: number, late: number): Plank {
    const o = this.planks[this.n++];
    o.x = x; o.y = y; o.z = z; o.yaw = yaw; o.high = high; o.late = late; o.lie = false; o.lean = Math.sin(this.n * 12.9) * 0.02; o.tip = o.jolt = o.off = 0;
    return o;
  }

  /** Up it comes, now. */
  private raise(v: View, x: number, y: number, z: number, yaw: number, ship: boolean, by: number): void {
    if (ship) this.build(v.def, yaw, by); else { this.palisade(); this.foot.makeRotationY(yaw).setPosition(x, y, z); }
    this.set('up'); this.left = 0;
    const far = this.far(v);
    v.audio.play(far, 40, (n, a) => {
      for (let i = 0; i < 7; i++) { a.tone(0.42 * n, 190 - i * 9, 62, 0.13, i * 0.043, 'triangle'); a.hiss(0.24 * n, 2400, 400, 0.06, i * 0.043); }
      a.tone(0.9 * n, 96, 34, 0.5, 0.31); a.hiss(0.6 * n, 1500, 120, 0.4, 0.31);
    });
    if (far < 30) v.fight.shake = Math.max(v.fight.shake, 0.5);
  }

  draw(v: View): void {
    const { net, dt } = v, me = net.self;
    this.age += dt;
    this.halo(v, dt);
    let w: { kind: number; frame: number; x: number; y: number; z: number; yaw: number; from: number } | undefined;
    for (let i = 0; i < net.voyage.works.length; i++) { const o = net.voyage.works[i]; if (o.kind === WORK.BULWARK) w = o; }
    if (v.press && me.hero === HERO.TULLY && !w && this.state !== 'up' && me.station !== STATION.CLIMB_HULL) {
      const yaw = v.controls.aimYaw;
      if (onShip(me.frame)) { const across = Math.sin(yaw - v.pose.heading); this.raise(v, 0, 0, 0, Math.abs(across) > 0.3 ? Math.sign(across) : me.x < 0 ? -1 : 1, true, me.z); this.asking = 1; }
      else if (me.frame === FRAME.LAND && me.grounded) { this.raise(v, me.x + Math.sin(yaw) * OAK.ahead, me.y, me.z + Math.cos(yaw) * OAK.ahead, yaw, false, 0); this.asking = 1; }
    }
    if (w && this.state !== 'up' && this.state !== 'split' && this.state !== 'across') this.raise(v, w.x, w.y, w.z, w.yaw, onShip(w.frame), 0);
    if (w) this.asking = 0; else if (this.asking > 0) this.asking -= dt;
    // Its ten seconds are over. A moment is left for word of anything worse that became of it.
    if (this.state === 'up' && !w && this.asking <= 0) { if ((this.left += dt) > 0.15) this.set('down'); } else this.left = 0;
    if (this.state !== 'none' && this.age > (this.state === 'down' ? 0.5 : this.state === 'split' ? 1.8 : this.state === 'across' ? OAK.flat + 0.6 : 99)) this.set('none');
    this.wood.visible = this.state !== 'none';
    if (this.state === 'none') return;
    if (this.aboard) { const { pose } = v; this.foot.compose(this.p.set(pose.x, pose.y, pose.z), this.q.setFromEuler(this.e.set(pose.pitch, pose.heading, pose.roll)), this.s.set(1, 1, 1)); }
    this.wood.matrix.copy(this.foot); this.wood.matrixWorldNeedsUpdate = true;
    for (let i = 0; i < PLANKS; i++) if (i < this.n) this.stand(v, i, dt); else this.wood.setMatrixAt(i, GONE);
    this.wood.instanceMatrix.needsUpdate = true;
  }
  private stand(v: View, i: number, dt: number): void {
    const o = this.planks[i], { p, q, e, s, m, state, age, side } = this;
    let up = 1, y = o.y;
    if (state === 'up') {
      const k = Math.min(1, Math.max(0, (age - o.late) / RISE));
      // It overshoots a little and drops home, and dust goes up where it strikes.
      up = k < 1 ? k * k * 1.12 : 1 + Math.max(0, 0.12 - (age - o.late - RISE) * 1.6);
      if (k > 0 && k < 1 && Math.random() < dt * 14) { shipLike(this.foot, o.x, o.y + 0.6, o.z, p); v.fight.fx.puffAt(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0.3, 0.8, 0, 0.4); }
      if (k <= 0) { this.wood.setMatrixAt(i, GONE); return; }
    } else if (state === 'down') { const k = Math.min(1, age / 0.45); y -= k * k * (o.high + 0.4); }
    if (o.jolt > 0) o.jolt = Math.max(0, o.jolt - dt * 4);
    const knock = Math.sin(o.jolt * 9) * o.jolt * 0.16;
    if (state === 'split') {
      const t = age; o.off = t;
      p.set(o.x + o.fx * t, o.y + o.high * 0.4 + o.fy * t - 8.5 * t * t, o.z + o.fz * t);
      m.compose(p, q.setFromEuler(e.set(o.tip * t, o.yaw + o.tip * t * 0.6, o.tip * t * 0.8)), s.set(1, o.high * 0.7, 1)); this.wood.setMatrixAt(i, m); return;
    }
    if (o.lie) { p.set(o.x + side * knock, y, o.z - o.high / 2); m.compose(p, q.setFromEuler(e.set(Math.PI / 2, 0, Math.PI / 2, 'YXZ')), s.set(0.7, o.high, 1.2)); if (up < 1) m.scale(s.set(1, up, 1)); }
    else {
      p.set(o.x + (this.aboard ? side * knock : 0), y, o.z + (this.aboard ? 0 : knock));
      m.compose(p, q.setFromEuler(e.set(0, o.yaw, o.lean + o.tip * 0.4)), s.set(1, o.high * up, 1));
    }
    if (state === 'across') {
      // The whole of it goes over at once, turning on the rail, and lies between the ships.
      const k = Math.min(1, age / FALL), out = Math.max(0, age - OAK.flat) * 5, turn = (k * k * 1.42 - (k === 1 ? Math.max(0, 0.08 - (age - FALL) * 0.3) * Math.abs(Math.sin((age - FALL) * 16)) : 0)) * -side;
      const hx = side * v.def.beam, hy = v.def.deck + 0.5;
      ROLL.makeRotationZ(turn); BACK.makeTranslation(-hx, -hy, 0); THERE.makeTranslation(hx, hy - out * out * 0.4, 0);
      m.premultiply(BACK).premultiply(ROLL).premultiply(THERE);
    }
    this.wood.setMatrixAt(i, m);
  }
}
const ROLL = new THREE.Matrix4(), BACK = new THREE.Matrix4(), THERE = new THREE.Matrix4();
const shipLike = (m: THREE.Matrix4, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);

/** One metre of thick oak with a pointed head, two iron straps across it that meet the next one's, and nails. */
function plank(): THREE.BufferGeometry {
  const b = new Builder(), w = WIDE / 2, t = THICK / 2;
  b.color(0x8a5a30);
  const face = (z: number): void => {
    b.quad([-w, 0, z], [w, 0, z], [w, 0.93, z], [-w, 0.93, z], [0, 0, z]);
    b.quad([-w, 0.93, z], [w, 0.93, z], [w * 0.35, 1, z * 0.7], [-w * 0.35, 1, z * 0.7], [0, 0.2, z], undefined, [1.25, 1.25, 1.4, 1.4]);
  };
  face(t); face(-t);
  b.color(0x5f3b1e);
  for (const s of [1, -1]) { b.quad([s * w, 0, -t], [s * w, 0, t], [s * w, 0.93, t], [s * w, 0.93, -t], [s, 0, 0]); b.quad([s * w, 0.93, -t], [s * w, 0.93, t], [s * w * 0.35, 1, t * 0.7], [s * w * 0.35, 1, -t * 0.7], [s, 0.5, 0]); }
  b.color(0xa8713f); b.quad([-w * 0.35, 1, -t * 0.7], [w * 0.35, 1, -t * 0.7], [w * 0.35, 1, t * 0.7], [-w * 0.35, 1, t * 0.7], [0, 1, 0]);
  for (const y of [0.36, 0.78]) for (const s of [1, -1]) {
    b.color(0x34363c); b.quad([-w - 0.011, y - 0.022, s * (t + 0.018)], [w + 0.011, y - 0.022, s * (t + 0.018)], [w + 0.011, y + 0.022, s * (t + 0.018)], [-w - 0.011, y + 0.022, s * (t + 0.018)], [0, 0, s]);
    b.color(0x6d7078); for (const x of [-0.12, 0.12]) b.quad([x - 0.025, y - 0.009, s * (t + 0.026)], [x + 0.025, y - 0.009, s * (t + 0.026)], [x + 0.025, y + 0.009, s * (t + 0.026)], [x - 0.025, y + 0.009, s * (t + 0.026)], [0, 0, s]);
  }
  return b.build(false);
}
