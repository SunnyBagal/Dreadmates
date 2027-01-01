import * as THREE from 'three';
import { ARM, ELBOW, FINGER, FORE, HIGH, JOINTS, PARENT, UPPER, hang, lay, unpack, type Hand, type Hold, type Lay } from './models/grasp.ts';
import { reachTo } from './fencer.ts';
import { LENS, heldMaterial } from './models/shape.ts';
import type { Outfit } from './models/wear.ts';

/** The hand every pirate shares: its shape, and how it closes on each thing. One file, made by `tools/hands/bake.ts`. */
let one: Hand | undefined;
export const theHand = (): Hand | undefined => one;
export function lendHand(file: ArrayBuffer): void { one = unpack(file); }
export async function loadHand(): Promise<void> {
  const r = await fetch('/hands.bin');
  if (!r.ok) throw new Error('Could not load the hands');
  lendHand(await r.arrayBuffer());
}

/** Our own hands are seen through a longer lens than the world, however wide the player's view is. Up close a wide one swells whatever is near. */
const VIEW = 54 * Math.PI / 360;
/** `k` is 0 for hands on something that stands in the world, and 1 for what only our own eyes see. */
export function focus(camera: THREE.PerspectiveCamera, k: number): void {
  LENS.wide.value = k ? Math.tan(camera.fov * Math.PI / 360) / Math.tan(VIEW) : 1; LENS.deep.value = k ? 0.25 : 1; brink = Math.min(0.62, 0.32 / Math.tan(k ? VIEW : camera.fov * Math.PI / 360));
}

const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), d = new THREE.Vector3(), t = new THREE.Quaternion(), BACK = new THREE.Vector3(0, 0, -1), m = new THREE.Matrix4(), e = new THREE.Euler();
const ease = (u: number): number => u * u * (3 - 2 * u);
/** How far a wrist bends before the arm must follow, and before the elbow begins to swing to spare it. */
const BEND = 0.95, EASY = 0.75;
/** Our own right shoulder, from the eyes, as the models have it. It is as far ahead as `OUT` in arms.ts holds the hands, so that an arm of its true length reaches them. */
export const SHOULDER = new THREE.Vector3(-0.23, -0.4, 0.2);
const joint = new THREE.Vector3(), knee = new THREE.Vector3(), line = new THREE.Vector3(), back = new THREE.Vector3(), pole = new THREE.Vector3(), fore = new THREE.Quaternion();
/** As far ahead as a shoulder may come before the end of its sleeve is in the picture. It hangs on the lens, so `focus` sets it. */
let brink = 0.6;
/**
 * The shoulder a hand at `wrist` hangs from. It leans forward after a hand too far off for a bent arm, as a body does behind a cut, and back from
 * one too near, but never up. Gives how much longer than it is the arm must be: 1, but for a few things held very far out.
 */
export function shoulderOf(wrist: THREE.Vector3, out: THREE.Vector3): number {
  const most = (FORE + UPPER) * 0.94, high = SHOULDER.y - wrist.y; let aside = SHOULDER.x - wrist.x; const room = Math.sqrt(Math.max(0.05, most * most * 0.81 - high * high)); aside = Math.max(-room, Math.min(room, aside));
  const flat = aside * aside + high * high, left = Math.sqrt(Math.max(0.07, most * most - flat)), near = Math.sqrt(Math.max(0, 0.0576 - flat));
  out.set(wrist.x + aside, SHOULDER.y, Math.min(brink, wrist.z - near, Math.max(SHOULDER.z, wrist.z - left)));
  return Math.max(1, out.distanceTo(wrist) / most);
}

/**
 * One hand with its arm, on 28 joints. It is told what to hold and where that is, and closes on it by itself. Everything is
 * given as the models have it: +z ahead, +y up, right at -x. The left hand is the right one in a mirror.
 */
export class HandRig {
  readonly mesh: THREE.SkinnedMesh;
  private bones: THREE.Bone[]; private side: number;
  private lays = {} as Record<Hold, Lay>; private root = new THREE.Quaternion(); private arm = new THREE.Quaternion();
  /** How much longer than it is the arm must be to reach. */
  long = 1;
  private hold: Hold = 'open'; private was: Hold = 'open';
  /** How far from the last hold to this one, 0 to 1, and how long that takes. */
  private k = 1; private takes = 0.14;
  private fromAt = new THREE.Vector3(); private fromTurn = new THREE.Quaternion(); private fromJoints = Array.from({ length: JOINTS }, () => new THREE.Quaternion()); private fromArm = new THREE.Vector3();
  private at = new THREE.Vector3(); private turn = new THREE.Quaternion(); private way = new THREE.Vector3();
  private paint: Float32Array = new Float32Array(0); private from: Int32Array = new Int32Array(0); private leaving = 0; private spot = 0; private clock: number;
  /** Grip tightened by a kick or a blow, 0 to 1. It eases off by itself. */
  squeeze = 0;

  constructor(hand: Hand, left: boolean) {
    this.side = left ? -1 : 1; this.clock = left ? 2.3 : 0;
    const by = hang(hand.rest); this.root.copy(by[0].turn); this.arm.copy(by[ARM].turn);
    this.bones = by.map((b) => { const o = new THREE.Bone(); o.position.copy(b.at); o.quaternion.copy(b.turn); return o; });
    PARENT.forEach((up, j) => { if (up >= 0) this.bones[up].add(this.bones[j]); });
    this.bones.push(new THREE.Bone(), new THREE.Bone());
    const rest = hand.rest.map((r) => r.clone().invert()), { x, y, z } = new THREE.Vector3().setFromMatrixPosition(hand.rest[ARM]); for (const _ of [ELBOW, HIGH]) rest.push(new THREE.Matrix4().makeTranslation(-x - 0.004, -y + 0.001, FORE - z));
    for (const h of Object.keys(hand.holds) as Hold[]) this.lays[h] = lay(hand.rest, hand.holds[h].pose);
    this.light = hand.holds;
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), heldMaterial());
    this.mesh.add(this.bones[0], this.bones[ELBOW], this.bones[HIGH]); this.mesh.bind(new THREE.Skeleton(this.bones, rest), new THREE.Matrix4());
    this.mesh.scale.x = this.side; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  private light: Hand['holds'];

  /** Skin, wraps, rings and sleeve. */
  wear(o: ReturnType<Outfit['build']>): void {
    this.mesh.geometry.dispose(); this.mesh.geometry = o.geometry; this.paint = o.paint; this.from = o.from;
    o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.paint.length), 3).setUsage(THREE.DynamicDrawUsage)); this.shade();
  }
  /** The light that reaches into a closed hand is worked out beforehand, and changes as it opens. */
  private shade(): void {
    const c = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute, a = this.light[this.was].light, b = this.light[this.hold].light, { paint, from } = this, out = c.array, k = this.k;
    for (let i = 0; i < from.length; i++) { const f = from[i], l = f < 0 ? 1 : 0.3 + 0.7 * (a[f] + (b[f] - a[f]) * k) / 255; out[i * 3] = paint[i * 3] * l; out[i * 3 + 1] = paint[i * 3 + 1] * l; out[i * 3 + 2] = paint[i * 3 + 2] * l; }
    c.needsUpdate = true;
  }

  /** Where the wrist would be, holding something that lies like `thing`. */
  wrist(hold: Hold, thing: THREE.Matrix4, out: THREE.Vector3): THREE.Vector3 { const l = this.lays[hold].at; return out.set(l.x * this.side, l.y, l.z).applyMatrix4(thing); }
  /** Which way the back of the hand would then face. */
  heel(hold: Hold, out: THREE.Vector3): THREE.Vector3 { out.copy(BACK).applyQuaternion(t.copy(this.root).invert().premultiply(this.lays[hold].turn)); out.x *= this.side; return out; }

  /**
   * Hold something that lies like `thing`, with the elbow toward `elbow`. Call it each frame. A change of hold is gone through in `takes`
   * seconds, and a hand that was not there comes up from below. A change of `spot` is a new grip on the same thing.
   */
  to(hold: Hold, thing: THREE.Matrix4, elbow: THREE.Vector3, dt: number, takes = 0.14, spot = 0): void {
    const hidden = !this.mesh.visible, side = this.side;
    if (hidden || hold !== this.hold || spot !== this.spot || this.leaving > 0) {
      this.fromAt.copy(this.at); this.fromAt.y += this.mesh.position.y; this.mesh.position.y = 0; this.fromTurn.copy(this.turn); this.fromArm.copy(this.way); this.fromJoints.forEach((f, j) => f.copy(this.bones[j].quaternion));
      this.was = hidden ? hold : this.hold; this.hold = hold; this.k = 0; this.takes = takes; this.spot = spot; this.leaving = 0; this.mesh.visible = true;
    }
    const l = this.lays[hold];
    // In the mirror, for a left hand.
    thing.decompose(p, q, s); if (side < 0) { p.x = -p.x; q.y = -q.y; q.z = -q.z; }
    this.at.copy(l.at).applyQuaternion(q).add(p); this.turn.multiplyQuaternions(q, l.turn);
    this.way.set(elbow.x * side, elbow.y, elbow.z);
    if (hidden) { this.fromAt.copy(this.at).add(p.set(0, -0.3, -0.08)); this.fromTurn.copy(this.turn); this.fromArm.copy(this.way); }
    // A hand that has to turn far takes longer over it.
    if (this.k === 0) this.takes *= 1 + 0.4 * this.fromTurn.angleTo(this.turn);
    this.step(dt);
  }
  /** Lay both bones of the arm behind the hand, from a shoulder that is always in the same place but for a lean. */
  private reach(): void {
    const { at, root, bones } = this, long = this.long = shoulderOf(at, joint), up = UPPER * long, low = FORE * long;
    // Where the elbow is asked to be, and from there some way toward where the hand would have it, the more the wrist is bent.
    t.copy(root).invert().premultiply(this.turn); back.copy(BACK).applyQuaternion(t); pole.subVectors(this.way, at); reachTo(joint, at, up, low, pole, knee);
    const bent = Math.cos(EASY) - d.subVectors(knee, at).normalize().dot(back); if (bent > 0) { line.subVectors(joint, at).normalize(); pole.addScaledVector(line, -pole.dot(line)).normalize().addScaledVector(back, bent * 3); reachTo(joint, at, up, low, pole, knee); }
    // The arm, as the hand feels it, and no further round than a wrist goes.
    d.subVectors(knee, at).normalize().applyQuaternion(fore.copy(t).invert());
    const off = d.angleTo(BACK); q.setFromUnitVectors(BACK, d); if (off > BEND) q.copy(fore.identity().slerp(q, BEND / off));
    bones[ARM].quaternion.copy(root).invert().multiply(q).multiply(root).multiply(this.arm);
    fore.multiplyQuaternions(t, q); d.copy(BACK).applyQuaternion(fore); knee.copy(at).addScaledVector(d, low);
    // From the elbow on to the shoulder. The joint itself turns half as far and stands out a little, as a bent elbow does.
    const rest = line.subVectors(joint, knee).length(); q.setFromUnitVectors(d, line.normalize()); const { [ELBOW]: mid, [HIGH]: high } = bones;
    high.position.copy(knee); high.quaternion.multiplyQuaternions(q, fore); mid.quaternion.slerpQuaternions(fore, high.quaternion, 0.5); mid.position.copy(knee).addScaledVector(d.sub(line), 0.009); bones[ARM].scale.z = mid.scale.z = long; high.scale.z = rest / UPPER;
  }
  private step(dt: number): void {
    const { bones, k: before } = this, l = this.lays[this.hold]; this.k = Math.min(1, before + dt / this.takes); this.clock += dt; this.squeeze *= Math.exp(-dt * 9);
    const k = ease(this.k), root = bones[0], live = 0.012;
    if (k < 1) { this.at.lerpVectors(this.fromAt, this.at, k); this.turn.slerpQuaternions(this.fromTurn, q.copy(this.turn), k); this.way.lerpVectors(this.fromArm, this.way, k); }
    root.position.copy(this.at); root.quaternion.copy(this.turn);
    for (let j = 1; j < ARM; j++) { const b = bones[j].quaternion.copy(l.joints[j]); if (k < 1) b.slerpQuaternions(this.fromJoints[j], q.copy(b), k); }
    // Fingers are never quite still: each gives and takes a hair, and all close on a kick.
    FINGER.forEach((f, i) => { const w = Math.sin(this.clock * (0.7 + i * 0.13) + i * 1.9) * Math.sin(this.clock * 0.31 + i) * live, open = this.hold === 'open' ? 3 : 1; bones[f[0]].quaternion.multiply(t.setFromEuler(e.set(-w * open - this.squeeze * 0.05, 0, 0))); bones[f[1]].quaternion.multiply(t.setFromEuler(e.set(-w * 0.8 * open - this.squeeze * 0.06, 0, 0))); });
    this.reach();
    if (before < 1 && (this.was !== this.hold || before === 0)) this.shade();
  }
  /** Nothing to hold any more: down and out of sight. */
  drop(dt: number): void {
    if (!this.mesh.visible) return;
    this.leaving += dt / 0.16; if (this.leaving >= 1) { this.hide(); return; }
    this.mesh.position.y = -(this.leaving ** 2) * 0.4;
  }
  hide(): void { this.mesh.visible = false; this.leaving = 0; this.mesh.position.y = 0; }
  /** How steady the change to the present hold is: 1 when it is done. */
  get settled(): number { return this.k; }
}

/** A matrix as the camera has it (right at +x, ahead at -z), as the models have it. */
export function turned(px: number, py: number, pz: number, rx: number, ry: number, rz: number, out: THREE.Matrix4): THREE.Matrix4 {
  // Half a turn about y on both sides.
  q.setFromEuler(e.set(rx, ry, rz, 'XYZ')); q.x = -q.x; q.z = -q.z;
  return out.compose(p.set(-px, py, -pz), q, s.set(1, 1, 1));
}
/** From any space into the camera's, as the models have it. */
export function seen(camera: THREE.Camera, world: THREE.Matrix4, out: THREE.Matrix4): THREE.Matrix4 {
  // Where it is now, not where the last picture was taken from: under sail those are a hand's breadth apart.
  camera.updateWorldMatrix(true, false);
  return out.copy(camera.matrixWorld).invert().multiply(world).premultiply(m.makeRotationY(Math.PI));
}
