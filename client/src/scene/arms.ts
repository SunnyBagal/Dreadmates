import * as THREE from 'three';
import { BLADE, HAND, ITEM, PISTOL, RIFLE, clamp, wrapAngle, type Grip, type Vec3 } from '@dreadmates/shared';
import { LOOKS, type CrewMesh } from './crew.ts';
import { Fencer, Trails, layBlade, reachTo } from './fencer.ts';
import { HandRig, SHOULDER, focus, shoulderOf, theHand, turned } from './hands.ts';
import { FORE, UPPER } from './models/grasp.ts';
import * as models from './models/index.ts';
import { outfit } from './models/wear.ts';
import { wearerOf } from './newcomers.ts';
import { Toil } from './toil.ts';

const STREAKS = 14;
const MUZZLE: Record<number, [number, number]> = { [ITEM.PISTOL]: [0.06, 0.32], [ITEM.RIFLE]: [0.07, 0.95] };
const v = new THREE.Vector3(), a3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), size = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1);
/** Our own hands are held this much further out than the fencer says, and seen through a longer lens, so they are as large as they were but keep their shape. */
const OUT = 0.2;
/** Which way the elbow of the sword arm points, with right at -x and forward at +z as the models have it: down, and a little out. */
const POLE = new THREE.Vector3(-0.45, -1, -0.1);
/** How far round the hilt the fist goes, and how far it then bends aside, in radians. */
const ROUND = 0.9, ASIDE = 0.3;
/** How fast a fist turns round on the arm, in radians a second. */
const TURN = 24;
const elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), blade = new THREE.Vector3(), edge = new THREE.Vector3(), limb = new THREE.Vector3(), shoulder = new THREE.Vector3(), heel = new THREE.Vector3();
const thing = new THREE.Matrix4(), part = new THREE.Matrix4(), roll = new THREE.Matrix4();
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
/** How far round +z one direction is from another. */
const round = (a: THREE.Vector3, b: THREE.Vector3): number => Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
const ease = (u: number): number => u * u * (3 - 2 * u);

/** Cutlass, pistol and rifle: in every hand on deck, and in front of our own eyes. One mesh a hand, and one draw call for every ball in the air. */
export class ArmsView {
  readonly streaks: THREE.InstancedMesh;
  private shapes: (THREE.BufferGeometry | undefined)[];
  private mat = models.itemMaterial();
  private held = new Map<CrewMesh, THREE.Mesh>();
  /** First person: what sways as we breathe and walk, with the weapon and both hands on it. */
  private grip = new THREE.Group(); private camera: THREE.PerspectiveCamera;
  private weapon: THREE.Mesh;
  /** Both hands, once their file is here: the right, and then the spare one. */
  private right: HandRig | undefined; private left: HandRig | undefined; private inner = new THREE.Group();
  /** What else the hands may be about: the wheel, a bucket, a load. */
  readonly toil = new Toil();
  /** Our own blade. Everyone else's is on their own body. */
  readonly fencer = new Fencer();
  readonly trails = new Trails();
  /** The spyglass on its way to the eye, 0 to 1. */
  raise = 0;
  private shown = 0; private item: number = ITEM.HANDS; private stride = 0;
  private lines = Array.from({ length: STREAKS }, () => ({ age: 9, far: 0, from: new THREE.Vector3(), dir: new THREE.Vector3() }));
  private nextLine = 0;
  private flying = false;

  /** Our own hands and sleeves, in our hero's colours. */
  dress(who: number): void {
    const hand = theHand();
    if (!hand || who === this.who) return;
    this.who = who;
    if (!this.right) { this.right = new HandRig(hand, false); this.left = new HandRig(hand, true); this.inner.add(this.right.mesh, this.left.mesh); }
    const hero = wearerOf(who), { skin, coat, trim } = LOOKS[who];
    this.right.wear(outfit(hand, hero, skin, coat, trim, false).build()); this.left!.wear(outfit(hand, hero, skin, coat, trim, true).build());
  }
  private who = -1;
  /** What the spare hand rams a charge home with. */
  private rod: THREE.Mesh;

  constructor(camera: THREE.PerspectiveCamera, slot: number) {
    this.camera = camera;
    this.shapes = [undefined, models.cutlass(), models.pistol(), models.rifle(), models.spyglass()];
    const mine = models.heldMaterial();
    this.weapon = new THREE.Mesh(this.shapes[1], mine); this.rod = new THREE.Mesh(models.ramrod(), mine);
    for (const o of [this.weapon, this.rod]) { o.matrixAutoUpdate = false; o.frustumCulled = false; }
    this.dress(slot);
    // Models point along +z and a camera looks along -z.
    this.inner.rotation.y = Math.PI;
    this.inner.add(this.weapon, this.rod);
    this.grip.add(this.inner);
    this.grip.visible = false;
    camera.add(this.grip);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffe9bd, transparent: true, opacity: 0.8, depthWrite: false, fog: false }), STREAKS);
    for (let i = 0; i < STREAKS; i++) this.streaks.setMatrixAt(i, NOWHERE);
    this.streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
  }

  /** Put a weapon in someone's hand, or take it away. */
  give(c: CrewMesh, item: number): void {
    let m = this.held.get(c);
    if (!m) {
      if (!item) return;
      m = new THREE.Mesh(this.shapes[item], this.mat);
      // Whoever holds it lays it: see `hand` in crew.ts.
      m.castShadow = true;
      c.hand.add(m);
      this.held.set(c, m);
    }
    m.visible = item > 0;
    if (!item) return;
    m.geometry = this.shapes[item]!;
  }
  /** Where a ball leaves the gun someone is holding. */
  muzzle(c: CrewMesh, item: number, out: Vec3): void { const m = this.held.get(c); if (m) this.tip(m, item, out); }
  /** The same for the gun in front of our own eyes. */
  ownMuzzle(item: number, out: Vec3): void { this.tip(this.weapon, item, out); this.behind(v.set(out.x, out.y, out.z)); out.x = v.x; out.y = v.y; out.z = v.z; }
  /** Where the world has to show something for it to be seen where our own lens shows it. */
  private behind(p: THREE.Vector3): THREE.Vector3 { const c = this.camera; focus(c, 1); p.applyMatrix4(m4.copy(c.matrixWorld).invert()); p.x *= models.LENS.wide.value; p.y *= models.LENS.wide.value; return p.applyMatrix4(c.matrixWorld); }
  private tip(m: THREE.Mesh, item: number, out: Vec3): void {
    const at = MUZZLE[item] ?? [0, 0.8];
    m.updateWorldMatrix(true, false);
    v.set(0, at[0], at[1]).applyMatrix4(m.matrixWorld);
    out.x = v.x; out.y = v.y; out.z = v.z;
  }

  /** A ball going by, too fast to see as more than a streak. */
  streak(from: Vec3, to: Vec3): void {
    const l = this.lines[this.nextLine];
    this.nextLine = (this.nextLine + 1) % STREAKS;
    l.from.set(from.x, from.y, from.z); l.dir.set(to.x - from.x, to.y - from.y, to.z - from.z);
    l.far = l.dir.length(); l.age = 0;
    if (l.far > 1e-3) l.dir.divideScalar(l.far);
    this.flying = true;
  }

  /**
   * Our own hands. `since` is how long ago the last blow was, `charge` how far along loading is, 0 to 1.
   * `cut` is which stroke the last blow was, `guard` above 0 while the blade is raised, and `wet` is true in the water.
   */
  update(eyes: boolean, item: number, since: number, charge: number, cut: number, guard: number, wet: boolean, speed: number, dt: number): void {
    const sword = item === ITEM.SWORD;
    this.fencer.update(sword, cut, since, guard, wet ? HAND.WET : HAND.DRY, dt);
    // A blade is seen going back to the hip before anything else comes up, and a gun goes down first.
    const putting = !sword && this.item === ITEM.SWORD && this.fencer.out > 0, lowering = item !== this.item && this.item > ITEM.SWORD && this.shown > 0 && !sword;
    if (item !== this.item && item && !putting && !lowering) { this.item = item; this.shown = 0; this.weapon.geometry = this.shapes[item]!; }
    this.shown = putting || sword ? 1 : clamp(this.shown + (item && !lowering ? dt * 6.5 : -dt * 11), 0, 1);
    if (!item && !putting && this.item === ITEM.SWORD) { this.shown = 0; this.item = ITEM.HANDS; }
    // With the spyglass at the eye there is only the round view.
    const armed = eyes && !this.toil.on && this.shown > 0 && (this.item !== ITEM.GLASS || this.raise < 0.85), { right, left, toil } = this;
    this.grip.visible = eyes && !!right; this.weapon.visible = armed;
    this.stride += dt * speed * 2.1;
    this.afloat = clamp(this.afloat + (wet ? dt : -dt) * 4, 0, 1); this.paddle += dt * 3.4;
    this.fly(dt);
    if (!right || !left) return;
    // What a hand has hold of out in the world does not breathe with us, so neither does the hand.
    this.sway(toil.on ? 0 : armed && sword ? 1 - this.fencer.live : 1, wet ? 0 : Math.min(1, speed / 4.6), dt);
    if (!eyes || !armed || !sword) this.fresh = true;
    if (!eyes) { right.hide(); left.hide(); return; }
    if (toil.on || (!armed && toil.was)) { this.rod.visible = false; toil.pose(right, left, this.camera, dt); return; }
    toil.was = false; focus(this.camera, 1);
    if (armed) this.pose(right, left, since, charge, dt); else { right.hide(); left.hide(); this.rod.visible = false; }
  }
  /** Where the bright part of our own blade is, in the world, for the line it leaves in the air. */
  readonly place = (g: Grip, near: THREE.Vector3, tip: THREE.Vector3): void => {
    const m = this.camera.matrixWorld, { x, y } = this.grip.position; focus(this.camera, 1); const k = models.LENS.wide.value;
    for (const [out, far] of [[near, BLADE * 0.72], [tip, BLADE]] as const) out.set((g.hand[0] + g.dir[0] * far + x) * k, (g.hand[1] + g.dir[1] * far + y) * k, -g.hand[2] - OUT - g.dir[2] * far).applyMatrix4(m);
  };
  /** How far round from where the arm would have it the edge is turned, in radians. */
  private edge = 0;
  /** Which way the back of the fist faced in the last frame, and whether there was none. */
  private faces = new THREE.Vector3(); private fresh = true;
  private afloat = 0; private paddle = 0; private breath = 0;
  private faced = new THREE.Quaternion(); private lag = new THREE.Vector2();
  /** Walking, breathing, and coming round a moment after the head does. */
  private sway(calm: number, walk: number, dt: number): void {
    const g = this.grip; this.breath += dt;
    v.set(0, 0, -1).applyQuaternion(this.faced.invert().multiply(this.camera.quaternion)); this.faced.copy(this.camera.quaternion);
    const ease = 1 - Math.exp(-dt * 12), far = dt > 0 ? 0.004 / dt : 0;
    this.lag.x += (clamp(-v.x * far, -0.022, 0.022) - this.lag.x) * ease; this.lag.y += (clamp(-v.y * far, -0.018, 0.018) - this.lag.y) * ease;
    g.position.set((Math.sin(this.stride) * 0.011 * walk + this.lag.x + Math.sin(this.breath * 0.9) * 0.0016) * calm, (-Math.abs(Math.cos(this.stride)) * 0.013 * walk + this.lag.y + Math.sin(this.breath * 1.7) * 0.0028) * calm, 0);
    g.rotation.set(0, 0, Math.sin(this.breath * 0.9 + 0.6) * 0.004 * calm);
  }
  /** In the water the spare hand keeps us up: out in front, round to the side with the palm back, and home again low, out of sight. */
  private swim(left: HandRig, spare: number, dt: number): void {
    const show = ease(this.afloat) * spare;
    if (show <= 0.01) { left.drop(dt); return; }
    const a = this.paddle, pull = Math.cos(a), low = Math.max(0, -Math.sin(a));
    az.set(-0.3, 0.3, 0.9).normalize(); ay.set(-0.95, 0.4 + low * 0.3, -0.45); ay.addScaledVector(az, -ay.dot(az)).normalize(); ax.crossVectors(ay, az);
    thing.makeBasis(ax, ay, az).setPosition(0.33 - pull * 0.13, -0.17 - low * 0.26 - (1 - show) * 0.4, 0.68 + pull * 0.13);
    left.to('open', thing, elbow.set(0.42, -0.62, 0.36), dt);
  }
  private pose(right: HandRig, left: HandRig, since: number, charge: number, dt: number): void {
    // Lean in and out of a job over its first and last eighth.
    const up = ease(this.shown), busy = ease(clamp(Math.min(charge, 1 - charge) * 8, 0, 1)), m = this.weapon.matrix;
    this.rod.visible = false;
    if (since < 0.05) right.squeeze = 1;
    if (this.item === ITEM.SWORD) {
      const n = this.fencer.now, e = this.fencer.edge;
      blade.set(-n.dir[0], n.dir[1], n.dir[2]); edge.set(-e[0], e[1], e[2]); layBlade(blade, edge, q4);
      m.compose(a3.set(-n.hand[0], n.hand[1], n.hand[2] + OUT), q4, ONE);
      // The arm comes first: where its elbow is says how the fist lies round the hilt. The edge is then turned toward where it should face as
      // far as the fist goes, which moves no steel: an edge that is a little off shows far less than a forearm that has left its elbow.
      wrist.copy(SHOULDER).sub(a3).setLength(0.07).add(a3); shoulderOf(wrist, shoulder); reachTo(shoulder, wrist, UPPER, FORE, POLE, elbow);
      limb.subVectors(elbow, a3).applyQuaternion(q4.invert()); right.heel('hilt', heel);
      // No fist turns faster than `TURN`: where the blade swings past the line of the arm, half a turn would else go by in one frame.
      const fast = TURN * dt, to = round(heel, limb);
      const was = this.fresh ? to : round(heel, a3.copy(this.faces).applyQuaternion(q4)), by = was + clamp(wrapAngle(to - was), -fast, fast), most = ROUND + ASIDE;
      this.faces.copy(heel).setZ(0).applyAxisAngle(Z, by).applyQuaternion(q4.invert()); this.fresh = false;
      this.edge += (clamp(wrapAngle(-by), -most, most) - this.edge) * (1 - Math.exp(-dt * 30));
      m.multiply(roll.makeRotationZ(by + this.edge)); thing.multiplyMatrices(m, roll.makeRotationZ(-clamp(this.edge, -ROUND, ROUND)));
      right.to('hilt', thing, elbow.add(POLE), dt); this.swim(left, 1, dt); return;
    }
    if (this.item === ITEM.GLASS) {
      const u = ease(this.raise);
      turned(lerp(0.17, 0, u), lerp(-0.2, -0.012, u) - (1 - up) * 0.4, lerp(-0.62, -0.42, u), lerp(0.5, 0, u), lerp(0.42, 0, u), 0, m);
      right.to('stock', thing.multiplyMatrices(m, part.makeTranslation(0, -0.066, -0.46)), elbow.set(-0.34, -0.52, 0.3), dt);
      left.to('stock', thing.multiplyMatrices(m, part.makeTranslation(0, -0.06, -0.26)), elbow.set(0.3, -0.52, 0.42), dt); return;
    }
    const rifle = this.item === ITEM.RIFLE, k = since < 0.04 ? since / 0.04 : Math.exp(-(since - 0.04) * (rifle ? 7 : 9.5));
    if (rifle) {
      // To load, the butt goes down and the muzzle comes up to where the other hand can reach it.
      turned(0.155 - busy * 0.06, -0.165 - (1 - up) * 0.5 - busy * 0.64 + k * 0.02, -0.48 + k * 0.12, 0.015 + k * 0.13 + busy * 1.14 - (1 - up) * 0.5, 0.05 + busy * 0.12, -busy * 0.12, m);
      right.to('rifle', m, elbow.set(-0.33, -0.5 - busy * 0.2, 0.16), dt);
      this.load(left, true, busy, charge, 0.07, 0.95, 0.16, dt);
    } else {
      turned(0.19 - busy * 0.13, -0.15 - (1 - up) * 0.45 - busy * 0.12 + k * 0.045, -0.64 + k * 0.1, 0.03 + k * 0.55 + busy * 0.8 - (1 - up) * 0.6, 0.09 + busy * 0.3, -busy * 0.25, m);
      right.to('pistol', m, elbow.set(-0.35, -0.5, 0.36), dt);
      if (busy > 0.02) this.load(left, false, busy, charge, 0.06, 0.32, 0.12, dt); else this.swim(left, 1, dt);
    }
  }
  /** The spare hand: under the fore-end, and while loading it works the rod in and out of the muzzle at (`bore`, `end`), `stroke` metres at a time. */
  private load(left: HandRig, both: boolean, busy: number, charge: number, bore: number, end: number, stroke: number, dt: number): void {
    const gun = this.weapon.matrix, long = end > 0.5 ? 1.5 : 1;
    if (both && busy < 0.4) { left.to('stock', gun, elbow.set(0.3, -0.62, 0.5), dt, 0.2); return; }
    // The hand leaves the stock, goes over to the muzzle, and only then is the rod in it.
    const ram = 0.5 + 0.5 * Math.cos(charge * Math.PI * 7), at = end + 0.05 + ram * stroke;
    this.rod.matrix.multiplyMatrices(gun, part.makeTranslation(0, bore, at)); left.to('rod', this.rod.matrix, elbow.set(0.42, -0.8, 0.3), dt, 0.2);
    this.rod.visible = left.settled > 0.75; this.rod.matrix.multiply(part.makeScale(1, 1, long));
  }
  private fly(dt: number): void {
    if (!this.flying) return;
    this.flying = false;
    this.lines.forEach((l, i) => {
      l.age += dt;
      const head = l.age * 230, tail = Math.max(0, head - 7);
      if (tail >= l.far) { this.streaks.setMatrixAt(i, NOWHERE); return; }
      this.flying = true;
      const end = Math.min(head, l.far), long = end - tail;
      this.streaks.setMatrixAt(i, m4.compose(a3.copy(l.from).addScaledVector(l.dir, tail + long / 2), q4.setFromUnitVectors(Z, l.dir), size.set(0.022, 0.022, Math.max(0.01, long))));
    });
    this.streaks.visible = this.flying;
    this.streaks.instanceMatrix.needsUpdate = true;
  }
  /** Everything on show, for compiling before play. */
  all(): void { if (this.right) this.right.mesh.visible = this.left!.mesh.visible = true; this.grip.visible = this.weapon.visible = this.rod.visible = this.streaks.visible = this.trails.mesh.visible = true; }
}
const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How far along loading a gun is, 0 to 1. */
export const loading = (item: number, charge: number): number => (charge > 0 && item > ITEM.SWORD ? charge / (item === ITEM.RIFLE ? RIFLE.load : PISTOL.load) : 0);
