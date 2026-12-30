import * as THREE from 'three';
import { BLADE, HAND, ITEM, PISTOL, RIFLE, clamp, type Grip, type Vec3 } from '@dreadmates/shared';
import type { CrewMesh } from './crew.ts';
import { Fencer, Trails, layBlade, reachTo } from './fencer.ts';
import * as models from './models/index.ts';
import { NEWCOMERS, coatOf, skinOf } from './newcomers.ts';

const STREAKS = 14;
const MUZZLE: Record<number, [number, number]> = { [ITEM.PISTOL]: [0.06, 0.32], [ITEM.RIFLE]: [0.07, 0.95] };
const COATS = [0xa52e2b, 0xe07b2a, 0x1d8f8c, 0x55713a], SKINS = [0xd99a6c, 0x8d5534, 0xe3b189, 0xc98560];
const v = new THREE.Vector3(), a3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), size = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
/**
 * How each fist lies on its weapon: the way its thumb end points, the way the wrist lies behind it, and the way the arm runs on
 * from there. The weapon points along +z, and right is -x.
 */
interface Lie { thumb: THREE.Vector3; wrist: THREE.Vector3; arm: THREE.Vector3 }
const dir = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).normalize();
const PISTOL_LIE: Lie = { thumb: dir(0, 1, 0.3), wrist: dir(-0.14, -0.02, -1), arm: dir(-0.2, -0.12, -1) };
const RIFLE_LIE: Lie = { thumb: dir(0, 0.7, 0.72), wrist: dir(-0.25, 0.3, -0.83), arm: dir(-0.5, -0.4, -0.8) };
/** The palm is under the fore-end and the fingers go across to the far side. */
const STOCK_LIE: Lie = { thumb: dir(0, 0.02, 1), wrist: dir(0.9, -0.42, 0), arm: dir(0.55, -0.62, -0.55) };
/** The spyglass lies on the palm of each hand, thumbs along it. */
const GLASS_LIE: Lie = { thumb: dir(0, 0.02, 1), wrist: dir(-0.9, -0.42, 0), arm: dir(-0.55, -0.62, -0.55) };
const ROD_LIE: Lie = { thumb: dir(0, 0, -1), wrist: dir(0.8, -0.3, 0), arm: dir(0.62, -0.35, -0.6) };
const PADDLE_LIE: Lie = { thumb: dir(-1, 0.35, 0.1), wrist: dir(0.3, -0.35, -0.9), arm: dir(0.35, -0.6, -0.75) };
/** Our own sword arm, from the eyes, with right at -x and forward at +z as the models have it. */
const SHOULDER = new THREE.Vector3(-0.27, -0.46, -0.12), POLE = new THREE.Vector3(-0.55, -1, -0.1), UPPER = 0.36, LOWER = 0.36;
const elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), blade = new THREE.Vector3(), edge = new THREE.Vector3(), limb = new THREE.Vector3(), thumb = new THREE.Vector3();
const HOLDS: models.Hold[] = ['hilt', 'pistol', 'rifle', 'stock', 'rod', 'open'];
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const ease = (u: number): number => u * u * (3 - 2 * u);

/** Cutlass, pistol and rifle: in every hand on deck, and in front of our own eyes. One mesh a hand, and one draw call for every ball in the air. */
export class ArmsView {
  readonly streaks: THREE.InstancedMesh;
  private shapes: (THREE.BufferGeometry | undefined)[];
  private mat = models.itemMaterial();
  private held = new Map<CrewMesh, THREE.Mesh>();
  /** First person: a grip that is thrown about, with the weapon and both forearms on it. */
  private grip = new THREE.Group();
  private weapon: THREE.Mesh;
  /** Arms bend at the wrist, so hand and sleeve are two pieces: the right, and then the spare one. */
  private hand: THREE.Mesh; private sleeve: THREE.Mesh; private spare: THREE.Mesh; private cuff: THREE.Mesh;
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
    if (who === this.who) return;
    this.who = who;
    const coat = who < NEWCOMERS ? COATS[who % COATS.length] : coatOf(who), skin = who < NEWCOMERS ? SKINS[who % SKINS.length] : skinOf(who);
    this.sleeve.geometry = models.sleeve(coat); this.cuff.geometry = models.sleeve(coat, 1.1);
    for (const h of HOLDS) { this.holds[h]?.dispose(); this.holds[h] = models.fist(h, skin); }
    this.hand.geometry = this.holds.hilt!; this.spare.geometry = this.holds.stock!;
  }
  private who = -1;
  private holds: Partial<Record<models.Hold, THREE.BufferGeometry>> = {};
  /** What the spare hand rams a charge home with. */
  private rod: THREE.Mesh;

  constructor(camera: THREE.Camera, slot: number) {
    this.shapes = [undefined, models.cutlass(), models.pistol(), models.rifle(), models.spyglass()];
    this.weapon = new THREE.Mesh(this.shapes[1], this.mat);
    this.hand = new THREE.Mesh(undefined, this.mat); this.sleeve = new THREE.Mesh(undefined, this.mat); this.spare = new THREE.Mesh(undefined, this.mat); this.cuff = new THREE.Mesh(undefined, this.mat); this.rod = new THREE.Mesh(models.ramrod(), this.mat);
    this.spare.scale.x = this.cuff.scale.x = -1;
    this.dress(slot);
    // Models point along +z and a camera looks along -z.
    const turned = new THREE.Group();
    turned.rotation.y = Math.PI;
    turned.add(this.weapon, this.hand, this.sleeve, this.spare, this.cuff, this.rod);
    this.grip.add(turned);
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
  ownMuzzle(item: number, out: Vec3): void { this.tip(this.weapon, item, out); }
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
    // A blade is seen going back to the hip before anything else comes up.
    const putting = !sword && this.item === ITEM.SWORD && this.fencer.out > 0;
    if (item !== this.item && item && !putting) { this.item = item; this.shown = 0; this.weapon.geometry = this.shapes[item]!; }
    this.shown = putting || sword ? 1 : clamp(this.shown + (item ? dt : -dt) * 6.5, 0, 1);
    if (!item && !putting && this.item === ITEM.SWORD) { this.shown = 0; this.item = ITEM.HANDS; }
    // With the spyglass at the eye there is only the round view.
    this.grip.visible = eyes && this.shown > 0 && (this.item !== ITEM.GLASS || this.raise < 0.85);
    this.stride += dt * speed * 2.1;
    this.afloat = clamp(this.afloat + (wet ? dt : -dt) * 4, 0, 1); this.paddle += dt * 3.4;
    if (this.grip.visible) this.pose(since, charge, wet ? 0 : Math.min(1, speed / 4.6));
    this.fly(dt);
  }
  /** Where the bright part of our own blade is, in the world, for the line it leaves in the air. */
  readonly place = (g: Grip, near: THREE.Vector3, tip: THREE.Vector3): void => {
    const m = this.grip.matrixWorld;
    near.set(g.hand[0] + g.dir[0] * BLADE * 0.72, g.hand[1] + g.dir[1] * BLADE * 0.72, -g.hand[2] - g.dir[2] * BLADE * 0.72).applyMatrix4(m);
    tip.set(g.hand[0] + g.dir[0] * BLADE, g.hand[1] + g.dir[1] * BLADE, -g.hand[2] - g.dir[2] * BLADE).applyMatrix4(m);
  };
  /** In the water the spare hand keeps us up: out in front, round to the side with the palm back, and home again low, out of sight. */
  private afloat = 0; private paddle = 0;
  private swim(spare: number): void {
    const show = ease(this.afloat) * spare;
    if (show <= 0.01) return;
    const a = this.paddle, g = this.grip.position, pull = Math.cos(a), low = Math.max(0, -Math.sin(a));
    this.spare.geometry = this.holds.open!;
    this.other(0.34 - pull * 0.13 + g.x, -0.3 - low * 0.26 - (1 - show) * 0.4 - g.y, 0.5 + pull * 0.13 + g.z, PADDLE_LIE);
  }
  private pose(since: number, charge: number, walk: number): void {
    const g = this.grip, up = ease(this.shown), swayX = Math.sin(this.stride) * 0.011 * walk, swayY = Math.abs(Math.cos(this.stride)) * 0.013 * walk;
    // Lean in and out of a job over its first and last eighth.
    const busy = ease(clamp(Math.min(charge, 1 - charge) * 8, 0, 1)), sword = this.item === ITEM.SWORD;
    this.rod.visible = false;
    this.spare.visible = this.cuff.visible = false;
    if (sword) {
      this.hand.geometry = this.holds.hilt!;
      const n = this.fencer.now, e = this.fencer.edge, calm = 1 - this.fencer.live;
      g.position.set(swayX * 1.4 * calm, -swayY * 1.4 * calm, 0); g.rotation.set(0, 0, 0);
      blade.set(-n.dir[0], n.dir[1], n.dir[2]); edge.set(-e[0], e[1], e[2]);
      this.weapon.position.set(-n.hand[0], n.hand[1], n.hand[2]);
      layBlade(blade, edge, this.weapon.quaternion);
      // The forearm from the elbow, and a fist that lies between it and the blade: a cutlass sits slantwise in the palm.
      wrist.copy(this.weapon.position);
      reachTo(SHOULDER, wrist, UPPER, LOWER, POLE, elbow);
      limb.subVectors(elbow, this.weapon.position).normalize();
      // The hilt lies a little slantwise in the fist, and the wrist makes up the rest of the difference.
      thumb.copy(blade).addScaledVector(limb, -limb.dot(blade) * 0.9).normalize();
      // A little down the grip, clear of the bowl.
      grasp(this.hand, this.weapon.position.x - blade.x * 0.018, this.weapon.position.y - blade.y * 0.018, this.weapon.position.z - blade.z * 0.018, thumb, limb);
      // The sleeve meets the hand at the wrist and runs from there to the elbow.
      wrist.set(models.WRIST.x, 0, models.WRIST.z).applyQuaternion(this.hand.quaternion).add(this.hand.position);
      // Half of the bend is shared out along the arm, which is out of sight, so the hand never stands out of its cuff.
      follow(this.sleeve, this.hand, limb.subVectors(elbow, wrist).normalize().add(thumb.set(0, 0, -1).applyQuaternion(this.hand.quaternion)).normalize());
      this.swim(1);
      return;
    }
    this.weapon.position.set(0, 0, 0); this.weapon.quaternion.identity();
    if (this.item === ITEM.GLASS) {
      const u = ease(this.raise);
      this.hand.geometry = this.spare.geometry = this.holds.stock!;
      g.position.set(lerp(0.2, 0, u) + swayX * (1 - u), lerp(-0.34, -0.012, u) - swayY * (1 - u) - (1 - up) * 0.4, lerp(-0.42, -0.3, u));
      g.rotation.set(lerp(0.75, 0, u), lerp(0.5, 0, u), 0);
      lay(this.hand, this.sleeve, 0, 0, -0.02, GLASS_LIE); this.other(0, 0, 0.2, STOCK_LIE);
      return;
    }
    const rifle = this.item === ITEM.RIFLE, k = since < 0.04 ? since / 0.04 : Math.exp(-(since - 0.04) * (rifle ? 7 : 9.5));
    this.hand.geometry = rifle ? this.holds.rifle! : this.holds.pistol!;
    if (rifle) {
      // To load, the butt goes down and the muzzle comes up to where the other hand can reach it.
      g.position.set(0.17 + swayX - busy * 0.1, -0.2 - swayY - (1 - up) * 0.55 - busy * 0.36 + k * 0.02, -0.34 + k * 0.13 - busy * 0.12);
      g.rotation.set(0.01 + k * 0.16 + busy * 0.92 - (1 - up) * 0.5, 0.035 + busy * 0.12, -busy * 0.12);
      lay(this.hand, this.sleeve, 0, 0, -0.012, RIFLE_LIE);
      this.load(true, busy, charge, 0.053, 0.4, 0.07, 0.95, 0.2);
    } else {
      g.position.set(0.21 + swayX - busy * 0.13, -0.19 - swayY - (1 - up) * 0.5 - busy * 0.08 + k * 0.045, -0.5 + k * 0.1);
      g.rotation.set(0.02 + k * 0.6 + busy * 0.8 - (1 - up) * 0.6, 0.05 + busy * 0.3, -busy * 0.25);
      lay(this.hand, this.sleeve, 0, -0.035, -0.032, PISTOL_LIE);
      this.load(false, busy, charge, 0.045, 0.2, 0.06, 0.32, 0.12);
      this.swim(1 - busy);
    }
  }
  private other(x: number, y: number, z: number, how: Lie): void { this.spare.visible = this.cuff.visible = true; lay(this.spare, this.cuff, x, y, z, how); }
  /** The spare hand: on the fore-end at (`y`, `z`), and while loading it works the rod in and out of the muzzle at (`bore`, `end`), `stroke` metres at a time. */
  private load(both: boolean, busy: number, charge: number, y: number, z: number, bore: number, end: number, stroke: number): void {
    if (!both && busy <= 0.02) return;
    // The hand leaves the stock, goes over to the muzzle, and only then is the rod in it.
    const ram = 0.5 + 0.5 * Math.cos(charge * Math.PI * 7), at = end + 0.05 + ram * stroke, side = Math.sin(busy * Math.PI) * 0.07, rod = busy > 0.5;
    this.spare.geometry = rod ? this.holds.rod! : this.holds.stock!;
    this.other(side, lerp(y, bore, busy), lerp(z, at, busy), rod ? ROD_LIE : STOCK_LIE);
    this.rod.visible = rod; this.rod.position.set(side, lerp(y, bore, busy), lerp(z, at, busy)); this.rod.scale.z = end > 0.5 ? 1.5 : 1;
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
  all(): void { this.grip.visible = this.weapon.visible = this.streaks.visible = this.trails.mesh.visible = true; }
}
const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), joint = new THREE.Vector3();
/** Close a fist at a point on the weapon, with its thumb end exactly along `thumb` and its wrist as near `back` as that allows. */
function grasp(hand: THREE.Mesh, x: number, y: number, z: number, thumb: THREE.Vector3, back: THREE.Vector3): void {
  ay.copy(thumb).normalize(); az.copy(back).negate(); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az);
  hand.quaternion.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
  hand.position.set(x, y, z);
}
/** Run a sleeve on from the wrist of a hand, along `arm`. */
function follow(sleeve: THREE.Mesh, hand: THREE.Mesh, arm: THREE.Vector3): void {
  az.copy(arm).negate(); ay.set(0, 1, 0).applyQuaternion(hand.quaternion); ay.addScaledVector(az, -ay.dot(az)).normalize(); ax.crossVectors(ay, az);
  sleeve.quaternion.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
  joint.set(models.WRIST.x * hand.scale.x, 0, models.WRIST.z);
  sleeve.position.copy(joint).applyQuaternion(hand.quaternion).add(hand.position).sub(joint.applyQuaternion(sleeve.quaternion));
}
function lay(hand: THREE.Mesh, sleeve: THREE.Mesh, x: number, y: number, z: number, how: Lie): void { grasp(hand, x, y, z, how.thumb, how.wrist); follow(sleeve, hand, how.arm); }
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How far along loading a gun is, 0 to 1. */
export const loading = (item: number, charge: number): number => (charge > 0 && item > ITEM.SWORD ? charge / (item === ITEM.RIFLE ? RIFLE.load : PISTOL.load) : 0);
