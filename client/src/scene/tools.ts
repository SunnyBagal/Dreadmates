import * as THREE from 'three';
import { Builder } from './build.ts';
import type { CrewMesh } from './crew.ts';
import type { Kit } from './kit.ts';
import type { Toil } from './toil.ts';

/** Shovels and fruit: in each crew member's hand, and a second set in front of our own eyes. */
export class Tools {
  private held: { shovel: THREE.Mesh; fruit: THREE.Mesh }[];
  private mine = new THREE.Group();
  private shovel: THREE.Mesh; private fruit: THREE.Mesh;
  private phase = 0; private shown = 0;

  constructor(kit: Kit, camera: THREE.Camera, crew: CrewMesh[]) {
    const k = kit.get('tool-shovel')!, spade = new THREE.BufferGeometry(), warm = Float32Array.from(k.col, (v, i) => v * (i % 3 === 0 ? 0.95 : i % 3 === 1 ? 0.8 : 0.62));
    spade.setAttribute('position', new THREE.BufferAttribute(k.pos, 3)); spade.setAttribute('normal', new THREE.BufferAttribute(k.nor, 3)); spade.setAttribute('color', new THREE.BufferAttribute(warm, 3));
    // Blade down, held near the top.
    spade.computeBoundingBox();
    const b = new Builder();
    b.color(0xffa62b); b.ball([0, 0, 0], 0.075, 0.07, 0.075, 9, 7); b.color(0x4f8f2f); b.bar([0, 0.06, 0], [0.05, 0.11, 0], 0.022, 0.006, 4);
    const pip = b.build(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    this.held = crew.map((c) => {
      const shovel = new THREE.Mesh(spade, mat), fruit = new THREE.Mesh(pip, mat);
      shovel.scale.setScalar(0.62); shovel.position.set(0.05, -0.2, 0.05); shovel.rotation.set(1.35, 0, 0); shovel.translateY(-0.75); shovel.castShadow = true;
      fruit.position.set(0, -0.3, 0.05);
      shovel.visible = fruit.visible = false;
      c.hand.add(shovel, fruit);
      return { shovel, fruit };
    });
    this.shovel = new THREE.Mesh(spade, mat); this.fruit = new THREE.Mesh(pip, mat);
    // Slimmer than the one in a mate's hand, which must be seen from afar: this one has to fit our fists.
    this.shovel.scale.set(0.3, 0.6, 0.2);
    this.mine.add(this.shovel, this.fruit);
    camera.add(this.mine);
    this.mine.visible = false;
  }
  hold(who: number, busy: number): void { const h = this.held[who]; h.shovel.visible = busy === 1; h.fruit.visible = busy === 3; }

  /** Our own hands on the shovel or the fruit. */
  grip(t: Toil, busy: number): void { if (busy === 1) t.dig(this.shovel); else t.eat(this.fruit); }
  /** Our own hands. True each time the blade bites. */
  work(busy: number, fresh: boolean, eyes: boolean, t: number, dt: number): boolean {
    if (fresh) this.phase = 0;
    const was = this.phase;
    this.phase += dt;
    this.shown += ((busy === 1 || busy === 3 ? 1 : 0) - this.shown) * (1 - Math.exp(-dt * 14));
    this.mine.visible = eyes && this.shown > 0.02 && (busy === 1 || busy === 3);
    this.shovel.visible = busy === 1; this.fruit.visible = busy === 3;
    if (busy === 1) {
      // Push down and forward, then lever up and away to the side.
      const c = (this.phase / 1.2) % 1, down = c < 0.35 ? c / 0.35 : 0, up = c >= 0.35 ? Math.sin((c - 0.35) / 0.65 * Math.PI) : 0, dig = down * down * (c < 0.35 ? 1 : 0);
      this.shovel.position.set(0.32 - up * 0.3, -0.98 - dig * 0.3 + up * 0.22 - (1 - this.shown), -1.15 - dig * 0.12);
      this.shovel.rotation.set(-0.72 + dig * 0.16 + up * 0.5, 0.35 + up * 0.5, 0.22 + up * 0.35);
      return Math.floor((was + 0.78) / 1.2) !== Math.floor((this.phase + 0.78) / 1.2);
    }
    if (busy === 3) this.fruit.position.set(0.17 - this.phase * 0.06, -0.38 + this.shown * 0.12 + Math.abs(Math.sin(t * 11)) * 0.02, -0.62);
    return false;
  }
  all(): void { for (const h of this.held) h.shovel.visible = h.fruit.visible = true; this.mine.visible = true; }
}
