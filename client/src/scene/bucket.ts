import * as THREE from 'three';
import { BUCKETS, LOAD, BODIES, bucketHook, isBucket, type ShipDef } from '@dreadmates/shared';
import { BailMarks } from './bailmarks.ts';
import type { Toil } from './toil.ts';
import { bucket, bucketWater, heldMaterial, itemMaterial, through } from './models/index.ts';

const m = new THREE.Matrix4(), hung = [new THREE.Matrix4(), new THREE.Matrix4()], inHand = new THREE.Matrix4().makeTranslation(-0.38, 0.7, 0.36);

/** The bailing buckets: on their hook, in a mate's hand, or in front of our own eyes. */
export class BucketView {
  readonly group = new THREE.Group();
  /** Outlines that show where to go. They belong in the ship's own space. */
  readonly marks: BailMarks;
  /** Seconds left of the throw we have made but not yet heard back about. */
  poured = 0;
  private pails: THREE.InstancedMesh; private water: THREE.InstancedMesh;
  private mine = new THREE.Group(); private brim: THREE.Mesh;
  private loads = new Uint8Array(BODIES);
  private where: (THREE.Object3D | undefined)[] = Array(BODIES).fill(undefined);
  private raised = 0; private dip = 0; private was = 0; private sway = 0;

  constructor(d: ShipDef) {
    const wood = itemMaterial(), wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15 });
    const pail = bucket(), top = bucketWater();
    this.pails = new THREE.InstancedMesh(pail, wood, BODIES + BUCKETS); this.water = new THREE.InstancedMesh(top, wet, BODIES);
    for (const o of [this.pails, this.water]) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; this.group.add(o); }
    this.pails.castShadow = true;
    this.brim = new THREE.Mesh(top, through(wet.clone(), 'wet'));
    this.mine.add(new THREE.Mesh(pail, heldMaterial()), this.brim); for (const o of this.mine.children) o.frustumCulled = false;
    // With the rest until it hangs before our eyes, or its shaders are not asked for in time.
    this.mine.visible = false; this.group.add(this.mine);
    const h = bucketHook(d);
    // The second hangs a little behind and to the side of the first, and swung round, so it can be seen that there are two.
    hung[0].makeTranslation(h.x, h.y, h.z); hung[1].makeRotationY(0.7).setPosition(h.x + 0.2, h.y - 0.07, h.z - 0.13);
    this.marks = new BailMarks(d);
  }

  /** Take it out of our own hands for good. */
  stow(): void { this.mine.removeFromParent(); }
  /** What to show ourselves carrying, given what the server last said. */
  load(real: number): number { return this.poured > 0 && real === LOAD.BUCKET_FULL ? LOAD.BUCKET : real; }
  /** What a crew member has in hand. */
  hold(slot: number, load: number, body: THREE.Object3D): void { this.loads[slot] = load; this.where[slot] = body; }

  /** Our own hand on it, when it is before our eyes. */
  grip(t: Toil): void { t.bucket(this.mine.position, this.mine.rotation); }
  /** `eyes` is true when we see through our own eyes, and so see only our hands. */
  update(ship: THREE.Object3D, camera: THREE.Camera, me: number, eyes: boolean, dt: number): void {
    this.poured = Math.max(0, this.poured - dt);
    let n = 0, full = 0, left = BUCKETS;
    for (let i = 0; i < BODIES; i++) {
      if (!isBucket(this.loads[i])) continue;
      left--;
      if (i === me && eyes) continue;
      const b = this.where[i]!;
      m.compose(b.position, b.quaternion, b.scale).multiply(inHand);
      this.pails.setMatrixAt(n++, m);
      if (this.loads[i] === LOAD.BUCKET_FULL) this.water.setMatrixAt(full++, m);
    }
    for (let i = 0; i < left; i++) this.pails.setMatrixAt(n++, m.multiplyMatrices(ship.matrix, hung[i]));
    this.pails.count = n; this.water.count = full;
    this.pails.visible = n > 0 && ship.visible; this.water.visible = full > 0;
    this.pails.instanceMatrix.needsUpdate = this.water.instanceMatrix.needsUpdate = true;

    const load = this.loads[me], held = isBucket(load) && eyes;
    if (this.mine.parent !== camera) camera.add(this.mine);
    this.raised += ((held ? 1 : 0) - this.raised) * (1 - Math.exp(-dt * 12));
    this.mine.visible = held;
    if (!held) { this.was = load; return; }
    if (load === LOAD.BUCKET_FULL && this.was === LOAD.BUCKET) this.dip = 1;
    this.was = load;
    this.dip = Math.max(0, this.dip - dt * 3);
    this.sway += dt * 2.4;
    // Scooped down into the water to fill, and swung out and over to throw.
    const out = this.poured > 0 ? Math.sin((1 - this.poured / 0.7) * Math.PI) : 0, down = Math.sin(this.dip * Math.PI) * 0.3;
    this.mine.position.set(0.34 - out * 0.26, -0.17 - (1 - this.raised) * 0.6 - down + out * 0.08, -1.1 - out * 0.35);
    this.mine.rotation.set(-out * 1.5, 0.25, Math.sin(this.sway) * 0.03);
    this.brim.visible = load === LOAD.BUCKET_FULL;
  }
}
