import * as THREE from 'three';
import type { Env } from './scene/env.ts';
import { settle } from './scene/settle.ts';

type Drawn = THREE.Mesh | THREE.Points | THREE.LineSegments | THREE.Sprite;
const isDrawn = (o: THREE.Object3D): o is Drawn => o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line || o instanceof THREE.Sprite;

/**
 * Gets every shader ready before play without leaving the player in front of nothing. A graphics chip meets a shader twice:
 * once when it is built, which goes on by itself in the background, and once at its first draw, which holds everything up for
 * a twentieth of a second each. So what the title shows is built and drawn first. Then, behind the title, the rest is drawn a
 * few things at a time through a hole one dot wide, so nothing halts and nothing is seen. Play opens when all of it is done.
 */
export class Warm {
  /** `shown` once the title can be drawn, `done` once everything has been. */
  shown = false; done = false;
  private left: Drawn[] = []; private first: Drawn[] | undefined;
  private attic = new THREE.Group(); private batch = 3; private last = 0;
  /** The title has its first picture. */
  onShown: () => void = () => {};
  private finish!: () => void;
  /** Resolves when nothing is left that could halt a frame. */
  readonly all = new Promise<void>((r) => { this.finish = r; });
  private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private camera: THREE.Camera; private env: Env;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, env: Env) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.env = env;
    this.attic.name = 'attic';
  }

  /** Start building the shaders of what is in the scene so far. It costs this page little, so ask as soon as something exists. */
  ask(what: THREE.Object3D = this.scene): void {
    settle(what, this.env);
    this.renderer.compile(what, this.camera, this.scene);
  }

  /** Draws the scene once it can be. Call in place of the renderer until `done`, with everything placed for this frame. */
  render(): void {
    if (this.done) return this.renderer.render(this.scene, this.camera);
    if (!this.shown) {
      if (!this.first) this.sort();
      if (!this.first!.every((o) => this.ready(o))) return;
      this.shown = true;
      this.renderer.render(this.scene, this.camera);
      this.onShown();
      return;
    }
    const now = performance.now(), took = now - this.last;
    this.last = now;
    // As many at once as this machine takes in its stride.
    this.batch = took < 30 ? Math.min(24, this.batch * 2) : Math.max(1, this.batch >> 1);
    const some: Drawn[] = [];
    for (let i = 0; i < this.left.length && some.length < this.batch; i++) if (this.ready(this.left[i])) some.push(...this.left.splice(i--, 1));
    this.peep(some);
    if (this.left.length) return;
    this.scene.remove(this.attic);
    this.done = true;
    this.finish();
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
  private ready(o: Drawn): boolean {
    for (const m of [o.material].flat()) {
      const p = this.renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } };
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
      o.onAfterRender = () => { gl.disable(gl.SCISSOR_TEST); gl.scissor(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); };
      back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; o.onBeforeRender = onBeforeRender; o.onAfterRender = onAfterRender; if (o instanceof THREE.InstancedMesh) o.count = n; if (many === 0) g.instanceCount = 0; });
    }
    // They keep their own places in the scene; the attic only makes sure they are come across.
    this.attic.children = some;
    this.renderer.render(this.scene, this.camera);
    this.attic.children = [];
    for (const f of back) f();
  }
}
