import * as THREE from 'three';
import type { Env } from './scene/env.ts';
import { settle } from './scene/settle.ts';

/** Does this shader halt a frame at its first use? All that takes light does, and so do the longest of our own, the sky and the clouds. */
const isBig = (m: THREE.Material): boolean => m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial || (m instanceof THREE.ShaderMaterial && m.fragmentShader.length > 2500);

/** How many to draw next, after so many took this much longer than a frame without them, in milliseconds. */
export const nextBatch = (batch: number, extra: number): number => extra < 20 ? Math.min(24, batch * 2) : extra > 40 ? Math.max(1, batch >> 1) : batch;

/**
 * Waits until the graphics chip has drawn all it was given. Asking for one dot of the picture is the only sure way: `gl.finish`
 * does not wait in Chrome, and drawing that is only handed over seems to take no time.
 */
export const drawn = (gl: WebGLRenderingContext | WebGL2RenderingContext): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
const dot = new Uint8Array(4);

type Built = { currentProgram?: { isReady(): boolean } };
type Drawn = THREE.Mesh | THREE.Points | THREE.LineSegments | THREE.Sprite;
const isDrawn = (o: THREE.Object3D): o is Drawn => o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line || o instanceof THREE.Sprite;

/**
 * Gets every shader ready before play without leaving the player in front of nothing. A graphics chip meets a shader twice:
 * once when it is built, which goes on by itself in the background, and once at its first draw, which holds everything up for
 * a twentieth of a second each. So what the title shows is built and drawn first. Then, behind the title, the rest is drawn a
 * few things at a time through a hole one dot wide, so nothing halts and nothing is seen. Play opens when all of it is done.
 * The big shaders halt a frame for up to a tenth of a second however few are drawn, so they go first. The
 * rest are small enough to be met one by one behind the screen where a pirate is chosen, and nobody sees it.
 */
export class Warm {
  /** `shown` once the title can be drawn, `done` once everything has been. */
  shown = false; done = false;
  private left: Drawn[] = []; private first: Drawn[] | undefined; private soon: Drawn[] | undefined;
  private covered = false; private met = new Set<unknown>();
  private attic = new THREE.Group(); private batch = 3; private plain = Infinity;
  /** The title has its first picture. */
  onShown: () => void = () => {};
  private finish!: () => void;
  /** Resolves when nothing is left that could halt a frame. */
  readonly all = new Promise<void>((r) => { this.finish = r; });
  private ease!: () => void;
  /** Resolves when no big shader is left, so that another screen can be used while the rest is drawn. */
  readonly big = new Promise<void>((r) => { this.ease = r; });
  private shadows = new Set<{ isReady(): boolean }>(); private blank = new THREE.WebGLRenderTarget(1, 1);
  private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private camera: THREE.Camera; private env: Env;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, env: Env) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.env = env;
    this.attic.name = 'attic';
  }

  /** Start building the shaders of what is in the scene so far. It costs this page little, so ask as soon as something exists. */
  ask(what: THREE.Object3D = this.scene): void {
    settle(what, this.env);
    this.renderer.compile(what, this.camera, this.scene);
    this.askShadows(what);
  }
  /**
   * `compile` leaves out the shaders that draw shadows, so the first picture had to halt for each of them. This asks as Three.js
   * will when it draws the shadows: the same settings, no fog, into a target. It keeps shaders by their settings, so it finds these.
   */
  private askShadows(what: THREE.Object3D): void {
    const { renderer, scene } = this, fog = scene.fog, target = renderer.getRenderTarget(), asked = new Set<string>();
    scene.fog = null; renderer.setRenderTarget(this.blank);
    what.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      const own = o.customDepthMaterial as THREE.MeshDepthMaterial | undefined;
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        const side = m.shadowSide ?? (m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : m.side);
        const kind = [own?.id, o instanceof THREE.InstancedMesh && !!o.instanceColor, side, m.map?.channel, m.alphaTest, m.alphaMap?.channel, Object.keys(o.geometry.attributes)].join();
        if (asked.has(kind)) continue;
        asked.add(kind);
        const depth = own ?? new THREE.MeshDepthMaterial();
        depth.side = side; depth.map = m.map; depth.alphaMap = m.alphaMap; depth.alphaTest = m.alphaTest;
        // The same thing in another coat, and without what hangs on it.
        const stand = Object.create(o, { material: { value: depth }, children: { value: [] } }) as THREE.Mesh;
        renderer.compile(stand, this.camera, scene);
        this.shadows.add((renderer.properties.get(depth) as Built).currentProgram!);
      }
    });
    scene.fog = fog; renderer.setRenderTarget(target);
  }

  /** Draws the scene once it can be. Call in place of the renderer until `done`, with everything placed for this frame. `covered` when another picture is drawn over it. */
  render(covered = false): void {
    this.covered = covered;
    if (this.done) return this.renderer.render(this.scene, this.camera);
    if (!this.shown) {
      if (!this.first) this.sort();
      if (!this.first!.every((o) => this.ready(o)) || ![...this.shadows].every((p) => p.isReady())) return this.early();
      this.shown = true; this.plain = Infinity; this.batch = 3;
      for (const o of this.first!) this.meet(o);
      this.renderer.render(this.scene, this.camera);
      this.onShown();
      return;
    }
    const big = this.bigOnes();
    if (!big.length) this.ease();
    this.some(big.length ? big : this.left, (some) => { if (big.length) this.left = this.left.filter((o) => !some.includes(o)); });
    if (this.left.length) return;
    this.scene.remove(this.attic);
    this.done = true;
    this.finish();
  }

  /** Draws a few of these that are ready, and takes them off the list. As many at once as this machine takes in its stride. */
  private some(from: Drawn[], picked: (some: Drawn[]) => void = () => {}): void {
    // The drawing itself is timed, not the time from frame to frame: a page the browser holds to 30 pictures a second has long
    // frames however little there is to draw. The first time goes to a frame with nothing extra.
    const some: Drawn[] = [], start = performance.now(); let alone = false;
    const most = this.covered ? Math.min(12, this.batch) : this.batch;
    if (this.plain < Infinity) for (let i = 0; i < from.length && some.length < most; i++) if (this.ready(from[i])) {
      // Behind another screen, a shader that nothing has used yet comes by itself.
      if (this.covered && this.strange(from[i])) { if (some.length) continue; alone = true; }
      this.meet(from[i]); some.push(...from.splice(i--, 1));
      if (alone) break;
    }
    picked(some);
    this.peep(some);
    drawn(this.renderer.getContext());
    const took = performance.now() - start;
    this.plain = Math.min(this.plain, took);
    if (some.length && !alone) this.batch = nextBatch(this.batch, took - this.plain);
  }

  /** While the title waits for its last shaders, those that are ready get their first draw, alone and without shadows. */
  private early(): void {
    this.soon ??= [...this.first!];
    const { shadowMap } = this.renderer, { autoUpdate, needsUpdate } = shadowMap, all = [...this.first!, ...this.left], masks = all.map((o) => o.layers.mask);
    shadowMap.autoUpdate = shadowMap.needsUpdate = false;
    this.some(this.soon, (some) => { for (const o of all) if (!some.includes(o)) o.layers.mask = 0; });
    shadowMap.autoUpdate = autoUpdate; shadowMap.needsUpdate = needsUpdate;
    all.forEach((o, i) => { o.layers.mask = masks[i]; });
  }

  /** What this frame shows comes first; all the rest can wait. */
  private sort(): void {
    this.first = [];
    this.scene.updateMatrixWorld(); this.camera.updateMatrixWorld();
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const walk = (o: THREE.Object3D, on: boolean): void => {
      on &&= o.visible;
      if (isDrawn(o)) (on && (!o.frustumCulled || seen.intersectsObject(o)) ? this.first! : this.left).push(o);
      for (const c of o.children) walk(c, on);
    };
    walk(this.scene, true);
    this.scene.add(this.attic);
  }
  private programs(o: Drawn): unknown[] { return [o.material].flat().map((m) => (this.renderer.properties.get(m) as Built).currentProgram); }
  private strange(o: Drawn): boolean { return this.programs(o).some((p) => !this.met.has(p)); }
  private meet(o: Drawn): void { for (const p of this.programs(o)) this.met.add(p); }
  /** One thing for each big shader that nothing has used yet. */
  private bigOnes(): Drawn[] {
    const asked = new Set<unknown>();
    return this.left.filter((o) => {
      if (![o.material].flat().some(isBig) || !this.strange(o)) return false;
      const own = this.programs(o), fresh = own.some((p) => !asked.has(p));
      for (const p of own) asked.add(p);
      return fresh;
    });
  }
  private ready(o: Drawn): boolean {
    for (const m of [o.material].flat()) {
      const p = this.renderer.properties.get(m) as Built;
      if (p.currentProgram && !p.currentProgram.isReady()) return false;
    }
    return true;
  }

  /** One ordinary frame, with these few drawn as well, wherever they are and whether they show or not, but into one dot. */
  private peep(some: Drawn[]): void {
    const gl = this.renderer.getContext(), back: (() => void)[] = [];
    for (const o of some) {
      const { visible, frustumCulled, onBeforeRender, onAfterRender } = o, g = o.geometry as THREE.InstancedBufferGeometry, n = o instanceof THREE.InstancedMesh ? o.count : 0, many = g.instanceCount;
      o.visible = true; o.frustumCulled = false;
      if (o instanceof THREE.InstancedMesh && !n) o.count = 1;
      if (many === 0) g.instanceCount = 1;
      o.onBeforeRender = () => { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); };
      o.onAfterRender = () => { if (this.covered) return; gl.disable(gl.SCISSOR_TEST); gl.scissor(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); };
      back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; o.onBeforeRender = onBeforeRender; o.onAfterRender = onAfterRender; if (o instanceof THREE.InstancedMesh) o.count = n; if (many === 0) g.instanceCount = 0; });
    }
    // They keep their own places in the scene; the attic only makes sure they are come across.
    this.attic.children = some;
    if (this.covered) { this.renderer.setScissor(0, 0, 1, 1); this.renderer.setScissorTest(true); }
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    this.attic.children = [];
    for (const f of back) f();
  }
}
