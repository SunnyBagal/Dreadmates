import * as THREE from 'three';
import { LOAD, MAX_CREW, bucketHook, isBucket, type ShipDef } from '@dreadmates/shared';
import { bucket, bucketWater, itemMaterial } from './models/index.ts';

const m = new THREE.Matrix4(), hung = new THREE.Matrix4(), inHand = new THREE.Matrix4().makeTranslation(-0.38, 0.7, 0.36);

/** The bailing bucket: on its hook, in a mate's hand, or in front of our own eyes. */
export class BucketView {
  readonly group = new THREE.Group();
  /** Seconds left of the throw we have made but not yet heard back about. */
  poured = 0;
  private pails: THREE.InstancedMesh; private water: THREE.InstancedMesh;
  private mine = new THREE.Group(); private brim: THREE.Mesh;
  private loads = new Uint8Array(MAX_CREW);
  private where: (THREE.Object3D | undefined)[] = Array(MAX_CREW).fill(undefined);
  private raised = 0; private dip = 0; private was = 0; private sway = 0;

  constructor(d: ShipDef) {
    const wood = itemMaterial(), wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15 });
    const pail = bucket(), top = bucketWater();
    this.pails = new THREE.InstancedMesh(pail, wood, MAX_CREW + 1); this.water = new THREE.InstancedMesh(top, wet, MAX_CREW);
    for (const o of [this.pails, this.water]) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; this.group.add(o); }
    this.pails.castShadow = true;
    this.brim = new THREE.Mesh(top, wet);
    this.mine.add(new THREE.Mesh(pail, wood), this.brim);
    const h = bucketHook(d);
    hung.makeTranslation(h.x, h.y, h.z);
  }

  /** Take it out of our own hands for good. */
  stow(): void { this.mine.removeFromParent(); }
  /** What to show ourselves carrying, given what the server last said. */
  load(real: number): number { return this.poured > 0 && real === LOAD.BUCKET_FULL ? LOAD.BUCKET : real; }
  /** What a crew member has in hand. */
  hold(slot: number, load: number, body: THREE.Object3D): void { this.loads[slot] = load; this.where[slot] = body; }

  /** `eyes` is true when we see through our own eyes, and so see only our hands. */
  update(ship: THREE.Object3D, camera: THREE.Camera, me: number, eyes: boolean, dt: number): void {
    this.poured = Math.max(0, this.poured - dt);
    let n = 0, full = 0, free = true;
    for (let i = 0; i < MAX_CREW; i++) {
      if (!isBucket(this.loads[i])) continue;
      free = false;
      if (i === me && eyes) continue;
      const b = this.where[i]!;
      m.compose(b.position, b.quaternion, b.scale).multiply(inHand);
      this.pails.setMatrixAt(n++, m);
      if (this.loads[i] === LOAD.BUCKET_FULL) this.water.setMatrixAt(full++, m);
    }
    if (free) this.pails.setMatrixAt(n++, m.multiplyMatrices(ship.matrix, hung));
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
    this.mine.position.set(0.34 - out * 0.26, -0.13 - (1 - this.raised) * 0.6 - down + out * 0.08, -0.82 - out * 0.35);
    this.mine.rotation.set(-out * 1.5, 0.25, Math.sin(this.sway) * 0.03);
    this.brim.visible = load === LOAD.BUCKET_FULL;
  }
}
